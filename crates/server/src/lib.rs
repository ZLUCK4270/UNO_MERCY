pub mod db;
pub mod protocol;
pub mod room;
pub mod routes;

#[cfg(test)]
mod tests;

use std::path::PathBuf;
use std::sync::Arc;

use axum::http::{HeaderValue, Uri};
use axum::routing::get;
use axum::Router;
use tower_http::cors::{Any, CorsLayer};
use tower_http::trace::TraceLayer;

use crate::room::AppState;

/// Builds the Axum router with permissive CORS (used by local dev and tests).
pub fn build_router(state: Arc<AppState>) -> Router {
    build_router_with_options(state, None, None)
}

/// Builds the Axum router with optional restricted CORS origins for cloud deploys.
pub fn build_router_with_cors(
    state: Arc<AppState>,
    allowed_origins: Option<Vec<HeaderValue>>,
) -> Router {
    build_router_with_options(state, allowed_origins, None)
}

/// Builds the full Axum router with optional CORS origins and static SPA directory.
pub fn build_router_with_options(
    state: Arc<AppState>,
    allowed_origins: Option<Vec<HeaderValue>>,
    static_dir: Option<PathBuf>,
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

    let mut router = Router::new()
        .route("/health", get(routes::health))
        .route("/api/games", get(routes::list_games))
        .route("/api/rooms", get(routes::list_rooms))
        .route("/api/stats", get(routes::get_stats))
        .route("/api/matches/recent", get(routes::get_recent_matches))
        .route("/ws", get(routes::ws_handler));

    if let Some(dir) = static_dir.filter(|d| d.join("index.html").is_file()) {
        router = router.fallback(move |uri: Uri| routes::serve_static_app(dir.clone(), uri));
    } else {
        router = router.route("/", get(routes::health));
    }

    router
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
