pub mod db;
pub mod protocol;
pub mod room;
pub mod routes;

#[cfg(test)]
mod tests;

use std::sync::Arc;

use axum::http::HeaderValue;
use axum::routing::get;
use axum::Router;
use tower_http::cors::{Any, CorsLayer};
use tower_http::trace::TraceLayer;

use crate::room::AppState;

/// Builds the Axum router with permissive CORS (used by local dev and tests).
pub fn build_router(state: Arc<AppState>) -> Router {
    build_router_with_cors(state, None)
}

/// Builds the Axum router with optional restricted CORS origins for cloud deploys.
pub fn build_router_with_cors(
    state: Arc<AppState>,
    allowed_origins: Option<Vec<HeaderValue>>,
) -> Router {
    let cors = match allowed_origins {
        Some(origins) if !origins.is_empty() => CorsLayer::new()
            .allow_origin(origins)
            .allow_methods(Any)
            .allow_headers(Any),
        _ => CorsLayer::new()
            .allow_origin(Any)
            .allow_methods(Any)
            .allow_headers(Any),
    };

    Router::new()
        .route("/", get(routes::health))
        .route("/health", get(routes::health))
        .route("/api/games", get(routes::list_games))
        .route("/api/rooms", get(routes::list_rooms))
        .route("/api/stats", get(routes::get_stats))
        .route("/api/matches/recent", get(routes::get_recent_matches))
        .route("/ws", get(routes::ws_handler))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
