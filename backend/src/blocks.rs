use crate::{
    auth::Account,
    handlers::{body, ApiError},
    AppState,
};
use axum::{
    extract::{rejection::JsonRejection, State},
    Json,
};
use chrono::{DateTime, Timelike, Utc};
use uuid::Uuid;

#[derive(serde::Deserialize, serde::Serialize, sqlx::FromRow)]
pub struct Block {
    task: Uuid,
    slot: Option<DateTime<Utc>>,
}

pub async fn list(
    user: Account,
    State(state): State<AppState>,
) -> Result<Json<Vec<Block>>, ApiError> {
    Ok(Json(sqlx::query_as("SELECT task,slot FROM time_blocks b JOIN todos t ON t.id=b.task WHERE b.owner=$1 AND t.account_id=$1 AND t.workspace IS NULL AND t.deleted_at IS NULL AND NOT t.completed")
      .bind(user.id).fetch_all(&state.db).await?))
}

pub async fn save(
    user: Account,
    State(state): State<AppState>,
    input: Result<Json<Block>, JsonRejection>,
) -> Result<Json<bool>, ApiError> {
    let block = body(input)?;
    let mut tx = state.db.begin().await?;
    if let Some(slot) = block.slot {
        if !matches!(slot.minute(), 0 | 30) || slot.second() != 0 || slot.nanosecond() != 0 {
            return Err(ApiError::BadInput("Chọn khung giờ 30 phút."));
        }
        sqlx::query("SELECT id FROM todos WHERE id=$1 AND account_id=$2 AND workspace IS NULL AND deleted_at IS NULL AND NOT completed FOR UPDATE")
        .bind(block.task).bind(user.id).fetch_optional(&mut *tx).await?.ok_or(ApiError::NotFound)?;
        sqlx::query("DELETE FROM time_blocks b USING todos t WHERE b.owner=$1 AND b.task=t.id AND (t.completed OR t.deleted_at IS NOT NULL)")
        .bind(user.id).execute(&mut *tx).await?;
        sqlx::query("INSERT INTO time_blocks(owner,task,slot) VALUES($1,$2,$3) ON CONFLICT(owner,task) DO UPDATE SET slot=excluded.slot")
        .bind(user.id).bind(block.task).bind(slot).execute(&mut *tx).await.map_err(|e|if e.as_database_error().is_some_and(|d|d.is_unique_violation()){ApiError::BadInput("Khung giờ đã có việc.")}else{e.into()})?;
    } else {
        sqlx::query("DELETE FROM time_blocks WHERE owner=$1 AND task=$2")
            .bind(user.id)
            .bind(block.task)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(Json(true))
}
