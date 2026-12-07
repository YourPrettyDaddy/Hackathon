import fs from "node:fs";
import path from "node:path";
import { addColumnTo, db } from "./db";
import "./community"; // posts.department_id

/**
 * Post attachments (one file per post) and polls.
 * Files live on disk next to the database (data/uploads) under random names; the original name and
 * type are kept in `uploads`. They are only ever served as downloads to logged-in users.
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS uploads (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    mime       TEXT NOT NULL,
    size       INTEGER NOT NULL,
    stored     TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS polls (
    post_id INTEGER PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
    options TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS poll_votes (
    post_id  INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    option   INTEGER NOT NULL,
    voted_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (post_id, user_id)
  );
`);
addColumnTo(db, "posts", "file_id", "INTEGER REFERENCES uploads(id) ON DELETE SET NULL");

const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "hub.sqlite3");
export const UPLOAD_DIR = path.join(path.dirname(DB_PATH), "uploads");
export const MAX_FILE = 15 * 1024 * 1024;

/** Extension → MIME type we serve it as. Anything else is refused. */
export const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
  zip: "application/zip",
  rar: "application/vnd.rar",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

export function ensureUploadDir() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true, mode: 0o700 });
}

export type PollView = { options: { text: string; votes: number }[]; total: number; mine: number | null };

/** Poll + file details for a set of posts (ids are integers from our own query). */
export function extrasFor(postIds: number[], me: number) {
  const polls = new Map<number, PollView>();
  const files = new Map<number, { id: number; name: string; size: number; mime: string }>();
  if (!postIds.length) return { polls, files };
  const ids = postIds.join(",");
  for (const p of db.prepare(`SELECT post_id, options FROM polls WHERE post_id IN (${ids})`).all() as { post_id: number; options: string }[]) {
    const texts = JSON.parse(p.options) as string[];
    const counts = new Array(texts.length).fill(0);
    let mine: number | null = null;
    for (const v of db.prepare("SELECT user_id, option FROM poll_votes WHERE post_id = ?").all(p.post_id) as { user_id: number; option: number }[]) {
      if (v.option >= 0 && v.option < counts.length) counts[v.option]++;
      if (v.user_id === me) mine = v.option;
    }
    polls.set(p.post_id, { options: texts.map((text, i) => ({ text, votes: counts[i] })), total: counts.reduce((a, b) => a + b, 0), mine });
  }
  for (const f of db
    .prepare(`SELECT p.id AS post_id, u.id, u.name, u.size, u.mime FROM posts p JOIN uploads u ON u.id = p.file_id WHERE p.id IN (${ids})`)
    .all() as { post_id: number; id: number; name: string; size: number; mime: string }[])
    files.set(f.post_id, { id: f.id, name: f.name, size: f.size, mime: f.mime });
  return { polls, files };
}
