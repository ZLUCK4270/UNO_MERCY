use std::net::SocketAddr;
use std::sync::Arc;

use axum::http::HeaderValue;
use server::build_router_with_cors;
use server::db::Database;
use server::room::AppState;
use tracing::{info, warn};
use tracing_subscriber::EnvFilter;

fn parse_cors_origins() -> Option<Vec<HeaderValue>> {
    let raw = std::env::var("CORS_ORIGINS").ok()?;
    let mut parsed = Vec::new();
    for entry in raw.split(',').map(str::trim).filter(|s| !s.is_empty()) {
        match HeaderValue::from_str(entry) {
            Ok(val) => parsed.push(val),
            Err(err) => warn!("ignoring invalid CORS_ORIGINS entry '{entry}': {err}"),
        }
    }
    if parsed.is_empty() {
        None
    } else {
        Some(parsed)
    }
}

async fn shutdown_signal() {
    let ctrl_c = async {
        if let Err(err) = tokio::signal::ctrl_c().await {
            warn!("failed to install Ctrl+C handler: {err}");
        }
    };

    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut sig) => {
                sig.recv().await;
            }
            Err(err) => warn!("failed to install SIGTERM handler: {err}"),
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {}
        _ = terminate => {}
    }
    info!("shutdown signal received, draining server");
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new("server=info,tower_http=info")),
        )
        .init();

    let host = std::env::var("HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(3000);
    let database_url = std::env::var("DATABASE_URL")
        .unwrap_or_else(|_| "sqlite://uno_mercy.db?mode=rwc".to_string());
    let allowed_origins = parse_cors_origins();

    let db = Database::connect(&database_url).await?;
    let state = Arc::new(AppState::new(db));
    let app = build_router_with_cors(state, allowed_origins);

    let addr: SocketAddr = format!("{host}:{port}").parse()?;
    let listener = tokio::net::TcpListener::bind(addr).await?;
    info!("UNO_MERCY server listening on http://{addr}");
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    Ok(())
}
