use serde::{Deserialize, Serialize};
use sqlx::sqlite::{SqlitePool, SqlitePoolOptions};
use sqlx::Row;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MatchRecord {
    pub id: i64,
    pub room_code: String,
    pub game_id: String,
    pub winner_name: String,
    pub reason: String,
    pub player_count: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlayerStat {
    pub player_name: String,
    pub wins: i64,
    pub games_played: i64,
}

/// Lightweight SQLite persistence layer (100% free & local via SQLx).
#[derive(Clone)]
pub struct Database {
    pool: SqlitePool,
}

impl Database {
    pub async fn connect(database_url: &str) -> Result<Self, sqlx::Error> {
        let pool = SqlitePoolOptions::new()
            .max_connections(5)
            .connect(database_url)
            .await?;
        let db = Self { pool };
        db.init().await?;
        Ok(db)
    }

    async fn init(&self) -> Result<(), sqlx::Error> {
        sqlx::query("PRAGMA journal_mode = WAL;")
            .execute(&self.pool)
            .await?;
        sqlx::query("PRAGMA busy_timeout = 5000;")
            .execute(&self.pool)
            .await?;

        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS matches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                room_code TEXT NOT NULL,
                game_id TEXT NOT NULL,
                winner_name TEXT NOT NULL,
                reason TEXT NOT NULL,
                player_count INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            "#,
        )
        .execute(&self.pool)
        .await?;

        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS player_stats (
                player_name TEXT PRIMARY KEY,
                wins INTEGER NOT NULL DEFAULT 0,
                games_played INTEGER NOT NULL DEFAULT 0
            );
            "#,
        )
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    pub async fn ping(&self) -> Result<(), sqlx::Error> {
        sqlx::query("SELECT 1").execute(&self.pool).await?;
        Ok(())
    }

    pub async fn record_match(
        &self,
        room_code: &str,
        game_id: &str,
        winner_name: &str,
        reason: &str,
        participants: &[String],
    ) -> Result<(), sqlx::Error> {
        let player_count = participants.len() as i64;
        sqlx::query(
            r#"
            INSERT INTO matches (room_code, game_id, winner_name, reason, player_count)
            VALUES (?, ?, ?, ?, ?)
            "#,
        )
        .bind(room_code)
        .bind(game_id)
        .bind(winner_name)
        .bind(reason)
        .bind(player_count)
        .execute(&self.pool)
        .await?;

        for name in participants {
            let won: i64 = if name == winner_name { 1 } else { 0 };
            sqlx::query(
                r#"
                INSERT INTO player_stats (player_name, wins, games_played)
                VALUES (?, ?, 1)
                ON CONFLICT(player_name) DO UPDATE SET
                    wins = wins + excluded.wins,
                    games_played = games_played + 1
                "#,
            )
            .bind(name)
            .bind(won)
            .execute(&self.pool)
            .await?;
        }

        Ok(())
    }

    pub async fn recent_matches(&self, limit: i64) -> Result<Vec<MatchRecord>, sqlx::Error> {
        let rows = sqlx::query(
            r#"
            SELECT id, room_code, game_id, winner_name, reason, player_count, created_at
            FROM matches
            ORDER BY id DESC
            LIMIT ?
            "#,
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;

        let mut records = Vec::with_capacity(rows.len());
        for row in rows {
            records.push(MatchRecord {
                id: row.try_get("id")?,
                room_code: row.try_get("room_code")?,
                game_id: row.try_get("game_id")?,
                winner_name: row.try_get("winner_name")?,
                reason: row.try_get("reason")?,
                player_count: row.try_get("player_count")?,
                created_at: row.try_get("created_at")?,
            });
        }
        Ok(records)
    }

    pub async fn top_players(&self, limit: i64) -> Result<Vec<PlayerStat>, sqlx::Error> {
        let rows = sqlx::query(
            r#"
            SELECT player_name, wins, games_played
            FROM player_stats
            ORDER BY wins DESC, games_played ASC, player_name ASC
            LIMIT ?
            "#,
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;

        let mut stats = Vec::with_capacity(rows.len());
        for row in rows {
            stats.push(PlayerStat {
                player_name: row.try_get("player_name")?,
                wins: row.try_get("wins")?,
                games_played: row.try_get("games_played")?,
            });
        }
        Ok(stats)
    }
}
