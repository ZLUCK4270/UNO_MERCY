mod commands;

use commands::{
    list_games, start_offline_match, step_offline_bot, submit_offline_action, OfflineSessionState,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(OfflineSessionState::default())
        .invoke_handler(tauri::generate_handler![
            list_games,
            start_offline_match,
            submit_offline_action,
            step_offline_bot
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
