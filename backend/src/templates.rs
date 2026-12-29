use crate::{
    auth::Account,
    cache,
    handlers::{body, ApiError},
    models::valid_title,
    AppState,
};
use axum::{
    extract::{rejection::JsonRejection, Path, State},
    Json,
};
use uuid::Uuid;

#[derive(serde::Deserialize)]
pub struct Template {
    name: String,
    titles: Vec<String>,
}

pub async fn list(
    user: Account,
    State(state): State<AppState>,
) -> Result<Json<Vec<serde_json::Value>>, ApiError> {
    Ok(Json(sqlx::query_scalar("SELECT jsonb_build_object('id',id,'name',name,'titles',titles) FROM task_templates WHERE owner=$1 ORDER BY name")
        .bind(user.id).fetch_all(&state.db).await?))
}

pub async fn save(
    user: Account,
    State(state): State<AppState>,
    input: Result<Json<Template>, JsonRejection>,
) -> Result<Json<Uuid>, ApiError> {
    let data = body(input)?;
    let name = data.name.trim();
    if name.is_empty()
        || name.chars().count() > 48
        || name.contains('\0')
        || !(1..=50).contains(&data.titles.len())
        || data.titles.iter().any(|s| valid_title(s).is_none())
    {
        return Err(ApiError::BadInput("Kiểm tra tên mẫu và 1–50 công việc."));
    }
    Ok(Json(sqlx::query_scalar("INSERT INTO task_templates(owner,name,titles) VALUES($1,$2,$3) ON CONFLICT(owner,name) DO UPDATE SET titles=excluded.titles RETURNING id")
        .bind(user.id).bind(name).bind(data.titles).fetch_one(&state.db).await?))
}

pub async fn remove(
    user: Account,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<bool>, ApiError> {
    Ok(Json(
        sqlx::query("DELETE FROM task_templates WHERE owner=$1 AND id=$2")
            .bind(user.id)
            .bind(id)
            .execute(&state.db)
            .await?
            .rows_affected()
            == 1,
    ))
}

pub async fn apply(
    user: Account,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<u64>, ApiError> {
    let count = sqlx::query(
        "WITH added AS (
       INSERT INTO todos(account_id,title,created_at)
       SELECT owner,title,now()-idx*interval '1 microsecond' FROM task_templates
       CROSS JOIN LATERAL unnest(titles) WITH ORDINALITY t(title,idx)
       WHERE owner=$1 AND id=$2 RETURNING account_id,title)
       INSERT INTO activity(actor,action,detail) SELECT account_id,'Thêm từ mẫu',title FROM added",
    )
    .bind(user.id)
    .bind(id)
    .execute(&state.db)
    .await?
    .rows_affected();
    if count == 0 {
        return Err(ApiError::NotFound);
    }
    cache::invalidate(state.redis, user.id).await;
    Ok(Json(count))
}
