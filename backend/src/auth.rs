use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    extract::{rejection::JsonRejection, FromRequestParts, Request, State},
    http::{
        header::{CACHE_CONTROL, COOKIE, SET_COOKIE},
        request::Parts,
        HeaderMap, HeaderValue, Method, StatusCode,
    },
    middleware::Next,
    response::{IntoResponse, Response},
    Json,
};
use rand_core::{OsRng, RngCore};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::sync::Semaphore;
use uuid::Uuid;

use crate::{
    handlers::{body, ApiError},
    AppState,
};

static HASH_SLOTS: Semaphore = Semaphore::const_new(3);
const COOKIE_NAME: &str = "daylist_sid";
const LIFETIME: i64 = 7 * 24 * 60 * 60;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Credentials {
    username: String,
    password: String,
    code: Option<String>,
    challenge: Option<String>,
}

#[derive(Serialize, sqlx::FromRow)]
pub struct Account {
    pub id: Uuid,
    username: String,
}

// Browser cross-origin requests with a custom header require a successful preflight.
pub async fn protect(request: Request, next: Next) -> Result<Response, ApiError> {
    if matches!(
        *request.method(),
        Method::POST | Method::PATCH | Method::DELETE
    ) && !request.headers().get("x-daylist").is_some_and(|v| v == "1")
    {
        return Err(ApiError::Forbidden);
    }
    let mut response = next.run(request).await;
    response
        .headers_mut()
        .insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    Ok(response)
}

pub(crate) fn session_key(headers: &HeaderMap) -> Option<Vec<u8>> {
    let raw = headers
        .get_all(COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|s| s.split(';'))
        .filter_map(|part| part.trim().split_once('='))
        .find(|(name, _)| *name == COOKIE_NAME)?
        .1;
    Some(Sha256::digest(raw.as_bytes()).to_vec())
}

fn cookie(state: &AppState, value: &str, seconds: i64) -> String {
    let secure = if state.secure_cookie { "; Secure" } else { "" };
    format!("{COOKIE_NAME}={value}; Path=/; HttpOnly; SameSite=Lax; Max-Age={seconds}{secure}")
}

impl FromRequestParts<AppState> for Account {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, ApiError> {
        let key = session_key(&parts.headers).ok_or(ApiError::Unauthorized)?;
        sqlx::query_as(
            "SELECT a.id, a.username FROM sessions s JOIN accounts a ON a.id = s.account_id
            WHERE s.token_hash = $1 AND s.expires_at > NOW()",
        )
        .bind(key)
        .fetch_optional(&state.db)
        .await?
        .ok_or(ApiError::Unauthorized)
    }
}

pub async fn me(account: Account) -> Json<Account> {
    Json(account)
}

pub(crate) async fn password_work(
    password: String,
    stored: Option<String>,
) -> Result<String, ApiError> {
    let permit = HASH_SLOTS.try_acquire().map_err(|_| ApiError::Busy)?;
    tokio::task::spawn_blocking(move || {
        let _permit = permit;
        let argon = Argon2::default();
        if let Some(hash) = stored {
            let parsed = PasswordHash::new(&hash).map_err(|_| ApiError::Internal)?;
            argon
                .verify_password(password.as_bytes(), &parsed)
                .map_err(|_| ApiError::InvalidLogin)?;
            Ok(hash)
        } else {
            argon
                .hash_password(password.as_bytes(), &SaltString::generate(&mut OsRng))
                .map(|hash| hash.to_string())
                .map_err(|_| ApiError::Internal)
        }
    })
    .await
    .map_err(|_| ApiError::Internal)?
}

async fn authenticate(
    state: AppState,
    headers: HeaderMap,
    data: Credentials,
    signup: bool,
) -> Result<Response, ApiError> {
    let username = data.username.trim().to_ascii_lowercase();
    if !(3..=32).contains(&username.len())
        || !username
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
    {
        return Err(ApiError::BadInput("Tên đăng nhập cần 3–32 ký tự gồm chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang."));
    }
    if !(8..=128).contains(&data.password.chars().count()) || data.password.trim().is_empty() {
        return Err(ApiError::BadInput("Mật khẩu cần từ 8 đến 128 ký tự."));
    }
    crate::security::challenge(data.challenge.as_deref(), signup).await?;
    sqlx::query("DELETE FROM login_limits WHERE reset_at <= NOW()")
        .execute(&state.db)
        .await?;
    let tries: i32 = sqlx::query_scalar("INSERT INTO login_limits VALUES ($1, 1, NOW() + interval '5 minutes')
        ON CONFLICT (username) DO UPDATE SET attempts = login_limits.attempts + 1 RETURNING attempts")
        .bind(&username).fetch_one(&state.db).await?;
    if tries > 8 {
        return Err(ApiError::Busy);
    }

    let existing = if signup {
        None
    } else {
        sqlx::query_as::<_, (Uuid, String)>(
            "SELECT id, password_hash FROM accounts WHERE username=$1 AND google_sub IS NULL",
        )
        .bind(&username)
        .fetch_optional(&state.db)
        .await?
    };
    // Unknown usernames still perform Argon2 work.
    let hash = password_work(data.password, existing.as_ref().map(|row| row.1.clone())).await?;
    let mut tx = state.db.begin().await?;
    let id = if signup {
        sqlx::query_scalar(
            "INSERT INTO accounts(username, password_hash) VALUES ($1,$2)
            ON CONFLICT (username) DO NOTHING RETURNING id",
        )
        .bind(&username)
        .bind(hash)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or(ApiError::Taken)?
    } else {
        let id = existing.ok_or(ApiError::InvalidLogin)?.0;
        crate::security::verify(
            &mut tx,
            id,
            &hash,
            data.code.as_deref().unwrap_or("").trim(),
        )
        .await?;
        id
    };
    issue(&state, &headers, tx, id, username, signup).await
}

pub(crate) async fn issue(
    state: &AppState,
    headers: &HeaderMap,
    mut tx: crate::teams::Tx<'_>,
    id: Uuid,
    username: String,
    signup: bool,
) -> Result<Response, ApiError> {
    sqlx::query("DELETE FROM login_limits WHERE username=$1")
        .bind(&username)
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM sessions WHERE expires_at <= NOW() OR token_hash = $1")
        .bind(session_key(headers))
        .execute(&mut *tx)
        .await?;
    let mut raw = [0u8; 32];
    OsRng.fill_bytes(&mut raw);
    let token = raw.iter().map(|b| format!("{b:02x}")).collect::<String>();
    sqlx::query("INSERT INTO sessions VALUES ($1,$2,NOW()+make_interval(secs => $3))")
        .bind(Sha256::digest(token.as_bytes()).to_vec())
        .bind(id)
        .bind(LIFETIME as f64)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    let status = if signup {
        StatusCode::CREATED
    } else {
        StatusCode::OK
    };
    Ok((
        status,
        [(SET_COOKIE, cookie(state, &token, LIFETIME))],
        Json(Account { id, username }),
    )
        .into_response())
}

pub async fn register(
    State(state): State<AppState>,
    headers: HeaderMap,
    payload: Result<Json<Credentials>, JsonRejection>,
) -> Result<Response, ApiError> {
    authenticate(state, headers, body(payload)?, true).await
}

pub async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    payload: Result<Json<Credentials>, JsonRejection>,
) -> Result<Response, ApiError> {
    authenticate(state, headers, body(payload)?, false).await
}

pub async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    if let Some(key) = session_key(&headers) {
        sqlx::query("DELETE FROM sessions WHERE token_hash=$1")
            .bind(key)
            .execute(&state.db)
            .await?;
    }
    Ok((
        StatusCode::NO_CONTENT,
        [(SET_COOKIE, cookie(&state, "", 0))],
    )
        .into_response())
}
