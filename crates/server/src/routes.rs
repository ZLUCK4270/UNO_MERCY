use std::path::{Component, Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::http::{header, StatusCode, Uri};
use axum::response::{IntoResponse, Response};
use axum::Json;
use engine_core::{BoardGame, GameMeta};
use futures_util::{SinkExt, StreamExt};
use game_uno_nomercy::UnoNoMercyGame;
use serde_json::{json, Value};
use tokio::sync::mpsc;
use uuid::Uuid;

use crate::protocol::{ClientMessage, ServerMessage};
use crate::room::AppState;

pub async fn health(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    match state.db.ping().await {
        Ok(()) => (
            StatusCode::OK,
            Json(json!({
                "status": "ok",
                "service": "uno-mercy-server",
                "db": "ok"
            })),
        ),
        Err(err) => {
            tracing::error!("health check db ping failed: {err}");
            (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(json!({
                    "status": "degraded",
                    "service": "uno-mercy-server",
                    "db": "error"
                })),
            )
        }
    }
}

pub async fn list_games() -> Json<Vec<GameMeta>> {
    Json(vec![UnoNoMercyGame::meta()])
}

pub async fn list_rooms(State(state): State<Arc<AppState>>) -> Json<Value> {
    let rooms = state.list_public_rooms().await;
    Json(json!({ "rooms": rooms }))
}

pub async fn get_stats(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    match state.db.top_players(20).await {
        Ok(players) => (StatusCode::OK, Json(json!({ "players": players }))),
        Err(err) => {
            tracing::error!("failed to query top_players: {err}");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": "internal database error" })),
            )
        }
    }
}

pub async fn get_recent_matches(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    match state.db.recent_matches(20).await {
        Ok(matches) => (StatusCode::OK, Json(json!({ "matches": matches }))),
        Err(err) => {
            tracing::error!("failed to query recent_matches: {err}");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": "internal database error" })),
            )
        }
    }
}

pub async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    ws.max_message_size(16 * 1024)
        .max_frame_size(16 * 1024)
        .on_upgrade(move |socket| handle_ws_socket(socket, state))
}

async fn handle_ws_socket(socket: WebSocket, state: Arc<AppState>) {
    let (mut ws_sender, mut ws_receiver) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<ServerMessage>();
    let conn_id = Uuid::new_v4().to_string();

    state.register_connection(conn_id.clone(), tx.clone()).await;
    let _ = tx.send(ServerMessage::Connected {
        connection_id: conn_id.clone(),
    });

    let writer = tokio::spawn(async move {
        let mut ping_interval = tokio::time::interval(Duration::from_secs(25));
        ping_interval.tick().await;
        loop {
            tokio::select! {
                maybe_msg = rx.recv() => {
                    let Some(msg) = maybe_msg else {
                        break;
                    };
                    let Ok(text) = serde_json::to_string(&msg) else {
                        continue;
                    };
                    if ws_sender.send(Message::Text(text.into())).await.is_err() {
                        break;
                    }
                }
                _ = ping_interval.tick() => {
                    if ws_sender.send(Message::Ping(Vec::new().into())).await.is_err() {
                        break;
                    }
                }
            }
        }
    });

    while let Some(Ok(frame)) = ws_receiver.next().await {
        match frame {
            Message::Text(text) => match serde_json::from_str::<ClientMessage>(&text) {
                Ok(client_msg) => {
                    state.handle_client_message(&conn_id, client_msg).await;
                }
                Err(err) => {
                    let _ = tx.send(ServerMessage::Error {
                        code: "invalid_payload".to_string(),
                        message: err.to_string(),
                    });
                }
            },
            Message::Close(_) => break,
            _ => {}
        }
    }

    state.unregister_connection(&conn_id).await;
    writer.abort();
}

fn static_content_type(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "webmanifest" => "application/manifest+json; charset=utf-8",
        "mobileconfig" => "application/x-apple-aspen-config",
        "json" => "application/json",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    }
}

fn build_static_response(path: &Path, bytes: Vec<u8>, is_asset: bool) -> Response {
    let content_type = static_content_type(path);
    let cache_control = if is_asset {
        "public, max-age=31536000, immutable"
    } else {
        "no-cache"
    };

    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, content_type),
            (header::CACHE_CONTROL, cache_control),
        ],
        bytes,
    )
        .into_response()
}

pub async fn serve_static_app(static_dir: PathBuf, uri: Uri) -> Response {
    let rel_raw = uri.path().trim_start_matches('/');
    if rel_raw == "api" || rel_raw.starts_with("api/") || rel_raw == "ws" {
        return StatusCode::NOT_FOUND.into_response();
    }

    let rel_path = if rel_raw.is_empty() {
        "index.html"
    } else {
        rel_raw
    };

    let rel = Path::new(rel_path);
    if rel.components().any(|c| {
        matches!(
            c,
            Component::ParentDir | Component::RootDir | Component::Prefix(_)
        )
    }) {
        return StatusCode::BAD_REQUEST.into_response();
    }

    let Ok(canon_root) = tokio::fs::canonicalize(&static_dir).await else {
        return StatusCode::NOT_FOUND.into_response();
    };

    let candidate = static_dir.join(rel);
    if let Ok(canon_file) = tokio::fs::canonicalize(&candidate).await {
        if canon_file.starts_with(&canon_root) && canon_file.is_file() {
            if let Ok(bytes) = tokio::fs::read(&canon_file).await {
                let is_asset = rel_path.starts_with("assets/");
                return build_static_response(&canon_file, bytes, is_asset);
            }
        }
    }

    // Fall back to SPA index.html for client-side routes without file extensions.
    if !rel_path.starts_with("assets/") && rel.extension().is_none() {
        let index_path = static_dir.join("index.html");
        if let Ok(bytes) = tokio::fs::read(&index_path).await {
            return build_static_response(&index_path, bytes, false);
        }
    }

    StatusCode::NOT_FOUND.into_response()
}
