use crate::{
    auth::Account,
    handlers::{body, ApiError},
    AppState,
};
use axum::{
    extract::{rejection::JsonRejection, State},
    Json,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

// A single catalog drives the wardrobe and server-side unlock checks.
const ITEMS: [(&str, i64); 6] = [
    ("leaf", 0),
    ("scarf", 1),
    ("daisy", 3),
    ("explorer", 6),
    ("crown", 10),
    ("wizard", 20),
];

#[derive(Serialize, sqlx::FromRow)]
pub struct Garden {
    name: String,
    pet: String,
    item: String,
    total: i64,
    recent: Vec<DateTime<Utc>>,
    #[sqlx(skip)]
    items: Vec<(&'static str, i64)>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Outfit {
    name: String,
    pet: String,
    item: String,
}

impl Outfit {
    fn validate(&self, total: i64) -> Result<(), ApiError> {
        if self.name.is_empty()
            || self.name.chars().count() > 20
            || self.name.chars().any(char::is_control)
            || !matches!(self.pet.as_str(), "cat" | "bunny" | "pup")
        {
            return Err(ApiError::BadInput(
                "Chọn thú cưng và đặt tên từ 1 đến 20 ký tự.",
            ));
        }
        if !ITEMS
            .iter()
            .any(|&(item, cost)| self.item == item && total >= cost)
        {
            return Err(ApiError::BadInput("Phụ kiện chưa được mở khóa."));
        }
        Ok(())
    }
}

async fn fetch(conn: &mut sqlx::PgConnection, id: Uuid) -> Result<Garden, ApiError> {
    let mut garden = sqlx::query_as::<_, Garden>(
        "SELECT pet_name AS name, pet_kind AS pet, pet_item AS item,
            (SELECT count(*) FROM garden_blooms WHERE recipient = $1) AS total,
            ARRAY(SELECT earned_at FROM garden_blooms
                  WHERE recipient = $1 AND earned_at >= now() - interval '8 days'
                  ORDER BY earned_at DESC) AS recent
         FROM accounts WHERE id = $1",
    )
    .bind(id)
    .fetch_one(conn)
    .await?;
    garden.items = ITEMS.to_vec();
    Ok(garden)
}

pub async fn read(
    account: Account,
    State(state): State<AppState>,
) -> Result<Json<Garden>, ApiError> {
    let mut conn = state.db.acquire().await?;
    Ok(Json(fetch(&mut conn, account.id).await?))
}

pub async fn customize(
    account: Account,
    State(state): State<AppState>,
    payload: Result<Json<Outfit>, JsonRejection>,
) -> Result<Json<Garden>, ApiError> {
    let mut outfit = body(payload)?;
    outfit.name = outfit.name.trim().to_owned();
    let mut tx = state.db.begin().await?;
    let total = sqlx::query_scalar("SELECT count(*) FROM garden_blooms WHERE recipient = $1")
        .bind(account.id)
        .fetch_one(&mut *tx)
        .await?;
    outfit.validate(total)?;
    sqlx::query("UPDATE accounts SET pet_name=$2, pet_kind=$3, pet_item=$4 WHERE id=$1")
        .bind(account.id)
        .bind(outfit.name)
        .bind(outfit.pet)
        .bind(outfit.item)
        .execute(&mut *tx)
        .await?;
    sqlx::query("SELECT pg_notify('daylist', $1)")
        .bind(account.id.to_string())
        .execute(&mut *tx)
        .await?;
    let updated = fetch(&mut tx, account.id).await?;
    tx.commit().await?;
    Ok(Json(updated))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unlocks_are_permanent_and_require_the_exact_threshold() {
        let mut outfit = Outfit {
            name: "Bơ".into(),
            pet: "cat".into(),
            item: String::new(),
        };
        for (item, target) in ITEMS {
            outfit.item = item.into();
            assert!(outfit.validate(target - 1).is_err());
            assert!(outfit.validate(target).is_ok());
            assert!(outfit.validate(target + 1).is_ok());
        }
        outfit.item = "unknown".into();
        assert!(outfit.validate(999).is_err());
        outfit.item = "leaf".into();
        outfit.name = "x".repeat(21);
        assert!(outfit.validate(0).is_err());
    }
}
