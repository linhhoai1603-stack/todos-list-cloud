mod cache;
mod handlers;
mod models;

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
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let port = env::var("PORT")?.parse::<u16>()?;
    let origin = env::var("CORS_ORIGIN")?.parse::<HeaderValue>()?;
    let cors = CorsLayer::new()
        .allow_origin(origin)
        .allow_methods([Method::GET, Method::POST, Method::PATCH, Method::DELETE])
        .allow_headers([CONTENT_TYPE])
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

    let app = Router::new()
        .route("/health", get(handlers::health))
        .route("/live", get(|| async { "ok" }))
        .route("/api/todos", get(handlers::list).post(handlers::create))
        .route(
            "/api/todos/{id}",
            axum::routing::patch(handlers::update).delete(handlers::remove),
        )
        .fallback(handlers::not_found)
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(AppState {
            db: db.clone(),
            redis,
        });

    let listener = TcpListener::bind(("0.0.0.0", port)).await?;
    tracing::info!(port, "API listening");
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown())
        .await?;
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
