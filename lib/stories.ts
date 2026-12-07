import { db } from "./db";

/** 24-hour stories: a photo or a short text on a coloured background. Everyone logged in can see them, like the feed. */
db.exec(`
  CREATE TABLE IF NOT EXISTS stories (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    image      TEXT NOT NULL DEFAULT '',
    text       TEXT NOT NULL DEFAULT '',
    bg         TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_stories_time ON stories(created_at);
  CREATE TABLE IF NOT EXISTS story_views (
    story_id  INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
    user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    viewed_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (story_id, user_id)
  );
`);

export const STORY_HOURS = 24;
export const LIVE = `s.created_at > datetime('now', '-${STORY_HOURS} hours')`;
/** Background choices for text stories (the client shows the same list). */
export const STORY_BGS = ["violet", "blue", "green", "orange", "pink", "dark"] as const;

/** Drop expired stories (and their views) — cheap, run on every new story. */
export function purgeStories() {
  db.prepare(`DELETE FROM stories WHERE created_at <= datetime('now', '-${STORY_HOURS} hours')`).run();
}
