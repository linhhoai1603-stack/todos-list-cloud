use std::{future::Future, time::Duration};

use axum::{
    extract::{rejection::JsonRejection, Path, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use uuid::Uuid;

use crate::{
    auth::Account,
    cache::{self, Lookup},
    models::{valid_title, Todo, UpdateTodo},
    teams::Scope,
    AppState,
};

pub enum ApiError {
    Unauthorized,
    InvalidLogin,
    Forbidden,
    Taken,
    Busy,
    MailCooldown,
    Internal,
    Integration,
    BadInput(&'static str),
    NotFound,
    Database(sqlx::Error),
}

impl From<sqlx::Error> for ApiError {
    fn from(error: sqlx::Error) -> Self {
        Self::Database(error)
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, message) = match self {
            Self::Unauthorized => (StatusCode::UNAUTHORIZED, "Vui lòng đăng nhập lại."),
            Self::InvalidLogin => (
                StatusCode::UNAUTHORIZED,
                "Tên đăng nhập, mật khẩu hoặc mã xác thực không đúng.",
            ),
            Self::Forbidden => (StatusCode::FORBIDDEN, "Yêu cầu không hợp lệ."),
            Self::Taken => (StatusCode::CONFLICT, "Tên đăng nhập này đã được sử dụng."),
            Self::Busy => (
                StatusCode::TOO_MANY_REQUESTS,
                "Quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.",
            ),
            Self::MailCooldown => (
                StatusCode::TOO_MANY_REQUESTS,
                "Hãy kiểm tra thư vừa gửi hoặc gửi lại sau 1 phút kể từ lần gửi trước.",
            ),
            Self::Integration => (
                StatusCode::BAD_GATEWAY,
                "Không kết nối được dịch vụ. Vui lòng kiểm tra cấu hình.",
            ),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "Không thể xác thực. Vui lòng thử lại.",
            ),
            Self::BadInput(message) => (StatusCode::BAD_REQUEST, message),
            Self::NotFound => (StatusCode::NOT_FOUND, "Không tìm thấy tài nguyên."),
            Self::Database(error) => {
                tracing::error!(%error, "Database operation failed");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "Lỗi máy chủ. Vui lòng thử lại.",
                )
            }
        };
        (status, Json(json!({ "error": message }))).into_response()
    }
}

pub async fn not_found() -> ApiError {
    ApiError::NotFound
}

pub(crate) fn body<T>(payload: Result<Json<T>, JsonRejection>) -> Result<T, ApiError> {
    payload.map(|Json(value)| value).map_err(|_| {
        ApiError::BadInput("Dữ liệu JSON không hợp lệ. Hãy kiểm tra các trường đã gửi.")
    })
}

fn title(raw: &str) -> Result<&str, ApiError> {
    valid_title(raw).ok_or(ApiError::BadInput("Tiêu đề phải có từ 1 đến 255 ký tự."))
}

fn parse_id(value: &str) -> Result<Uuid, ApiError> {
    Uuid::parse_str(value).map_err(|_| ApiError::BadInput("UUID không hợp lệ."))
}

async fn probe<T, E>(query: impl Future<Output = Result<T, E>>) -> bool {
    matches!(
        tokio::time::timeout(Duration::from_secs(2), query).await,
        Ok(Ok(_))
    )
}

pub async fn health(State(state): State<AppState>) -> impl IntoResponse {
    let (postgres, redis) = tokio::join!(
        probe(sqlx::query("SELECT 1").execute(&state.db)),
        state.redis.healthy()
    );
    let status = if postgres && redis {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };
    (
        status,
        Json(json!({ "postgres": postgres, "redis": redis })),
    )
}

pub async fn list(
    State(state): State<AppState>,
    account: Account,
    Query(scope): Query<Scope>,
) -> Result<impl IntoResponse, ApiError> {
    if let Some(group) = scope.workspace {
        let mut tx = state.db.begin().await?;
        scope.role(&mut tx, account.id).await?;
        let rows = sqlx::query_as::<_, Todo>(
            "SELECT * FROM todos WHERE deleted_at IS NULL AND workspace=$1 ORDER BY created_at DESC,id DESC",
        )
        .bind(group)
        .fetch_all(&mut *tx)
        .await?;
        tx.commit().await?;
        return Ok(([("x-cache", "BYPASS")], Json(rows)));
    }
    let cached = cache::lookup(state.redis.clone(), account.id).await;
    let (source, items) = match cached {
        Lookup::Hit(items) => ("HIT", items),
        lookup => {
            let items=sqlx::query_as::<_,Todo>("SELECT * FROM todos WHERE deleted_at IS NULL AND account_id=$1 AND workspace IS NULL ORDER BY created_at DESC, id DESC")
                .bind(account.id).fetch_all(&state.db).await?;
            if let Lookup::Miss(version) = lookup {
                cache::fill(state.redis, account.id, version, &items).await;
                ("MISS", items)
            } else {
                ("BYPASS", items)
            }
        }
    };
    Ok(([("x-cache", source)], Json(items)))
}

pub async fn create(
    account: Account,
    State(state): State<AppState>,
    Query(scope): Query<Scope>,
    payload: Result<Json<UpdateTodo>, JsonRejection>,
) -> Result<(StatusCode, Json<Todo>), ApiError> {
    let data = body(payload)?;
    let name = title(data.title.as_deref().unwrap_or(""))?;
    let mut tx = state.db.begin().await?;
    let role = scope.role(&mut tx, account.id).await?;
    if role == "member" {
        return Err(ApiError::Forbidden);
    }
    let item = sqlx::query_as(
        "INSERT INTO todos(title,account_id,workspace) VALUES($1,$2,$3) RETURNING *",
    )
    .bind(name)
    .bind(account.id)
    .bind(scope.workspace)
    .fetch_one(&mut *tx)
    .await?;
    let saved = save(&mut tx, item, account.id, data).await?;
    scope
        .log(&mut tx, account.id, "Thêm việc", &saved.title)
        .await?;
    tx.commit().await?;
    if scope.workspace.is_none() {
        cache::invalidate(state.redis, account.id).await;
    }
    Ok((StatusCode::CREATED, Json(saved)))
}

pub(crate) async fn locked(
    tx: &mut crate::teams::Tx<'_>,
    scope: Scope,
    user: Uuid,
    id: &str,
) -> Result<Todo, ApiError> {
    sqlx::query_as("SELECT * FROM todos WHERE deleted_at IS NULL AND id=$1 AND (workspace=$2 OR ($2 IS NULL AND workspace IS NULL AND account_id=$3)) FOR UPDATE")
 .bind(parse_id(id)?).bind(scope.workspace).bind(user).fetch_optional(&mut **tx).await?.ok_or(ApiError::NotFound)
}

async fn save(
    tx: &mut crate::teams::Tx<'_>,
    old: Todo,
    actor: Uuid,
    data: UpdateTodo,
) -> Result<Todo, ApiError> {
    let status = data.status.unwrap_or_else(|| match data.completed {
        Some(true) => "done".into(),
        Some(false) => "todo".into(),
        None => old.status.clone(),
    });
    let description = data.description.unwrap_or(old.description);
    let checklist = data.checklist.unwrap_or(old.checklist.0);
    if description.contains('\0')
        || description.chars().count() > 12000
        || checklist.len() > 60
        || checklist.iter().any(|s| valid_title(&s.title).is_none())
    {
        return Err(ApiError::BadInput(
            "Mô tả tối đa 12.000 ký tự và tối đa 60 việc con có tên hợp lệ.",
        ));
    }
    let priority = data.priority.unwrap_or(old.priority);
    let recurrence = data.recurrence.unwrap_or(old.recurrence);
    let due = data.due_at.unwrap_or(old.due_at);
    let reminder = data.remind_minutes.unwrap_or(old.remind_minutes);
    let category = data.category.unwrap_or(old.category);
    let tags = data.tags.unwrap_or(old.tags);
    let assignee = data.assignee.unwrap_or(old.assignee);
    let name = title(data.title.as_deref().unwrap_or(&old.title))?;
    if !matches!(status.as_str(), "todo" | "doing" | "done")
        || !matches!(priority.as_str(), "low" | "medium" | "high" | "urgent")
        || !matches!(recurrence.as_str(), "none" | "daily" | "weekly" | "monthly")
        || reminder.is_some_and(|m| !(0..=10080).contains(&m))
        || category.chars().count() > 48
        || tags.len() > 10
        || tags
            .iter()
            .any(|t| t.trim().is_empty() || t.chars().count() > 32)
    {
        return Err(ApiError::BadInput(
            "Kiểm tra trạng thái, ưu tiên, danh mục và thẻ (tối đa 10 thẻ, 32 ký tự mỗi thẻ).",
        ));
    }
    if (recurrence != "none" || reminder.is_some()) && due.is_none() {
        return Err(ApiError::BadInput("Chọn hạn để lặp hoặc nhắc việc."));
    }
    if let Some(id) = assignee {
        let valid = sqlx::query_scalar::<_, Uuid>(
            "SELECT account FROM members WHERE account=$1 AND workspace=$2 FOR SHARE",
        )
        .bind(id)
        .bind(old.workspace)
        .fetch_optional(&mut **tx)
        .await?;
        if valid.is_none() {
            return Err(ApiError::BadInput("Người nhận không thuộc nhóm."));
        }
    }
    let spawn = status == "done" && !old.completed && recurrence != "none" && !old.next_created;
    let mut next = checklist.clone();
    for step in &mut next {
        step.done = false;
    }
    let saved:Todo=sqlx::query_as("UPDATE todos SET title=$2,status=$3,completed=($3='done'),priority=$4,
        due_at=$5,category=$6,tags=$7,recurrence=$8,assignee=$9,remind_minutes=$10,next_created=next_created OR $11,
        notified_at=CASE WHEN due_at IS DISTINCT FROM $5 OR assignee IS DISTINCT FROM $9 OR remind_minutes IS DISTINCT FROM $10 THEN NULL ELSE notified_at END,
        retry_after=NULL,description=$12,checklist=$13 WHERE id=$1 RETURNING *")
        .bind(old.id).bind(name).bind(&status).bind(priority).bind(due).bind(category.trim()).bind(tags)
        .bind(recurrence).bind(assignee).bind(reminder).bind(spawn).bind(description).bind(sqlx::types::Json(checklist)).fetch_one(&mut **tx).await?;
    if saved.completed && !old.completed {
        // One flower per task, even across reopens, restores and different team members.
        sqlx::query(
            "INSERT INTO garden_blooms(task, recipient) VALUES ($1, $2)
             ON CONFLICT (task) DO NOTHING",
        )
        .bind(saved.id)
        .bind(actor)
        .execute(&mut **tx)
        .await?;
    }
    if let Some(recipient) = assignee.filter(|id| Some(*id) != old.assignee) {
        sqlx::query("INSERT INTO notifications(recipient,task,actor,reason) VALUES ($1,$2,$3,'giao việc cho bạn')")
        .bind(recipient).bind(old.id).bind(actor).execute(&mut **tx).await?;
    }
    if spawn {
        sqlx::query("INSERT INTO todos(account_id,workspace,title,priority,due_at,category,tags,recurrence,assignee,remind_minutes,description,checklist)
        SELECT account_id,workspace,title,priority,due_at + CASE recurrence WHEN 'daily' THEN interval '1 day' WHEN 'weekly' THEN interval '1 week' ELSE interval '1 month' END,
        category,tags,recurrence,assignee,remind_minutes,description,$2 FROM todos WHERE id=$1").bind(old.id).bind(sqlx::types::Json(next)).execute(&mut **tx).await?;
    }
    Ok(saved)
}

pub async fn update(
    account: Account,
    State(state): State<AppState>,
    Query(scope): Query<Scope>,
    Path(id): Path<String>,
    payload: Result<Json<UpdateTodo>, JsonRejection>,
) -> Result<Json<Todo>, ApiError> {
    let data = body(payload)?;
    let details = data.title.is_some()
        || data.description.is_some()
        || data.checklist.is_some()
        || data.priority.is_some()
        || data.due_at.is_some()
        || data.tags.is_some()
        || data.category.is_some()
        || data.recurrence.is_some()
        || data.remind_minutes.is_some()
        || data.assignee.is_some();
    if !details && data.completed.is_none() && data.status.is_none() {
        return Err(ApiError::BadInput("Thiếu nội dung cập nhật."));
    }
    let mut tx = state.db.begin().await?;
    let role = scope.role(&mut tx, account.id).await?;
    let old = locked(&mut tx, scope, account.id, &id).await?;
    if role == "member" && (details || old.assignee != Some(account.id)) {
        return Err(ApiError::Forbidden);
    }
    let saved = save(&mut tx, old, account.id, data).await?;
    let action = if details {
        "Sửa việc"
    } else {
        match saved.status.as_str() {
            "done" => "Hoàn thành",
            "doing" => "Bắt đầu",
            _ => "Đưa về cần làm",
        }
    };
    scope.log(&mut tx, account.id, action, &saved.title).await?;
    tx.commit().await?;
    if scope.workspace.is_none() {
        cache::invalidate(state.redis, account.id).await;
    }
    Ok(Json(saved))
}
pub async fn remove(
    account: Account,
    State(state): State<AppState>,
    Query(scope): Query<Scope>,
    Path(id): Path<String>,
) -> Result<StatusCode, ApiError> {
    let mut tx = state.db.begin().await?;
    if scope.role(&mut tx, account.id).await? == "member" {
        return Err(ApiError::Forbidden);
    }
    let item = locked(&mut tx, scope, account.id, &id).await?;
    sqlx::query("UPDATE todos SET deleted_at=now() WHERE id=$1")
        .bind(item.id)
        .execute(&mut *tx)
        .await?;
    scope
        .log(&mut tx, account.id, "Xóa việc", &item.title)
        .await?;
    tx.commit().await?;
    if scope.workspace.is_none() {
        cache::invalidate(state.redis, account.id).await;
    }
    Ok(StatusCode::NO_CONTENT)
}
