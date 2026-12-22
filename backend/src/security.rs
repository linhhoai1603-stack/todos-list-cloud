use crate::{
    auth::{self, Account},
    handlers::ApiError as Error,
    identity::{client, config},
    teams::Tx,
    AppState,
};
use aes_gcm::{
    aead::{Aead, Payload},
    Aes256Gcm, KeyInit, Nonce,
};
use axum::{extract::State, http::HeaderMap, Json};
use data_encoding::{BASE32_NOPAD, HEXLOWER};
use rand_core::{OsRng, RngCore};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use totp_rs::{Algorithm, TOTP};
use uuid::Uuid;

pub async fn challenge(response: Option<&str>, signup: bool) -> Result<(), Error> {
    let Some(secret) = config("TURNSTILE_SECRET_KEY") else {
        return Ok(());
    };
    let response = response
        .filter(|v| !v.is_empty() && v.len() <= 2048)
        .ok_or(Error::Forbidden)?;
    let result: Value = client()?
        .post("https://challenges.cloudflare.com/turnstile/v0/siteverify")
        .json(&json!({"secret":secret,"response":response}))
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|_| Error::Integration)?
        .json()
        .await
        .map_err(|_| Error::Integration)?;
    let origin = url::Url::parse(&std::env::var("CORS_ORIGIN").map_err(|_| Error::Internal)?)
        .map_err(|_| Error::Internal)?;
    if result["success"] != true
        || result["hostname"].as_str() != origin.host_str()
        || result["action"] != if signup { "register" } else { "login" }
    {
        return Err(Error::Forbidden);
    }
    Ok(())
}

fn cipher() -> Result<Aes256Gcm, Error> {
    let key = config("MFA_KEY").ok_or(Error::Integration)?;
    let raw = HEXLOWER
        .decode(key.as_bytes())
        .map_err(|_| Error::Internal)?;
    Aes256Gcm::new_from_slice(&raw).map_err(|_| Error::Internal)
}
pub fn configured() -> bool {
    cipher().is_ok()
}

fn seal(id: Uuid, seed: &[u8]) -> Result<Vec<u8>, Error> {
    let mut nonce = [0u8; 12];
    OsRng.fill_bytes(&mut nonce);
    let payload = Payload {
        msg: seed,
        aad: id.as_bytes(),
    };
    let encrypted = cipher()?
        .encrypt(&Nonce::from(nonce), payload)
        .map_err(|_| Error::Internal)?;
    let mut data = nonce.to_vec();
    data.extend(encrypted);
    Ok(data)
}
fn check(id: Uuid, data: &[u8], code: &str) -> Result<i64, Error> {
    let (prefix, msg) = data.split_at_checked(12).ok_or(Error::Internal)?;
    let nonce: [u8; 12] = prefix.try_into().map_err(|_| Error::Internal)?;
    let key = cipher()?
        .decrypt(
            &Nonce::from(nonce),
            Payload {
                msg,
                aad: id.as_bytes(),
            },
        )
        .map_err(|_| Error::Internal)?;
    let totp = TOTP::new(Algorithm::SHA1, 6, 0, 30, key).map_err(|_| Error::Internal)?;
    let now = chrono::Utc::now().timestamp() / 30;
    [now, now - 1, now + 1]
        .into_iter()
        .find(|&tick| totp.check(code, (tick * 30) as u64))
        .ok_or(Error::InvalidLogin)
}

pub async fn verify(tx: &mut Tx<'_>, id: Uuid, hash: &str, code: &str) -> Result<(), Error> {
    let secret: Option<Vec<u8>> = sqlx::query_scalar(
        "SELECT totp_secret FROM accounts WHERE id=$1 AND password_hash=$2 FOR UPDATE",
    )
    .bind(id)
    .bind(hash)
    .fetch_optional(&mut **tx)
    .await?
    .ok_or(Error::InvalidLogin)?;
    if let Some(secret) = secret {
        let change = if code.len() == 32 {
            sqlx::query("UPDATE accounts SET recovery_hash=NULL WHERE id=$1 AND recovery_hash=$2")
                .bind(id)
                .bind(Sha256::digest(code.as_bytes()).to_vec())
                .execute(&mut **tx)
                .await?
        } else {
            let tick = check(id, &secret, code)?;
            sqlx::query("UPDATE accounts SET totp_last=$2 WHERE id=$1 AND (totp_last IS NULL OR totp_last<$2)")
                .bind(id).bind(tick).execute(&mut **tx).await?
        };
        if change.rows_affected() != 1 {
            return Err(Error::InvalidLogin);
        }
    }
    Ok(())
}

#[derive(Deserialize)]
pub struct Change {
    password: String,
    action: String,
    #[serde(default)]
    code: String,
}
pub async fn change(
    account: Account,
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(data): Json<Change>,
) -> Result<Json<Value>, Error> {
    let id = account.id;
    let key = auth::session_key(&headers).ok_or(Error::Unauthorized)?;
    let tries:i32=sqlx::query_scalar("INSERT INTO login_limits VALUES ($1,1,now()+interval '5 minutes')
    ON CONFLICT(username) DO UPDATE SET attempts=CASE WHEN login_limits.reset_at<=now() THEN 1 ELSE login_limits.attempts+1 END,
    reset_at=CASE WHEN login_limits.reset_at<=now() THEN excluded.reset_at ELSE login_limits.reset_at END RETURNING attempts")
        .bind(format!("mfa:{}",id.simple()).chars().take(32).collect::<String>()).fetch_one(&state.db).await?;
    if tries > 10 {
        return Err(Error::Busy);
    }
    let hash = sqlx::query_scalar::<_, String>(
        "SELECT password_hash FROM accounts WHERE id=$1 AND google_sub IS NULL",
    )
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or(Error::Forbidden)?;
    let hash = auth::password_work(data.password, Some(hash)).await?;
    let mut tx = state.db.begin().await?;
    let enabled:bool=sqlx::query_scalar("SELECT totp_secret IS NOT NULL FROM accounts WHERE id=$1 AND password_hash=$2
    AND EXISTS(SELECT 1 FROM sessions WHERE account_id=$1 AND token_hash=$3 AND expires_at>now()) FOR UPDATE")
        .bind(id).bind(&hash).bind(&key).fetch_optional(&mut *tx).await?.ok_or(Error::Forbidden)?;
    let reply = match (data.action.as_str(), enabled) {
        ("start", false) => {
            let mut seed = [0u8; 20];
            OsRng.fill_bytes(&mut seed);
            sqlx::query("UPDATE accounts SET totp_pending=$2,totp_until=now()+interval '10 minutes' WHERE id=$1")
                .bind(id).bind(seal(id,&seed)?).execute(&mut *tx).await?;
            json!({"secret":BASE32_NOPAD.encode(&seed)})
        }
        ("enable", false) => {
            let pending:Vec<u8>=sqlx::query_scalar("SELECT totp_pending FROM accounts WHERE id=$1 AND totp_until>now() AND totp_pending IS NOT NULL")
                .bind(id).fetch_optional(&mut *tx).await?.ok_or(Error::BadInput("Hết thời gian thiết lập. Hãy tạo khóa mới."))?;
            let tick = check(id, &pending, data.code.trim())?;
            let recovery = crate::identity::token()[..32].to_owned();
            sqlx::query("UPDATE accounts SET totp_secret=totp_pending,totp_pending=NULL,totp_until=NULL,totp_last=$2,recovery_hash=$3 WHERE id=$1")
                .bind(id).bind(tick).bind(Sha256::digest(recovery.as_bytes()).to_vec()).execute(&mut *tx).await?;
            json!({"recovery":recovery})
        }
        ("disable", true) => {
            verify(&mut tx, id, &hash, data.code.trim()).await?;
            sqlx::query("UPDATE accounts SET totp_secret=NULL,totp_last=NULL,recovery_hash=NULL WHERE id=$1").bind(id).execute(&mut *tx).await?;
            json!({"disabled":true})
        }
        _ => return Err(Error::Forbidden),
    };
    if data.action != "start" {
        sqlx::query("DELETE FROM sessions WHERE account_id=$1 AND token_hash<>$2")
            .bind(id)
            .bind(key)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(Json(reply))
}
