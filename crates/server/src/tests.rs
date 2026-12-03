use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use engine_core::{BotDifficulty, PlayerId};
use http_body_util::BodyExt;
use serde_json::Value;
use tokio::sync::mpsc;
use tower::ServiceExt;

use crate::build_router;
use crate::db::Database;
use crate::protocol::{ClientMessage, ServerMessage};
use crate::room::AppState;

async fn setup_test_state() -> Arc<AppState> {
    let db = Database::connect("sqlite::memory:")
        .await
        .expect("in-memory sqlite");
    Arc::new(AppState::new(db).with_bot_delay_scale(0.0))
}

struct TestClient {
    conn_id: String,
    rx: mpsc::UnboundedReceiver<ServerMessage>,
}

async fn register_test_client(state: &Arc<AppState>, conn_id: &str) -> TestClient {
    let (tx, rx) = mpsc::unbounded_channel();
    state.register_connection(conn_id.to_string(), tx).await;
    TestClient {
        conn_id: conn_id.to_string(),
        rx,
    }
}

async fn send_client_msg(state: &Arc<AppState>, client: &TestClient, msg: &ClientMessage) {
    // Exercise the real JSON serialization boundary used by `/ws`.
    let raw = serde_json::to_string(msg).expect("serialize ClientMessage");
    let parsed: ClientMessage = serde_json::from_str(&raw).expect("deserialize ClientMessage");
    state.handle_client_message(&client.conn_id, parsed).await;
}

async fn recv_server_msg(client: &mut TestClient) -> ServerMessage {
    let msg = tokio::time::timeout(Duration::from_secs(5), client.rx.recv())
        .await
        .expect("timeout waiting for ServerMessage")
        .expect("channel closed unexpectedly");
    let raw = serde_json::to_string(&msg).expect("serialize ServerMessage");
    serde_json::from_str(&raw).expect("deserialize ServerMessage")
}

#[tokio::test]
async fn health_and_games_endpoints_return_ok() {
    let state = setup_test_state().await;
    let app = build_router(state);

    let health_resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(health_resp.status(), StatusCode::OK);
    let body = health_resp.into_body().collect().await.unwrap().to_bytes();
    let json: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(json["status"], "ok");

    let games_resp = app
        .oneshot(
            Request::builder()
                .uri("/api/games")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(games_resp.status(), StatusCode::OK);
    let body = games_resp.into_body().collect().await.unwrap().to_bytes();
    let games: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(games[0]["id"], "uno-no-mercy");
}

#[tokio::test]
async fn rooms_stats_and_recent_matches_endpoints_return_ok() {
    let state = setup_test_state().await;
    let host = register_test_client(&state, "http-host").await;
    send_client_msg(
        &state,
        &host,
        &ClientMessage::CreateRoom {
            player_name: "Sofía".to_string(),
            game_id: "uno-no-mercy".to_string(),
            is_public: true,
            max_players: 4,
        },
    )
    .await;
    state
        .db
        .record_match(
            "ROOM01",
            "uno-no-mercy",
            "Sofía",
            "Se quedó sin cartas",
            &["Sofía".to_string(), "Bot-1".to_string()],
        )
        .await
        .unwrap();

    let app = build_router(state);

    let rooms_resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/rooms")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(rooms_resp.status(), StatusCode::OK);
    let rooms_body = rooms_resp.into_body().collect().await.unwrap().to_bytes();
    let rooms_json: Value = serde_json::from_slice(&rooms_body).unwrap();
    assert_eq!(rooms_json["rooms"].as_array().unwrap().len(), 1);

    let stats_resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/stats")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(stats_resp.status(), StatusCode::OK);
    let stats_body = stats_resp.into_body().collect().await.unwrap().to_bytes();
    let stats_json: Value = serde_json::from_slice(&stats_body).unwrap();
    assert_eq!(stats_json["players"][0]["player_name"], "Sofía");

    let recent_resp = app
        .oneshot(
            Request::builder()
                .uri("/api/matches/recent")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(recent_resp.status(), StatusCode::OK);
    let recent_body = recent_resp.into_body().collect().await.unwrap().to_bytes();
    let recent_json: Value = serde_json::from_slice(&recent_body).unwrap();
    assert_eq!(recent_json["matches"][0]["room_code"], "ROOM01");
}

#[tokio::test]
async fn sqlite_persists_matches_and_aggregates_leaderboard() {
    let db = Database::connect("sqlite::memory:").await.unwrap();
    db.record_match(
        "ABC123",
        "uno-no-mercy",
        "Ana",
        "Se quedó sin cartas",
        &["Ana".to_string(), "Luis".to_string()],
    )
    .await
    .unwrap();
    db.record_match(
        "XYZ789",
        "uno-no-mercy",
        "Ana",
        "Último jugador en pie (Mercy Rule)",
        &["Ana".to_string(), "Bot-1".to_string()],
    )
    .await
    .unwrap();

    let recent = db.recent_matches(10).await.unwrap();
    assert_eq!(recent.len(), 2);
    assert_eq!(recent[0].room_code, "XYZ789");

    let top = db.top_players(10).await.unwrap();
    assert_eq!(top[0].player_name, "Ana");
    assert_eq!(top[0].wins, 2);
    assert_eq!(top[0].games_played, 2);
}

#[tokio::test]
async fn private_room_two_humans_play_and_receive_redacted_views() {
    let state = setup_test_state().await;
    let mut host = register_test_client(&state, "conn-host").await;
    let mut guest = register_test_client(&state, "conn-guest").await;

    send_client_msg(
        &state,
        &host,
        &ClientMessage::CreateRoom {
            player_name: "Ana".to_string(),
            game_id: "uno-no-mercy".to_string(),
            is_public: false,
            max_players: 4,
        },
    )
    .await;

    let code = match recv_server_msg(&mut host).await {
        ServerMessage::RoomCreated {
            room,
            your_player_id,
        } => {
            assert_eq!(your_player_id, PlayerId(0));
            assert!(!room.is_public);
            room.code
        }
        other => panic!("expected RoomCreated, got {other:?}"),
    };

    // Private room must NOT appear in public room list.
    send_client_msg(&state, &guest, &ClientMessage::ListPublicRooms).await;
    match recv_server_msg(&mut guest).await {
        ServerMessage::PublicRooms { rooms } => assert!(rooms.is_empty()),
        other => panic!("expected PublicRooms, got {other:?}"),
    }

    send_client_msg(
        &state,
        &guest,
        &ClientMessage::JoinRoom {
            code,
            player_name: "Luis".to_string(),
        },
    )
    .await;

    match recv_server_msg(&mut guest).await {
        ServerMessage::RoomJoined {
            room,
            your_player_id,
        } => {
            assert_eq!(your_player_id, PlayerId(1));
            assert_eq!(room.player_count, 2);
        }
        other => panic!("expected RoomJoined, got {other:?}"),
    }
    assert!(matches!(
        recv_server_msg(&mut host).await,
        ServerMessage::RoomUpdated { .. }
    ));

    // Start game and verify each player only sees their own 7 cards.
    send_client_msg(&state, &host, &ClientMessage::StartGame).await;

    let mut host_view = None;
    let mut host_actions = Vec::new();
    for _ in 0..3 {
        match recv_server_msg(&mut host).await {
            ServerMessage::GameState {
                view,
                valid_actions,
            } => {
                host_view = Some(view);
                host_actions = valid_actions;
            }
            ServerMessage::RoomUpdated { .. } | ServerMessage::GameStarted { .. } => {}
            other => panic!("unexpected host msg: {other:?}"),
        }
    }

    let mut guest_view = None;
    for _ in 0..3 {
        match recv_server_msg(&mut guest).await {
            ServerMessage::GameState { view, .. } => {
                guest_view = Some(view);
            }
            ServerMessage::RoomUpdated { .. } | ServerMessage::GameStarted { .. } => {}
            other => panic!("unexpected guest msg: {other:?}"),
        }
    }

    let hv = host_view.unwrap();
    let gv = guest_view.unwrap();
    assert_eq!(hv["viewer"], 0);
    assert_eq!(gv["viewer"], 1);
    assert_eq!(hv["my_hand"].as_array().unwrap().len(), 7);
    assert_eq!(gv["my_hand"].as_array().unwrap().len(), 7);
    assert_ne!(hv["my_hand"], gv["my_hand"]);
    assert!(!host_actions.is_empty());

    // Host submits a legal action and both receive GameEvents + updated GameState.
    send_client_msg(
        &state,
        &host,
        &ClientMessage::GameAction {
            action: host_actions.last().unwrap().clone(),
        },
    )
    .await;

    let mut saw_host_events = false;
    let mut saw_host_state = false;
    for _ in 0..2 {
        match recv_server_msg(&mut host).await {
            ServerMessage::GameEvents { events } => {
                assert!(!events.is_empty());
                saw_host_events = true;
            }
            ServerMessage::GameState { .. } => saw_host_state = true,
            other => panic!("unexpected msg after action: {other:?}"),
        }
    }
    assert!(saw_host_events && saw_host_state);
}

#[tokio::test]
async fn public_rooms_listing_and_fill_with_bots_plays_full_match_to_completion() {
    let state = setup_test_state().await;
    let mut host = register_test_client(&state, "conn-host").await;
    let mut browser = register_test_client(&state, "conn-browser").await;

    send_client_msg(
        &state,
        &host,
        &ClientMessage::CreateRoom {
            player_name: "Carlos".to_string(),
            game_id: "uno-no-mercy".to_string(),
            is_public: true,
            max_players: 4,
        },
    )
    .await;

    let room_code = match recv_server_msg(&mut host).await {
        ServerMessage::RoomCreated { room, .. } => room.code,
        other => panic!("expected RoomCreated, got {other:?}"),
    };

    send_client_msg(&state, &browser, &ClientMessage::ListPublicRooms).await;
    match recv_server_msg(&mut browser).await {
        ServerMessage::PublicRooms { rooms } => {
            assert_eq!(rooms.len(), 1);
            assert_eq!(rooms[0].code, room_code);
        }
        other => panic!("expected PublicRooms, got {other:?}"),
    }

    send_client_msg(
        &state,
        &host,
        &ClientMessage::FillWithBots {
            difficulty: BotDifficulty::Hard,
        },
    )
    .await;
    match recv_server_msg(&mut host).await {
        ServerMessage::RoomUpdated { room } => assert_eq!(room.player_count, 4),
        other => panic!("expected RoomUpdated, got {other:?}"),
    }

    send_client_msg(&state, &host, &ClientMessage::StartGame).await;

    let mut finished = false;
    for _ in 0..3000 {
        match recv_server_msg(&mut host).await {
            ServerMessage::GameState {
                view,
                valid_actions,
            } => {
                if view["current_turn"] == 0 && !valid_actions.is_empty() {
                    send_client_msg(
                        &state,
                        &host,
                        &ClientMessage::GameAction {
                            action: valid_actions[0].clone(),
                        },
                    )
                    .await;
                }
            }
            ServerMessage::GameFinished { winner_name, .. } => {
                assert!(!winner_name.is_empty());
                finished = true;
                break;
            }
            ServerMessage::RoomUpdated { .. }
            | ServerMessage::GameStarted { .. }
            | ServerMessage::GameEvents { .. } => {}
            other => panic!("unexpected message during match: {other:?}"),
        }
    }

    assert!(finished, "match with bots did not finish in time");

    let recent = state.db.recent_matches(10).await.unwrap();
    assert_eq!(recent.len(), 1);
    assert_eq!(recent[0].room_code, room_code);
    assert_eq!(recent[0].player_count, 4);
}
