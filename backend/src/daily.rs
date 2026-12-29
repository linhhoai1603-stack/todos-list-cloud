use crate::{
    auth::Account,
    cache,
    handlers::{body, ApiError},
    models::valid_title,
    AppState,
};
use axum::{
    extract::{rejection::JsonRejection, State},
    Json,
};
use std::time::Duration;
use uuid::Uuid;

pub async fn list(
    account: Account,
    State(state): State<AppState>,
) -> Result<Json<Vec<String>>, ApiError> {
    let rows = sqlx::query_scalar("SELECT titles FROM daily_lists WHERE account_id=$1")
        .bind(account.id)
        .fetch_optional(&state.db)
        .await?;
    Ok(Json(rows.unwrap_or_default()))
}

#[derive(serde::Serialize, serde::Deserialize, sqlx::FromRow)]
pub struct Routine {
    titles: Vec<String>,
    weekdays: Vec<i32>,
    at_time: chrono::NaiveTime,
    starts: Option<chrono::NaiveDate>,
    ends: Option<chrono::NaiveDate>,
    rollover: bool,
}

#[derive(serde::Deserialize)]
#[serde(untagged)]
pub enum Input {
    Routine(Routine),
    Legacy(Vec<String>),
}

pub async fn settings(
    account: Account,
    State(state): State<AppState>,
) -> Result<Json<Routine>, ApiError> {
    Ok(Json(
        sqlx::query_as("SELECT * FROM daily_lists WHERE account_id=$1")
            .bind(account.id)
            .fetch_optional(&state.db)
            .await?
            .unwrap_or_else(|| Routine {
                titles: Vec::new(),
                weekdays: (1..=7).collect(),
                at_time: chrono::NaiveTime::MIN,
                starts: None,
                ends: None,
                rollover: false,
            }),
    ))
}

pub async fn save(
    account: Account,
    State(state): State<AppState>,
    payload: Result<Json<Input>, JsonRejection>,
) -> Result<Json<Vec<String>>, ApiError> {
    let mut titles = Vec::new();
    let schedule = match body(payload)? {
        Input::Routine(r) => r,
        Input::Legacy(titles) => Routine {
            titles,
            weekdays: (1..=7).collect(),
            at_time: chrono::NaiveTime::MIN,
            starts: None,
            ends: None,
            rollover: false,
        },
    };
    if !schedule.titles.is_empty()
        && (schedule.weekdays.is_empty()
            || schedule.weekdays.len() > 7
            || schedule.weekdays.iter().any(|d| !(1..=7).contains(d))
            || matches!((schedule.starts,schedule.ends),(Some(a),Some(b)) if a>b))
    {
        return Err(ApiError::BadInput("Kiểm tra thứ và khoảng ngày đã chọn."));
    }
    for raw in schedule.titles {
        let title = valid_title(&raw)
            .filter(|s| !s.contains(['\n', '\r']))
            .ok_or(ApiError::BadInput("Mỗi việc cần từ 1 đến 255 ký tự."))?;
        if !titles.iter().any(|s: &String| s == title) {
            titles.push(title.to_owned());
        }
    }
    if titles.len() > 50 {
        return Err(ApiError::BadInput("Tối đa 50 việc hằng ngày."));
    }
    if titles.is_empty() {
        sqlx::query("DELETE FROM daily_lists WHERE account_id=$1")
            .bind(account.id)
            .execute(&state.db)
            .await?;
    } else {
        sqlx::query(
            "INSERT INTO daily_lists(account_id,titles,next_day,weekdays,at_time,starts,ends,rollover)
             VALUES ($1,$2,(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 1,$3,$4,$5,$6,$7)
             ON CONFLICT(account_id) DO UPDATE SET titles=excluded.titles, weekdays=$3, at_time=$4, starts=$5, ends=$6, rollover=$7",
        )
        .bind(account.id)
        .bind(&titles).bind(schedule.weekdays).bind(schedule.at_time).bind(schedule.starts).bind(schedule.ends).bind(schedule.rollover)
        .execute(&state.db)
        .await?;
    }
    Ok(Json(titles))
}

// Claim and insert atomically. On restart only generate today's list.
async fn generate(state: &AppState) -> Result<usize, sqlx::Error> {
    let owners = sqlx::query_scalar::<_, Uuid>(
        "WITH clock AS (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today),
         due AS (
            SELECT account_id FROM daily_lists, clock WHERE next_day <= today
              AND extract(isodow FROM today)::int = ANY(weekdays)
              AND (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::time >= at_time
              AND (starts IS NULL OR starts <= today) AND (ends IS NULL OR ends >= today)
            ORDER BY next_day, account_id LIMIT 100 FOR UPDATE OF daily_lists SKIP LOCKED
         ), claimed AS (
            UPDATE daily_lists d SET next_day=clock.today+1 FROM due, clock
            WHERE d.account_id=due.account_id RETURNING d.account_id,d.titles,d.rollover
         ), pending AS (
            SELECT DISTINCT ON (c.account_id,t.routine_title) t.id,t.account_id,t.routine_title
            FROM claimed c JOIN todos t ON t.account_id=c.account_id
            WHERE c.rollover AND t.routine_title=ANY(c.titles) AND NOT t.completed
              AND t.deleted_at IS NULL AND t.workspace IS NULL
            ORDER BY c.account_id,t.routine_title,t.created_at DESC,t.id
         ), carried AS (
            UPDATE todos t SET due_at=((clock.today + time '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
                notified_at=NULL FROM pending p,clock WHERE p.id=t.id
                AND NOT t.completed AND t.deleted_at IS NULL
                AND (t.due_at IS NULL OR t.due_at < (clock.today::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
            RETURNING t.account_id,t.title
         ), added AS (
            INSERT INTO todos(account_id,title,routine_title,due_at,created_at)
            SELECT account_id,title,title,((today + time '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),now() - idx * interval '1 microsecond'
            FROM claimed CROSS JOIN clock CROSS JOIN LATERAL unnest(titles) WITH ORDINALITY AS t(title,idx)
            WHERE NOT EXISTS (SELECT 1 FROM pending p WHERE p.account_id=claimed.account_id AND p.routine_title=t.title)
            RETURNING account_id,title
         )
         INSERT INTO activity(actor,action,detail)
         SELECT account_id,'Thêm việc hằng ngày',title FROM added UNION ALL SELECT account_id,'Chuyển sang hôm nay',title FROM carried
         RETURNING actor",
    )
    .fetch_all(&state.db)
    .await?;
    let unique: std::collections::HashSet<_> = owners.into_iter().collect();
    for &owner in &unique {
        cache::invalidate(state.redis.clone(), owner).await;
        let _ = state.changes.send(Some(owner));
    }
    Ok(unique.len())
}

pub async fn worker(state: AppState) {
    loop {
        match generate(&state).await {
            Ok(100) => continue,
            Err(error) => tracing::error!(%error, "Daily task generation failed"),
            _ => {}
        }
        tokio::time::sleep(Duration::from_secs(5)).await;
    }
}
