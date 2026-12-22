use crate::{
    auth::Account,
    handlers::ApiError as Error,
    identity::{client, config, token},
    AppState,
};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use uuid::Uuid;

async fn telegram(method: &str, payload: Value) -> Result<Value, Error> {
    let key = config("DAYLIST_BOT_TOKEN").ok_or(Error::Integration)?;
    let data: Value = client()?
        .post(format!("https://api.telegram.org/bot{key}/{method}"))
        .json(&payload)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|_| Error::Integration)?
        .json()
        .await
        .map_err(|_| Error::Integration)?;
    if data["ok"] != true {
        return Err(Error::Integration);
    }
    Ok(data["result"].clone())
}
pub async fn link(user: Account, State(state): State<AppState>) -> Result<Json<String>, Error> {
    let bot = telegram("getMe", json!({})).await?;
    let name = bot["username"].as_str().ok_or(Error::Integration)?;
    let code = token();
    sqlx::query(
        "UPDATE accounts SET link_code=$1,link_until=NOW()+interval '10 minutes' WHERE id=$2",
    )
    .bind(&code)
    .bind(user.id)
    .execute(&state.db)
    .await?;
    Ok(Json(format!("https://t.me/{name}?start={code}")))
}
pub async fn unlink(user: Account, State(state): State<AppState>) -> Result<Json<bool>, Error> {
    sqlx::query("UPDATE accounts SET telegram_id=NULL, link_code=NULL,link_until=NULL WHERE id=$1")
        .bind(user.id)
        .execute(&state.db)
        .await?;
    Ok(Json(true))
}
async fn connect(state: &AppState, offset: &mut i64) -> Result<(), Error> {
    let updates = telegram(
        "getUpdates",
        json!({"offset":*offset,"timeout":0,"allowed_updates":["message"]}),
    )
    .await?;
    for update in updates.as_array().ok_or(Error::Integration)? {
        let msg = &update["message"];
        if let (Some(id), Some(code)) = (
            msg["chat"]["id"].as_i64(),
            msg["text"].as_str().and_then(|t| t.strip_prefix("/start ")),
        ) {
            if msg["chat"]["type"] == "private" && msg["from"]["id"] == id && code.len() == 64 {
                sqlx::query("UPDATE accounts SET telegram_id=$1,link_code=NULL,link_until=NULL
                    WHERE link_code=$2 AND link_until>NOW() AND NOT EXISTS(SELECT 1 FROM accounts WHERE telegram_id=$1)")
                    .bind(id).bind(code).execute(&state.db).await?;
            }
        }
        *offset = update["update_id"].as_i64().unwrap_or(*offset) + 1;
    }
    Ok(())
}

async fn notify(state: &AppState) -> Result<(), Error> {
    for _ in 0..20 {
        let row: Option<(Uuid, String, i64, chrono::DateTime<chrono::Utc>)> = sqlx::query_as(
            "WITH due AS (SELECT t.id,a.telegram_id FROM todos t JOIN accounts a
                ON a.id=CASE WHEN t.workspace IS NULL THEN t.account_id ELSE t.assignee END
             WHERE t.deleted_at IS NULL AND a.telegram_id IS NOT NULL AND NOT t.completed AND t.notified_at IS NULL
                AND t.remind_minutes IS NOT NULL AND (t.retry_after IS NULL OR t.retry_after<=NOW())
                AND t.due_at >= NOW()-interval '5 minutes'
                AND t.due_at <= NOW()+make_interval(mins=>t.remind_minutes)
             ORDER BY t.due_at LIMIT 1 FOR UPDATE OF t SKIP LOCKED)
             UPDATE todos t SET retry_after=NOW()+interval '1 minute' FROM due
             WHERE t.id=due.id RETURNING t.id,t.title,due.telegram_id,t.due_at",
        )
        .fetch_optional(&state.db)
        .await?;
        let Some((id, title, chat, due)) = row else {
            break;
        };
        let time = due
            .with_timezone(&chrono::FixedOffset::east_opt(7 * 3600).unwrap())
            .format("%d/%m/%Y %H:%M")
            .to_string();
        telegram("sendMessage",json!({"chat_id":chat,"text":format!("Daylist · {title}\nHạn {time} (UTC+7)"),"link_preview_options":{"is_disabled":true}})).await?;
        sqlx::query("UPDATE todos SET notified_at=NOW() WHERE id=$1 AND due_at=$2 AND retry_after IS NOT NULL").bind(id).bind(due).execute(&state.db).await?;
    }
    Ok(())
}
pub async fn worker(state: AppState) {
    if config("DAYLIST_BOT_TOKEN").is_none() {
        return;
    }
    let mut offset = 0;
    loop {
        if connect(&state, &mut offset).await.is_err() {
            tracing::warn!("Telegram polling unavailable")
        }
        if notify(&state).await.is_err() {
            tracing::warn!("Reminder delivery unavailable")
        }
        tokio::time::sleep(std::time::Duration::from_secs(15)).await;
    }
}
