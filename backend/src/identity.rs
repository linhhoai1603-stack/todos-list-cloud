use crate::{
    auth::{self, Account},
    handlers::ApiError as Error,
    AppState,
};
use axum::{
    extract::{Query, State},
    http::{
        header::{COOKIE, LOCATION, SET_COOKIE},
        HeaderMap, StatusCode,
    },
    response::{IntoResponse, Response},
    Json,
};
use lettre::{
    transport::smtp::authentication::Credentials, AsyncSmtpTransport, AsyncTransport, Message,
    Tokio1Executor,
};
use rand_core::{OsRng, RngCore};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{env, time::Duration};
use uuid::Uuid;

pub fn config(name: &str) -> Option<String> {
    env::var(name).ok().filter(|s| !s.is_empty())
}
pub fn token() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
pub fn client() -> Result<reqwest::Client, Error> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| Error::Integration)
}
fn origin() -> String {
    env::var("CORS_ORIGIN")
        .expect("configured origin")
        .trim_end_matches('/')
        .to_owned()
}

// Keep the local verification link on the same cookie host. Never derive
// an external link from the request Host or from an arbitrary Origin.
fn verification_origin(configured: &str, headers: &HeaderMap) -> String {
    if let Some(port) = configured
        .strip_prefix("http://localhost:")
        .or_else(|| configured.strip_prefix("http://127.0.0.1:"))
        .and_then(|s| s.parse::<u16>().ok())
    {
        for host in ["localhost", "127.0.0.1"] {
            let candidate = format!("http://{host}:{port}");
            if headers
                .get("origin")
                .is_some_and(|v| v == candidate.as_str())
            {
                return candidate;
            }
        }
    }
    configured.to_owned()
}

fn mail_ready() -> bool {
    let Some(host) = config("SMTP_HOST") else {
        return false;
    };
    let sender = config("SMTP_FROM").unwrap_or_else(|| "noreply@daylist.local".into());
    sender.parse::<lettre::message::Mailbox>().is_ok()
        && (host == "mailpit"
            || (config("SMTP_USERNAME").is_some() && config("SMTP_PASSWORD").is_some()))
}
pub async fn options() -> Json<Value> {
    let mailpit = config("SMTP_HOST").as_deref() == Some("mailpit");
    Json(json!({
        "calendar": config("CALENDAR_CLIENT_ID"),
        "ai": crate::studio::ai_ready(),
        "push": crate::push::public_key(),
        "google": config("GOOGLE_CLIENT_ID").is_some() && config("GOOGLE_CLIENT_SECRET").is_some(),
        "turnstile": config("TURNSTILE_SITE_KEY"),
        "mfa": crate::security::configured(),
        "mail": mail_ready(),
        "mailpit_port": mailpit.then(|| config("MAIL_PORT").and_then(|p| p.parse::<u16>().ok()).unwrap_or(18025)),
        "telegram": config("DAYLIST_BOT_TOKEN").is_some()
    }))
}
pub async fn profile(user: Account, State(state): State<AppState>) -> Result<Json<Value>, Error> {
    Ok(Json(sqlx::query_scalar("SELECT jsonb_build_object('mfa',totp_secret IS NOT NULL,'email',email,'telegram',telegram_id IS NOT NULL,'google',google_sub IS NOT NULL) FROM accounts WHERE id=$1")
    .bind(user.id).fetch_one(&state.db).await?))
}

async fn deliver(address: &str, subject: &str, body: String) -> Result<(), Error> {
    let host = config("SMTP_HOST").ok_or(Error::Integration)?;
    let sender = config("SMTP_FROM").unwrap_or_else(|| "Daylist <noreply@daylist.local>".into());
    let msg = Message::builder()
        .from(sender.parse().map_err(|_| Error::Integration)?)
        .to(address
            .parse::<lettre::Address>()
            .map_err(|_| Error::BadInput("Email không hợp lệ."))?
            .into())
        .subject(subject)
        .body(body)
        .map_err(|_| Error::Integration)?;
    let builder = if host == "mailpit" {
        AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(host).port(1025)
    } else {
        AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&host)
            .map_err(|_| Error::Integration)?
            .port(587)
            .credentials(Credentials::new(
                config("SMTP_USERNAME").ok_or(Error::Integration)?,
                config("SMTP_PASSWORD").ok_or(Error::Integration)?,
            ))
    };
    builder
        .timeout(Some(Duration::from_secs(8)))
        .build()
        .send(msg)
        .await
        .map_err(|_| Error::Integration)?;
    Ok(())
}
#[derive(Deserialize)]
pub struct Mail {
    email: String,
}
fn email(raw: &str) -> Result<String, Error> {
    let addr = raw.trim().to_ascii_lowercase();
    if addr.len() > 254 || addr.parse::<lettre::Address>().is_err() {
        return Err(Error::BadInput("Email không hợp lệ."));
    }
    Ok(addr)
}
async fn send_link(
    state: &AppState,
    id: Uuid,
    address: String,
    purpose: &str,
    base: String,
) -> Result<(), Error> {
    if !mail_ready() {
        return Err(Error::Integration);
    }
    let raw = token();
    // Limit concurrent deliveries so delayed SMTP cannot occupy the whole pool.
    static SLOTS: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(3);
    let _slot = tokio::time::timeout(Duration::from_secs(2), SLOTS.acquire())
        .await
        .map_err(|_| Error::Busy)?
        .map_err(|_| Error::Internal)?;
    // On failed delivery keep the previous link and allow a retry immediately.
    let mut tx = state.db.begin().await?;
    let count=sqlx::query("INSERT INTO mail_tokens(account_id,purpose,address,token_hash) VALUES($1,$2,$3,$4)
      ON CONFLICT(account_id,purpose) DO UPDATE SET token_hash=excluded.token_hash,address=excluded.address,expires=excluded.expires
      WHERE mail_tokens.expires < NOW()+interval '19 minutes'")
      .bind(id).bind(purpose).bind(&address).bind(Sha256::digest(raw.as_bytes()).to_vec()).execute(&mut *tx).await?.rows_affected();
    if count == 0 {
        return Err(Error::MailCooldown);
    }
    let subject = if purpose == "verify" {
        "Xác nhận email Daylist"
    } else {
        "Đặt lại mật khẩu Daylist"
    };
    let body = format!("{subject}\n\n{base}/#{purpose}={raw}\n\nLiên kết có hiệu lực 20 phút và chỉ dùng một lần. Nếu bạn không yêu cầu, hãy bỏ qua email này.");
    tokio::time::timeout(Duration::from_secs(10), deliver(&address, subject, body))
        .await
        .map_err(|_| Error::Integration)??;
    tx.commit().await?;
    Ok(())
}
pub async fn verify_request(
    user: Account,
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(data): Json<Mail>,
) -> Result<StatusCode, Error> {
    let addr = email(&data.email)?;
    let local: bool = sqlx::query_scalar("SELECT google_sub IS NULL FROM accounts WHERE id=$1")
        .bind(user.id)
        .fetch_one(&state.db)
        .await?;
    if !local {
        return Err(Error::Forbidden);
    }
    send_link(
        &state,
        user.id,
        addr,
        "verify",
        verification_origin(&origin(), &headers),
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}
pub async fn forgot(
    State(state): State<AppState>,
    Json(data): Json<Mail>,
) -> Result<StatusCode, Error> {
    let address = email(&data.email)?;
    if !mail_ready() {
        return Err(Error::Integration);
    }
    if let Some(id) =
        sqlx::query_scalar("SELECT id FROM accounts WHERE email=$1 AND google_sub IS NULL")
            .bind(&address)
            .fetch_optional(&state.db)
            .await?
    {
        tokio::spawn(async move {
            match send_link(&state, id, address, "reset", origin()).await {
                Ok(()) | Err(Error::MailCooldown) => (),
                Err(_) => tracing::warn!("Password recovery delivery failed"),
            }
        });
    }
    Ok(StatusCode::NO_CONTENT)
}
#[derive(Deserialize)]
pub struct Confirm {
    token: String,
    password: Option<String>,
}
pub async fn confirm(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(data): Json<Confirm>,
) -> Result<StatusCode, Error> {
    let purpose = if data.password.is_some() {
        "reset"
    } else {
        "verify"
    };
    let invalid = || Error::BadInput("Liên kết đã hết hạn hoặc đã sử dụng.");
    let mut tx = state.db.begin().await?;
    let (id,addr):(Uuid,String)=sqlx::query_as("DELETE FROM mail_tokens WHERE purpose=$1 AND token_hash=$2 AND expires>NOW() RETURNING account_id,address")
        .bind(purpose).bind(Sha256::digest(data.token.as_bytes()).to_vec()).fetch_optional(&mut *tx).await?.ok_or_else(invalid)?;
    if let Some(password) = data.password {
        if !(8..=128).contains(&password.chars().count()) || password.trim().is_empty() {
            return Err(Error::BadInput("Mật khẩu cần từ 8 đến 128 ký tự."));
        }
        let hash = auth::password_work(password, None).await?;
        let changed = sqlx::query(
            "UPDATE accounts SET password_hash=$1 WHERE id=$2 AND email=$3 AND google_sub IS NULL",
        )
        .bind(hash)
        .bind(id)
        .bind(addr)
        .execute(&mut *tx)
        .await?;
        if changed.rows_affected() == 0 {
            return Err(invalid());
        }
        sqlx::query("DELETE FROM sessions WHERE account_id=$1")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM mail_tokens WHERE account_id=$1")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        sqlx::query(
            "DELETE FROM login_limits WHERE username=(SELECT username FROM accounts WHERE id=$1)",
        )
        .bind(id)
        .execute(&mut *tx)
        .await?;
    } else {
        let matches: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM sessions WHERE token_hash=$1 AND account_id=$2 AND expires_at>NOW())")
            .bind(auth::session_key(&headers)).bind(id).fetch_one(&mut *tx).await?;
        if !matches {
            return Err(Error::BadInput(
                "Hãy mở liên kết trong trình duyệt đang đăng nhập tài khoản yêu cầu xác minh.",
            ));
        }
        sqlx::query("UPDATE accounts SET email=$1 WHERE id=$2")
            .bind(addr)
            .bind(id)
            .execute(&mut *tx)
            .await
            .map_err(|_| Error::BadInput("Email này đã liên kết tài khoản khác."))?;
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn google_start(State(state): State<AppState>) -> Result<Response, Error> {
    let client_id = config("GOOGLE_CLIENT_ID").ok_or(Error::Integration)?;
    let nonce = token();
    let redirect = format!("{}/api/auth/google/callback", origin());
    let url = url::Url::parse_with_params(
        "https://accounts.google.com/o/oauth2/v2/auth",
        &[
            ("client_id", client_id.as_str()),
            ("redirect_uri", &redirect),
            ("response_type", "code"),
            ("scope", "openid email"),
            ("state", &nonce),
        ],
    )
    .map_err(|_| Error::Integration)?;
    let secure = if state.secure_cookie { "; Secure" } else { "" };
    Ok((StatusCode::FOUND,[(LOCATION,url.to_string()),(SET_COOKIE,format!("daylist_oauth={nonce}; HttpOnly; Path=/api/auth/google; SameSite=Lax; Max-Age=600{secure}"))]).into_response())
}
#[derive(Deserialize)]
pub struct Callback {
    code: String,
    state: String,
}
pub async fn google_callback(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(data): Query<Callback>,
) -> Result<Response, Error> {
    let expected = format!("daylist_oauth={}", data.state);
    if data.state.len() != 64
        || !headers
            .get_all(COOKIE)
            .iter()
            .filter_map(|v| v.to_str().ok())
            .flat_map(|s| s.split(';'))
            .any(|s| s.trim() == expected)
    {
        return Err(Error::Forbidden);
    }
    let http = client()?;
    let response: Value = http
        .post("https://oauth2.googleapis.com/token")
        .form(&[
            ("code", data.code),
            (
                "client_id",
                config("GOOGLE_CLIENT_ID").ok_or(Error::Integration)?,
            ),
            (
                "client_secret",
                config("GOOGLE_CLIENT_SECRET").ok_or(Error::Integration)?,
            ),
            (
                "redirect_uri",
                format!("{}/api/auth/google/callback", origin()),
            ),
            ("grant_type", "authorization_code".to_string()),
        ])
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|_| Error::Integration)?
        .json()
        .await
        .map_err(|_| Error::Integration)?;
    let who: Value = http
        .get("https://openidconnect.googleapis.com/v1/userinfo")
        .bearer_auth(
            response["access_token"]
                .as_str()
                .ok_or(Error::Integration)?,
        )
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|_| Error::Integration)?
        .json()
        .await
        .map_err(|_| Error::Integration)?;
    let sub = who["sub"].as_str().ok_or(Error::Forbidden)?;
    if who["email_verified"] != true {
        return Err(Error::Forbidden);
    }
    // Never merge identities automatically based on email.
    let mut tx = state.db.begin().await?;
    let (id, name): (Uuid, String) = sqlx::query_as(
        "INSERT INTO accounts(username,password_hash,google_sub) VALUES($1,'!', $2)
        ON CONFLICT(google_sub) DO UPDATE SET google_sub=excluded.google_sub RETURNING id,username",
    )
    .bind(format!("google_{}", &token()[..16]))
    .bind(sub)
    .fetch_one(&mut *tx)
    .await?;
    let mut result = auth::issue(&state, &headers, tx, id, name, false).await?;
    *result.status_mut() = StatusCode::SEE_OTHER;
    result.headers_mut().insert(LOCATION, "/".parse().unwrap());
    result.headers_mut().append(
        SET_COOKIE,
        "daylist_oauth=; Path=/api/auth/google; Max-Age=0; HttpOnly; SameSite=Lax"
            .parse()
            .unwrap(),
    );
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verification_links_stay_on_the_configured_origin_or_its_local_alias() {
        let local = "http://localhost:18080";
        let alias = "http://127.0.0.1:18080";
        let public = "https://daylist.example";
        let mut headers = HeaderMap::new();
        assert_eq!(verification_origin(local, &headers), local);
        headers.insert("origin", alias.parse().unwrap());
        assert_eq!(verification_origin(local, &headers), alias);
        assert_eq!(verification_origin(public, &headers), public);
        headers.insert("origin", "http://127.0.0.1:9000".parse().unwrap());
        assert_eq!(verification_origin(local, &headers), local);
    }
}
