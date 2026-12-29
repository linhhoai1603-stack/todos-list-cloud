mod auth;
mod blocks;
mod cache;
mod collaboration;
mod daily;
mod garden;
mod handlers;
mod identity;
mod island;
mod models;
mod push;
mod reminders;
mod security;
mod studio;
mod teams;
mod telemetry;
mod templates;

use std::{env, time::Duration};

use axum::{
    http::{header::CONTENT_TYPE, HeaderValue, Method},
    routing::get,
    Router,
};
use sqlx::{postgres::PgPoolOptions, PgPool};
use tokio::{net::TcpListener, signal};
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing_subscriber::EnvFilter;

#[derive(Clone)]
struct AppState {
    db: PgPool,
    redis: cache::Cache,
    secure_cookie: bool,
    changes: tokio::sync::broadcast::Sender<Option<uuid::Uuid>>,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    if identity::config("TURNSTILE_SITE_KEY").is_some()
        != identity::config("TURNSTILE_SECRET_KEY").is_some()
    {
        return Err("Configure both Turnstile keys".into());
    }
    if identity::config("MFA_KEY").is_some() && !security::configured() {
        return Err("MFA_KEY must contain 64 lowercase hex characters".into());
    }
    let port = env::var("PORT")?.parse::<u16>()?;
    let origin = env::var("CORS_ORIGIN")?.parse::<HeaderValue>()?;
    let secure_cookie = origin.as_bytes().starts_with(b"https://");
    let cors = CorsLayer::new()
        .allow_origin(origin)
        .allow_methods([Method::GET, Method::POST, Method::PATCH, Method::DELETE])
        .allow_credentials(true)
        .allow_headers([
            CONTENT_TYPE,
            axum::http::HeaderName::from_static("x-daylist"),
        ])
        .expose_headers([axum::http::HeaderName::from_static("x-cache")]);

    let db = PgPoolOptions::new()
        .max_connections(10)
        .acquire_timeout(Duration::from_secs(3))
        .connect(&env::var("DATABASE_URL")?)
        .await?;
    sqlx::migrate!().run(&db).await?;

    let redis = cache::Cache::new(
        env::var("REDIS_URL")?,
        env::var("REDIS_CLUSTER").as_deref() == Ok("true"),
    )?;

    let state = AppState {
        db: db.clone(),
        redis,
        secure_cookie,
        changes: tokio::sync::broadcast::channel(1024).0,
    };
    telemetry::start(state.clone()).await?;
    let worker = tokio::spawn(reminders::worker(state.clone()));
    let daily_worker = tokio::spawn(daily::worker(state.clone()));
    let push_worker = tokio::spawn(push::worker(state.clone()));
    let events = tokio::spawn(collaboration::listen(state.clone()));
    let cleanup = tokio::spawn(collaboration::cleanup(db.clone()));
    let app = Router::new()
        .route("/api/studio", get(studio::overview).post(studio::change))
        .route("/api/studio/rooms/{id}", get(studio::room))
        .route("/api/studio/friends/{id}", get(studio::visit))
        .route("/api/studio/focus", axum::routing::post(studio::timer))
        .route("/api/studio/plan", axum::routing::post(studio::suggest))
        .route("/api/offline", axum::routing::post(studio::offline))
        .route("/api/push", axum::routing::post(push::subscribe))
        .route("/api/garden", get(garden::read).patch(garden::customize))
        .route("/api/profile/mfa", axum::routing::post(security::change))
        .route("/api/events", get(collaboration::events))
        .route("/api/agenda", get(collaboration::agenda))
        .route("/api/trash", get(collaboration::trash))
        .route(
            "/api/todos/{id}/restore",
            axum::routing::post(collaboration::restore),
        )
        .route(
            "/api/todos/{id}/comments",
            get(collaboration::comments).post(collaboration::post),
        )
        .route(
            "/api/notifications",
            get(collaboration::inbox).post(collaboration::read),
        )
        .route("/api/auth/options", get(identity::options))
        .route("/api/auth/google", get(identity::google_start))
        .route("/api/auth/google/callback", get(identity::google_callback))
        .route("/api/auth/forgot", axum::routing::post(identity::forgot))
        .route("/api/auth/confirm", axum::routing::post(identity::confirm))
        .route("/api/profile", get(identity::profile))
        .route(
            "/api/profile/email",
            axum::routing::post(identity::verify_request),
        )
        .route(
            "/api/profile/telegram",
            axum::routing::post(reminders::link).delete(reminders::unlink),
        )
        .route("/api/workspaces", get(teams::list).post(teams::create))
        .route(
            "/api/workspaces/{id}/members",
            get(teams::people).post(teams::change),
        )
        .route("/api/activity", get(teams::history))
        .route("/api/auth/register", axum::routing::post(auth::register))
        .route("/api/auth/login", axum::routing::post(auth::login))
        .route("/api/auth/logout", axum::routing::post(auth::logout))
        .route("/api/auth/me", get(auth::me))
        .route("/health", get(handlers::health))
        .route("/live", get(|| async { "ok" }))
        .route("/api/island", get(island::read).post(island::place))
        .route("/api/blocks", get(blocks::list).post(blocks::save))
        .route("/api/templates", get(templates::list).post(templates::save))
        .route(
            "/api/templates/{id}",
            axum::routing::post(templates::apply).delete(templates::remove),
        )
        .route("/api/routine", get(daily::settings).post(daily::save))
        .route("/api/daily", get(daily::list).post(daily::save))
        .route("/api/todos", get(handlers::list).post(handlers::create))
        .route(
            "/api/todos/{id}",
            axum::routing::patch(handlers::update).delete(handlers::remove),
        )
        .fallback(handlers::not_found)
        .layer(axum::middleware::from_fn(auth::protect))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .layer(axum::middleware::from_fn(telemetry::record))
        .with_state(state);

    let listener = TcpListener::bind(("0.0.0.0", port)).await?;
    tracing::info!(port, "API listening");
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown())
        .await?;
    events.abort();
    cleanup.abort();
    worker.abort();
    daily_worker.abort();
    push_worker.abort();
    db.close().await;
    Ok(())
}

async fn shutdown() {
    #[cfg(unix)]
    let terminate = async {
        signal::unix::signal(signal::unix::SignalKind::terminate())
            .expect("register SIGTERM")
            .recv()
            .await;
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = signal::ctrl_c() => {},
        _ = terminate => {},
    }
    tracing::info!("Stopping API");
}
