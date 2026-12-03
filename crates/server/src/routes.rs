use std::sync::Arc;

use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::http::StatusCode;
use axum::response::IntoResponse;
use axum::Json;
use engine_core::{BoardGame, GameMeta};
use futures_util::{SinkExt, StreamExt};
use game_uno_nomercy::UnoNoMercyGame;
use serde_json::{json, Value};
use tokio::sync::mpsc;
use uuid::Uuid;

use crate::protocol::{ClientMessage, ServerMessage};
use crate::room::AppState;

pub async fn health() -> Json<Value> {
    Json(json!({
        "status": "ok",
        "service": "uno-mercy-server"
    }))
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
        Err(err) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": err.to_string() })),
        ),
    }
}

pub async fn get_recent_matches(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    match state.db.recent_matches(20).await {
        Ok(matches) => (StatusCode::OK, Json(json!({ "matches": matches }))),
        Err(err) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": err.to_string() })),
        ),
    }
}

pub async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_ws_socket(socket, state))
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
        while let Some(msg) = rx.recv().await {
            let Ok(text) = serde_json::to_string(&msg) else {
                continue;
            };
            if ws_sender.send(Message::Text(text.into())).await.is_err() {
                break;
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
