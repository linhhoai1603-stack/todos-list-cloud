//! Empty Web Push messages wake the service worker. No task text leaves Daylist.
use crate::{
    auth::Account,
    handlers::ApiError as Error,
    identity::{client, config},
    AppState,
};
use axum::{extract::State, Json};
use data_encoding::BASE64URL_NOPAD as B64;
use ring::{
    rand::SystemRandom,
    signature::{EcdsaKeyPair, KeyPair, ECDSA_P256_SHA256_FIXED_SIGNING},
};
use serde::Deserialize;
use serde_json::json;
use uuid::Uuid;

fn credentials() -> Option<(EcdsaKeyPair, String)> {
    let subject = config("VAPID_CONTACT")?;
    if !subject.starts_with("mailto:") || !subject.contains('@') {
        return None;
    }
    let bytes = B64.decode(config("VAPID_PKCS8")?.as_bytes()).ok()?;
    let key = EcdsaKeyPair::from_pkcs8(
        &ECDSA_P256_SHA256_FIXED_SIGNING,
        &bytes,
        &SystemRandom::new(),
    )
    .ok()?;
    Some((key, subject))
}
pub fn public_key() -> Option<String> {
    credentials().map(|(k, _)| B64.encode(k.public_key().as_ref()))
}
fn endpoint(value: &str) -> Result<url::Url, Error> {
    let u = url::Url::parse(value).map_err(|_| Error::Forbidden)?;
    if value.len() > 1500
        || u.scheme() != "https"
        || u.port().is_some()
        || !u.username().is_empty()
        || u.password().is_some()
        || u.fragment().is_some()
        || !matches!(
            u.host_str(),
            Some("fcm.googleapis.com" | "updates.push.services.mozilla.com" | "web.push.apple.com")
        )
    {
        return Err(Error::Forbidden);
    }
    Ok(u)
}
#[derive(Deserialize)]
pub struct Subscription {
    endpoint: String,
    enabled: bool,
}
pub async fn subscribe(
    user: Account,
    State(state): State<AppState>,
    Json(data): Json<Subscription>,
) -> Result<Json<bool>, Error> {
    if data.enabled {
        endpoint(&data.endpoint)?;
        if public_key().is_none() {
            return Err(Error::Integration);
        }
        sqlx::query("INSERT INTO web_push(endpoint,owner) VALUES($1,$2) ON CONFLICT(endpoint) DO UPDATE SET owner=excluded.owner")
         .bind(data.endpoint).bind(user.id).execute(&state.db).await?;
    } else {
        sqlx::query("DELETE FROM web_push WHERE endpoint=$1 AND owner=$2")
            .bind(data.endpoint)
            .bind(user.id)
            .execute(&state.db)
            .await?;
    }
    Ok(Json(true))
}

async fn deliver(key: &EcdsaKeyPair, subject: &str, endpoint_url: &str) -> Result<u16, Error> {
    let u = endpoint(endpoint_url)?;
    let claims = json!({"aud":u.origin().ascii_serialization(),"sub":subject,"exp":chrono::Utc::now().timestamp()+3600});
    let unsigned = format!(
        "{}.{}",
        B64.encode(br#"{"typ":"JWT","alg":"ES256"}"#),
        B64.encode(claims.to_string().as_bytes())
    );
    let signature = key
        .sign(&SystemRandom::new(), unsigned.as_bytes())
        .map_err(|_| Error::Integration)?;
    let auth = format!(
        "vapid t={unsigned}.{}, k={}",
        B64.encode(signature.as_ref()),
        B64.encode(key.public_key().as_ref())
    );
    Ok(client()?
        .post(u)
        .header("Authorization", auth)
        .header("TTL", "300")
        .body("")
        .send()
        .await
        .map_err(|_| Error::Integration)?
        .status()
        .as_u16())
}

async fn tick(state: &AppState, key: &EcdsaKeyPair, subject: &str) -> Result<(), Error> {
    let rows:Vec<(String,Uuid,chrono::DateTime<chrono::Utc>)>=sqlx::query_as(
        "INSERT INTO push_sent(endpoint,task,due_at)
         SELECT w.endpoint,t.id,t.due_at FROM todos t JOIN web_push w
         ON w.owner=CASE WHEN workspace IS NULL THEN account_id ELSE assignee END
         WHERE NOT completed AND deleted_at IS NULL AND remind_minutes IS NOT NULL
         AND due_at BETWEEN now()-interval '5 minutes' AND now()+make_interval(mins=>remind_minutes)
         AND (workspace IS NULL OR EXISTS(SELECT FROM members m WHERE m.account=w.owner AND m.workspace=t.workspace))
         AND NOT EXISTS(SELECT FROM push_sent s WHERE s.task=t.id AND s.endpoint=w.endpoint AND s.due_at=t.due_at)
         ORDER BY t.due_at LIMIT 25 ON CONFLICT DO NOTHING RETURNING endpoint,task,due_at")
         .fetch_all(&state.db).await?;
    for (target, task, due) in rows {
        match deliver(key, subject, &target).await {
            Ok(200..=299) => (),
            Ok(404 | 410) => {
                sqlx::query("DELETE FROM web_push WHERE endpoint=$1")
                    .bind(target)
                    .execute(&state.db)
                    .await?;
            }
            _ => {
                tracing::warn!("Push delivery unavailable");
                sqlx::query("DELETE FROM push_sent WHERE endpoint=$1 AND task=$2 AND due_at=$3")
                    .bind(target)
                    .bind(task)
                    .bind(due)
                    .execute(&state.db)
                    .await?;
            }
        }
    }
    Ok(())
}
pub async fn worker(state: AppState) {
    let Some((key, subject)) = credentials() else {
        return;
    };
    loop {
        if tick(&state, &key, &subject).await.is_err() {
            tracing::warn!("Could not process push reminders");
        }
        tokio::time::sleep(std::time::Duration::from_secs(45)).await;
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn accepts_only_supported_push_providers() {
        assert!(endpoint("https://fcm.googleapis.com/fcm/send/test").is_ok());
        assert!(endpoint("https://example.org/push").is_err());
        assert!(endpoint("http://web.push.apple.com/push").is_err());
    }
}
