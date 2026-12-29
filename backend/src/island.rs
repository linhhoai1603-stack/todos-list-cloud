use crate::{
    auth::Account,
    handlers::{body, ApiError},
    AppState,
};
use axum::{
    extract::{rejection::JsonRejection, State},
    Json,
};
use serde_json::{json, Value};

const SHOP: [(&str, i32); 6] = [
    ("palm", 10),
    ("tent", 20),
    ("pond", 30),
    ("mill", 40),
    ("cabin", 60),
    ("beacon", 80),
];
const BALANCE: &str = "SELECT 10*(SELECT count(*) FROM garden_blooms WHERE recipient=$1)
    + 5*(SELECT count(*) FROM focus_sessions WHERE owner=$1 AND finished_at IS NOT NULL)
    - COALESCE((SELECT sum(cost) FROM island_items WHERE owner=$1),0)";

#[derive(serde::Deserialize)]
pub struct Placement {
    item: String,
    position: Option<i32>,
}

pub async fn read(user: Account, State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let balance: i64 = sqlx::query_scalar(BALANCE)
        .bind(user.id)
        .fetch_one(&state.db)
        .await?;
    let items:Vec<Value>=sqlx::query_scalar("SELECT jsonb_build_object('item',item,'position',position) FROM island_items WHERE owner=$1")
        .bind(user.id).fetch_all(&state.db).await?;
    Ok(Json(json!({"balance":balance,"items":items,"shop":SHOP})))
}

pub async fn place(
    user: Account,
    State(state): State<AppState>,
    input: Result<Json<Placement>, JsonRejection>,
) -> Result<Json<bool>, ApiError> {
    let p = body(input)?;
    let cost = SHOP
        .iter()
        .find(|(key, _)| *key == p.item)
        .ok_or(ApiError::NotFound)?
        .1;
    let mut tx = state.db.begin().await?;
    // Serialize purchases per account, including concurrent tabs.
    sqlx::query("SELECT id FROM accounts WHERE id=$1 FOR UPDATE")
        .bind(user.id)
        .execute(&mut *tx)
        .await?;
    if let Some(position) = p.position {
        if !(0..6).contains(&position) {
            return Err(ApiError::BadInput("Vị trí không hợp lệ."));
        }
        let owned: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT FROM island_items WHERE owner=$1 AND item=$2)",
        )
        .bind(user.id)
        .bind(&p.item)
        .fetch_one(&mut *tx)
        .await?;
        if !owned
            && sqlx::query_scalar::<_, i64>(BALANCE)
                .bind(user.id)
                .fetch_one(&mut *tx)
                .await?
                < i64::from(cost)
        {
            return Err(ApiError::BadInput("Chưa đủ DayCoin."));
        }
        sqlx::query("UPDATE island_items SET position=NULL WHERE owner=$1 AND position=$2")
            .bind(user.id)
            .bind(position)
            .execute(&mut *tx)
            .await?;
        sqlx::query("INSERT INTO island_items(owner,item,cost,position) VALUES($1,$2,$3,$4) ON CONFLICT(owner,item) DO UPDATE SET position=excluded.position")
            .bind(user.id).bind(p.item).bind(cost).bind(position).execute(&mut *tx).await?;
    } else {
        sqlx::query("UPDATE island_items SET position=NULL WHERE owner=$1 AND item=$2")
            .bind(user.id)
            .bind(p.item)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(Json(true))
}
