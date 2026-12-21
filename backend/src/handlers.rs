use std::{future::Future, time::Duration};

use axum::{
    extract::{rejection::JsonRejection, Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use uuid::Uuid;

use crate::{
    cache::{self, Lookup},
    models::{valid_title, CreateTodo, Todo, UpdateTodo},
    AppState,
};

pub enum ApiError {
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

fn body<T>(payload: Result<Json<T>, JsonRejection>) -> Result<T, ApiError> {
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

pub async fn list(State(state): State<AppState>) -> Result<impl IntoResponse, ApiError> {
    let cached = cache::lookup(state.redis.clone()).await;
    let (source, items) = match cached {
        Lookup::Hit(items) => ("HIT", items),
        lookup => {
            let items = sqlx::query_as::<_, Todo>(
                "SELECT id, title, completed, created_at FROM todos ORDER BY created_at DESC, id DESC",
            )
            .fetch_all(&state.db)
            .await?;
            if let Lookup::Miss(version) = lookup {
                cache::fill(state.redis, version, &items).await;
                ("MISS", items)
            } else {
                ("BYPASS", items)
            }
        }
    };
    Ok((
        [("x-cache", source), ("cache-control", "no-store")],
        Json(items),
    ))
}

pub async fn create(
    State(state): State<AppState>,
    payload: Result<Json<CreateTodo>, JsonRejection>,
) -> Result<impl IntoResponse, ApiError> {
    let data = body(payload)?;
    let todo = sqlx::query_as::<_, Todo>(
        "INSERT INTO todos (title) VALUES ($1) RETURNING id, title, completed, created_at",
    )
    .bind(title(&data.title)?)
    .fetch_one(&state.db)
    .await?;
    cache::invalidate(state.redis).await;
    Ok((StatusCode::CREATED, Json(todo)))
}

pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<String>,
    payload: Result<Json<UpdateTodo>, JsonRejection>,
) -> Result<Json<Todo>, ApiError> {
    let data = body(payload)?;
    if data.title.is_none() && data.completed.is_none() {
        return Err(ApiError::BadInput("Cần cung cấp title hoặc completed."));
    }
    let todo = sqlx::query_as::<_, Todo>(
        "UPDATE todos
         SET title = COALESCE($2, title), completed = COALESCE($3, completed)
         WHERE id = $1 RETURNING id, title, completed, created_at",
    )
    .bind(parse_id(&id)?)
    .bind(data.title.as_deref().map(title).transpose()?)
    .bind(data.completed)
    .fetch_optional(&state.db)
    .await?
    .ok_or(ApiError::NotFound)?;
    cache::invalidate(state.redis).await;
    Ok(Json(todo))
}

pub async fn remove(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query("DELETE FROM todos WHERE id = $1")
        .bind(parse_id(&id)?)
        .execute(&state.db)
        .await?;
    if result.rows_affected() == 0 {
        return Err(ApiError::NotFound);
    }
    cache::invalidate(state.redis).await;
    Ok(StatusCode::NO_CONTENT)
}
