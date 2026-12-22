//! Fixed-cardinality metrics and an optional, nonblocking syslog stream.
//! Never send URLs, query strings, request bodies or user identifiers.
use crate::AppState;
use axum::{
    extract::{Request, State},
    middleware::Next,
    response::Response,
    routing::get,
    Router,
};
use std::{
    sync::{
        atomic::{AtomicU64, Ordering::Relaxed},
        OnceLock,
    },
    time::{Duration, Instant},
};
use tokio::{
    net::{TcpListener, UdpSocket},
    sync::mpsc,
};

static REQUESTS: [AtomicU64; 6] = [const { AtomicU64::new(0) }; 6];
static MICROS: AtomicU64 = AtomicU64::new(0);
static LOG: OnceLock<mpsc::Sender<String>> = OnceLock::new();

pub async fn record(request: Request, next: Next) -> Response {
    let start = Instant::now();
    let method = match *request.method() {
        axum::http::Method::GET => "GET",
        axum::http::Method::PATCH => "PATCH",
        axum::http::Method::POST => "POST",
        axum::http::Method::DELETE => "DELETE",
        _ => "OTHER",
    };
    let response = next.run(request).await;
    let status = response.status().as_u16();
    let elapsed = start.elapsed().as_micros() as u64;
    REQUESTS[usize::from(status / 100).min(5)].fetch_add(1, Relaxed);
    MICROS.fetch_add(elapsed, Relaxed);
    if let Some(sender) = LOG.get() {
        let _ = sender.try_send(format!(
            "<14>1 {} daylist api - - - method={method} status={status} duration_us={elapsed}",
            chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
        ));
    }
    response
}

async fn metrics(State(state): State<AppState>) -> String {
    let pg = tokio::time::timeout(
        Duration::from_secs(3),
        sqlx::query("SELECT 1").execute(&state.db),
    );
    let (db, redis) = tokio::join!(pg, state.redis.healthy());
    let db = u8::from(matches!(db, Ok(Ok(_))));
    let redis = u8::from(redis);
    let seconds = MICROS.load(Relaxed) as f64 / 1e6;
    let mut text=format!("daylist_dependency_up{{service=\"postgres\"}} {db}\ndaylist_dependency_up{{service=\"redis\"}} {redis}\ndaylist_request_seconds_total {seconds}\n");
    for (class, counter) in REQUESTS.iter().enumerate().skip(1) {
        let count = counter.load(Relaxed);
        text.push_str(&format!(
            "daylist_requests_total{{class=\"{class}xx\"}} {count}\n"
        ));
    }
    text
}

pub async fn start(state: AppState) -> std::io::Result<()> {
    if std::env::var("DAYLIST_MONITORING").as_deref() != Ok("true") {
        return Ok(());
    }
    let listener = TcpListener::bind(("0.0.0.0", 9108)).await?;
    let server = Router::new()
        .route("/metrics", get(metrics))
        .with_state(state);
    tokio::spawn(async move {
        if let Err(e) = axum::serve(listener, server).await {
            tracing::warn!(%e,"Metrics server stopped")
        }
    });
    let (tx, mut rx) = mpsc::channel::<String>(512);
    let _ = LOG.set(tx);
    tokio::spawn(async move {
        if let Ok(socket) = UdpSocket::bind("0.0.0.0:0").await {
            while let Some(line) = rx.recv().await {
                let _ = socket.send_to(line.as_bytes(), "alloy:1514").await;
            }
        }
    });
    Ok(())
}
