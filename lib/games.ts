import "server-only";
import { areFriends, db, PUB } from "./db";
import { bad, text } from "./api";

/** The games on the Games page. Scores are "higher is better" for every game. */
export const GAME_IDS = ["song", "memory", "quiz", "math"] as const;
export type GameId = (typeof GAME_IDS)[number];
export const MAX_SCORE = 5000;

db.exec(`
  CREATE TABLE IF NOT EXISTS game_scores (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game       TEXT NOT NULL,
    score      INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS game_scores_game ON game_scores (game, score DESC);

  -- Games students make themselves: one self-contained HTML file each.
  CREATE TABLE IF NOT EXISTS community_games (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    hue         INTEGER NOT NULL DEFAULT 222,
    code        TEXT NOT NULL,
    published   INTEGER NOT NULL DEFAULT 0,
    plays       INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

export const isGame = (v: unknown): v is GameId => typeof v === "string" && (GAME_IDS as readonly string[]).includes(v);

/** Student games are scored under the key "u:<id>". Scores they report are not checked, only capped. */
export const COMMUNITY_MAX_SCORE = 1_000_000;
export const communityKey = (id: number) => `u:${id}`;
export function communityGameFromKey(v: unknown) {
  const m = typeof v === "string" ? /^u:(\d+)$/.exec(v) : null;
  return m ? (db.prepare("SELECT id FROM community_games WHERE id = ? AND published = 1").get(Number(m[1])) as { id: number } | undefined) : undefined;
}

export const MAX_CODE = 200_000;

export type CommunityGame = {
  id: number; user_id: number; title: string; description: string; hue: number; published: number; plays: number;
  created_at: string; updated_at: string; code?: string;
};

const COLS = "g.id, g.user_id, g.title, g.description, g.hue, g.published, g.plays, g.created_at, g.updated_at";
const AUTHOR = "u.username AS author, u.avatar AS author_avatar, u.student_code AS author_code";

/** Published games, plus the user's own drafts. Without the code. */
export function listCommunity(userId: number) {
  return db
    .prepare(
      `SELECT ${COLS}, ${AUTHOR} FROM community_games g JOIN users u ON u.id = g.user_id
       WHERE g.published = 1 OR g.user_id = ? ORDER BY g.published, g.plays DESC, g.updated_at DESC`,
    )
    .all(userId);
}

/** One game with its code, if the user may see it (published, or their own). */
export function getCommunity(id: number, userId: number) {
  return db
    .prepare(`SELECT ${COLS}, g.code, ${AUTHOR} FROM community_games g JOIN users u ON u.id = g.user_id WHERE g.id = ? AND (g.published = 1 OR g.user_id = ?)`)
    .get(id, userId) as (CommunityGame & { code: string; author: string }) | undefined;
}

/** The five best players of one game, and the user's own best. */
export function topFor(game: string, userId: number) {
  const top = (
    db
      .prepare(
        `SELECT ${PUB}, MAX(s.score) AS score FROM game_scores s JOIN users u ON u.id = s.user_id
         WHERE s.game = ? GROUP BY u.id ORDER BY score DESC, MIN(s.created_at) LIMIT 5`,
      )
      .all(game) as { id: number }[]
  ).map((r) => ({ ...r, me: r.id === userId, friend: r.id !== userId && areFriends(userId, r.id) }));
  const best = (db.prepare("SELECT MAX(score) AS s FROM game_scores WHERE user_id = ? AND game = ?").get(userId, game) as { s: number | null }).s;
  return { top, best };
}

export function saveScore(userId: number, game: string, score: number) {
  db.prepare("INSERT INTO game_scores (user_id, game, score) VALUES (?, ?, ?)").run(userId, game, score);
}

/** The player's best per game, and each game's top five players (one row per player). */
export function scoreboard(userId: number) {
  const best = Object.fromEntries(
    (db.prepare("SELECT game, MAX(score) AS score FROM game_scores WHERE user_id = ? GROUP BY game").all(userId) as { game: string; score: number }[])
      .map((r) => [r.game, r.score]),
  ) as Partial<Record<GameId, number>>;
  const top = db.prepare(
    `SELECT ${PUB}, MAX(s.score) AS score FROM game_scores s JOIN users u ON u.id = s.user_id
     WHERE s.game = ? GROUP BY u.id ORDER BY score DESC, MIN(s.created_at) LIMIT 5`,
  );
  const boards = Object.fromEntries(
    GAME_IDS.map((g) => [
      g,
      (top.all(g) as { id: number }[]).map((r) => ({ ...r, me: r.id === userId, friend: r.id !== userId && areFriends(userId, r.id) })),
    ]),
  );
  return { best, boards };
}

/** Validates the editable fields of a student game. */
export function gameFields(body: Record<string, any>) {
  const title = text(body.title, 60);
  if (!title) bad("Тоглоомын нэрээ бичнэ үү.");
  const code = typeof body.code === "string" ? body.code : "";
  if (!code.trim()) bad("Тоглоомын кодоо оруулна уу.");
  if (code.length > MAX_CODE) bad(`Код хэт урт байна (${Math.round(MAX_CODE / 1000)} мянган тэмдэгтээс ихгүй).`);
  const hue = Math.round(Number(body.hue));
  return {
    title,
    description: text(body.description, 240),
    hue: Number.isFinite(hue) ? ((hue % 360) + 360) % 360 : 222,
    code,
    published: body.published ? 1 : 0,
  };
}
