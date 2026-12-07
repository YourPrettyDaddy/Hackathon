import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";

const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "hub.sqlite3");

/**
 * Database driver. better-sqlite3 (native) is used when it is installed — it has FTS5, which the AI knowledge
 * search needs. Where its native build fails (it is an optionalDependency, so `npm install` still succeeds),
 * Node's built-in node:sqlite is used instead; it has no FTS5, so lib/kb-search.ts falls back to a simple scan.
 */
type Row = Record<string, unknown>;
export type Stmt = {
  run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
};
export type Db = {
  prepare(sql: string): Stmt;
  exec(sql: string): unknown;
  close(): unknown;
  transaction<T>(fn: () => T): () => T;
  /** "better-sqlite3" | "node:sqlite" */
  driver: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __hubDb: Db | undefined;
}

// Resolve drivers at runtime, outside the bundler: inside Next's server build Node's own `require` is reached with
// eval (webpack would otherwise rewrite the call); in plain ESM scripts/tests, createRequire is used instead.
function runtimeRequire(): NodeRequire {
  try {
    const r = eval("require") as NodeRequire;
    if (typeof r === "function") return r;
  } catch {}
  return createRequire(path.join(process.cwd(), "package.json"));
}
const req = runtimeRequire();

function openDriver(file: string): Db {
  // HUB_SQLITE_DRIVER=node forces the fallback (used to test node:sqlite on machines that have both).
  if (process.env.HUB_SQLITE_DRIVER !== "node") try {
    const Better = req("better-sqlite3") as new (f: string) => Omit<Db, "driver">;
    const raw = new Better(file);
    return Object.assign(raw, { driver: "better-sqlite3" }) as unknown as Db;
  } catch (e) {
    if (process.env.HUB_REQUIRE_BETTER_SQLITE) throw e;
  }
  const { DatabaseSync } = req("node:sqlite") as typeof import("node:sqlite");
  return withTransactions(new DatabaseSync(file));
}

/**
 * node:sqlite returns rows with a null prototype, which React refuses to pass from a
 * server component to a client one. Copy them into plain objects, as better-sqlite3 does.
 */
const plain = (row: unknown) => (row && typeof row === "object" ? { ...(row as Row) } : row);

function withTransactions(raw: import("node:sqlite").DatabaseSync): Db {
  const prepare = raw.prepare.bind(raw);
  const db = {
    driver: "node:sqlite",
    exec: (sql: string) => raw.exec(sql),
    close: () => raw.close(),
    prepare(sql: string): Stmt {
      const stmt = prepare(sql);
      return {
        run: (...a: unknown[]) => stmt.run(...(a as [])),
        get: (...a: unknown[]) => plain(stmt.get(...(a as []))),
        all: (...a: unknown[]) => stmt.all(...(a as [])).map(plain),
      };
    },
    transaction<T>(fn: () => T) {
      return () => {
        raw.exec("BEGIN");
        try {
          const result = fn();
          raw.exec("COMMIT");
          return result;
        } catch (err) {
          raw.exec("ROLLBACK");
          throw err;
        }
      };
    },
  };
  return db;
}

/** FTS5 is available with better-sqlite3 but not with node:sqlite (as of Node 23). */
export function hasFts(): boolean {
  return db.driver === "better-sqlite3";
}

/**
 * Additive column migration that tolerates concurrent processes (`next build` workers): a column another
 * process just added is not an error. Returns true when this call added it.
 */
export function addColumnTo(db: Db, table: string, col: string, def: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (cols.some((c) => c.name === col)) return false;
  try {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    return true;
  } catch (e) {
    if (/duplicate column/i.test(String(e))) return false;
    throw e;
  }
}

/**
 * Several processes can initialise a fresh DB at the same moment (`next build` workers). Switching a new file
 * to WAL can report SQLITE_BUSY without honouring busy_timeout, so retry the whole setup with a short jittered wait.
 */
function open(): Db {
  for (let attempt = 0; ; attempt++) {
    try {
      return init();
    } catch (e) {
      if (attempt >= 30 || !/locked|busy/i.test(String((e as Error)?.message ?? e))) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50 + Math.floor(Math.random() * 150));
    }
  }
}

function init() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = openDriver(DB_PATH);
  try {
    setup(db);
    return db;
  } catch (e) {
    db.close(); // a failed attempt must not keep holding the lock
    throw e;
  }
}

function setup(db: Db) {
  // Several processes can open a fresh DB at once (`next build` workers): wait for the lock instead of failing.
  db.exec("PRAGMA busy_timeout = 10000");
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      username        TEXT NOT NULL,
      email           TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash   TEXT NOT NULL,
      session_version INTEGER NOT NULL DEFAULT 1,
      student_code    TEXT UNIQUE COLLATE NOCASE,
      phone           TEXT NOT NULL DEFAULT '',
      avatar          TEXT NOT NULL DEFAULT '',
      role            TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','teacher')),
      pubkey          TEXT,
      enc_privkey     TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- AI assistant threads
    CREATE TABLE IF NOT EXISTS conversations (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title      TEXT NOT NULL DEFAULT 'Шинэ чат',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_conv_user ON conversations(user_id, updated_at DESC);
    CREATE TABLE IF NOT EXISTS messages (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role            TEXT NOT NULL CHECK (role IN ('user','assistant')),
      content         TEXT NOT NULL,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, id);

    -- Teacher classes (анги/групп)
    CREATE TABLE IF NOT EXISTS cohorts (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name       TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS cohort_members (
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (cohort_id, user_id)
    );

    -- News feed
    CREATE TABLE IF NOT EXISTS posts (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cohort_id  INTEGER REFERENCES cohorts(id) ON DELETE CASCADE,
      content    TEXT NOT NULL,
      image      TEXT NOT NULL DEFAULT '',
      mentions   TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS post_reactions (
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type    TEXT NOT NULL,
      PRIMARY KEY (post_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS post_comments (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content    TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS comment_reactions (
      comment_id INTEGER NOT NULL REFERENCES post_comments(id) ON DELETE CASCADE,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type       TEXT NOT NULL,
      PRIMARY KEY (comment_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS post_saves (
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (post_id, user_id)
    );

    -- Friends
    CREATE TABLE IF NOT EXISTS friendships (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted')),
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (requester_id, addressee_id)
    );

    -- Messenger. Server only ever stores ciphertext (iv + ct) and wrapped chat keys.
    CREATE TABLE IF NOT EXISTS chats (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      is_group   INTEGER NOT NULL DEFAULT 0,
      name       TEXT NOT NULL DEFAULT '',
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS chat_members (
      chat_id   INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      enc_key   TEXT NOT NULL,
      last_read INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (chat_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS chat_messages (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id    INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      sender_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      iv         TEXT NOT NULL,
      ct         TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_cmsg ON chat_messages(chat_id, id);

    -- Calendar
    CREATE TABLE IF NOT EXISTS classes (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title      TEXT NOT NULL,
      code       TEXT NOT NULL DEFAULT '',
      kind       TEXT NOT NULL DEFAULT 'lecture',
      weekday    INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
      start_time TEXT NOT NULL,
      end_time   TEXT NOT NULL,
      room       TEXT NOT NULL DEFAULT '',
      teacher    TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS exams (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      cohort_id  INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title      TEXT NOT NULL,
      date       TEXT NOT NULL,
      start_time TEXT NOT NULL DEFAULT '',
      end_time   TEXT NOT NULL DEFAULT '',
      location   TEXT NOT NULL DEFAULT '',
      note       TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS events (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      exam_id    INTEGER REFERENCES exams(id) ON DELETE CASCADE,
      title      TEXT NOT NULL,
      kind       TEXT NOT NULL DEFAULT 'event',
      date       TEXT NOT NULL,
      start_time TEXT NOT NULL DEFAULT '',
      end_time   TEXT NOT NULL DEFAULT '',
      location   TEXT NOT NULL DEFAULT '',
      note       TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id, date);

    -- School-wide exam schedule, imported from the Excel file
    CREATE TABLE IF NOT EXISTS exam_schedule (
      id     INTEGER PRIMARY KEY AUTOINCREMENT,
      code   TEXT NOT NULL DEFAULT '',
      name   TEXT NOT NULL DEFAULT '',
      date   TEXT NOT NULL DEFAULT '',
      time   TEXT NOT NULL DEFAULT '',
      room   TEXT NOT NULL DEFAULT '',
      teacher TEXT NOT NULL DEFAULT '',
      raw    TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_exsched_code ON exam_schedule(code);

    CREATE TABLE IF NOT EXISTS notifications (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      text       TEXT NOT NULL,
      link       TEXT NOT NULL DEFAULT '',
      read       INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- SkillBridge: what a student can do and what they have built
    CREATE TABLE IF NOT EXISTS skill_profiles (
      user_id  INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      headline TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS skills (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name       TEXT NOT NULL COLLATE NOCASE,
      level      INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 3),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, name)
    );
    CREATE INDEX IF NOT EXISTS idx_skills_name ON skills(name);
    CREATE TABLE IF NOT EXISTS projects (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title       TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      link        TEXT NOT NULL DEFAULT '',
      tags        TEXT NOT NULL DEFAULT '[]',
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id, id DESC);
    -- A student asking to join someone's project in one of its needed roles
    CREATE TABLE IF NOT EXISTS project_requests (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role       TEXT NOT NULL DEFAULT '',
      status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (project_id, user_id)
    );

    -- Зөвлөгөө: teachers and mentor students, and students' requests for a time with them
    CREATE TABLE IF NOT EXISTS mentors (
      user_id  INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      subjects TEXT NOT NULL DEFAULT '',
      hours    TEXT NOT NULL DEFAULT '',
      room     TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS advice_requests (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mentor_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course     TEXT NOT NULL,
      topic      TEXT NOT NULL DEFAULT '',
      date       TEXT NOT NULL,
      start_time TEXT NOT NULL,
      status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled')),
      reply      TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Document editor
    CREATE TABLE IF NOT EXISTS docs (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      template   TEXT NOT NULL,
      title      TEXT NOT NULL,
      data       TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- infosys.ufe.edu.mn link. Only the (AES-GCM sealed) NextAuth session cookie is kept, never the password.
    CREATE TABLE IF NOT EXISTS infosys_links (
      user_id      INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      enc_cookie   TEXT NOT NULL,
      semesters    TEXT NOT NULL DEFAULT '[]',
      student_code TEXT NOT NULL DEFAULT '',
      student_name TEXT NOT NULL DEFAULT '',
      profession   TEXT NOT NULL DEFAULT '',
      last_sync    TEXT,
      last_semester INTEGER,
      connected_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  const addColumn = (table: string, col: string, def: string) => addColumnTo(db, table, col, def);
  // classes.source: 'manual' rows are the student's own; 'infosys' rows are replaced on every sync.
  addColumn("classes", "source", "TEXT NOT NULL DEFAULT 'manual'");
  // Per-member chat deletion: messages with id <= cleared_before are gone for this member only;
  // hidden = deleted from my list until someone writes again.
  addColumn("chat_members", "cleared_before", "INTEGER NOT NULL DEFAULT 0");
  addColumn("chat_members", "hidden", "INTEGER NOT NULL DEFAULT 0");
  // Comment replies: one level, like Facebook — a reply to a reply joins the same top-level comment.
  addColumn("post_comments", "parent_id", "INTEGER REFERENCES post_comments(id) ON DELETE CASCADE");
  // Optional term range (YYYY-MM-DD) — a weekly class only shows on dates inside it. NULL = open-ended.
  addColumn("classes", "valid_from", "TEXT");
  addColumn("classes", "valid_to", "TEXT");
  // The student's registered group for the course (infosys lessonGroupCode) — finals are scheduled per group.
  addColumn("classes", "grp", "TEXT NOT NULL DEFAULT ''");
  addColumn("exam_schedule", "grp", "TEXT NOT NULL DEFAULT ''");
  addColumn("exam_schedule", "end_time", "TEXT NOT NULL DEFAULT ''");
  addColumn("exam_schedule", "mode", "TEXT NOT NULL DEFAULT ''");
  // term_semester is set only when the student edits the term by hand (re-sync then keeps it).
  addColumn("infosys_links", "term_from", "TEXT");
  addColumn("infosys_links", "term_to", "TEXT");
  addColumn("infosys_links", "term_semester", "INTEGER");

  db.exec(`
    -- infosys news (backinfo /news/list + /news/read), synced with a connected student's session.
    CREATE TABLE IF NOT EXISTS news (
      id           INTEGER PRIMARY KEY,
      title        TEXT NOT NULL,
      abstract     TEXT NOT NULL DEFAULT '',
      body         TEXT NOT NULL DEFAULT '',
      category     TEXT NOT NULL DEFAULT '',
      department   TEXT NOT NULL DEFAULT '',
      published_at TEXT NOT NULL DEFAULT '',
      fetched_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_news_pub ON news(published_at DESC);
    CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

    -- Document catalog: templates a student pinned to «Түгээмэл».
    CREATE TABLE IF NOT EXISTS doc_pins (
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      template   TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, template)
    );
  `);
  // Full-text index for AI retrieval: knowledge sections (kind 'doc') and news (kind 'news').
  // FTS5 exists in better-sqlite3 only; with node:sqlite, lib/kb-search.ts scans in memory instead.
  if (db.driver === "better-sqlite3")
    db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS kb_fts USING fts5(
      kind UNINDEXED, ref UNINDEXED, title, heading, body,
      tokenize = "unicode61 remove_diacritics 2"
    );`);

  // Зөвлөгөө: time slots a mentor (teacher) opens for booking; a request may point at one.
  db.exec(`CREATE TABLE IF NOT EXISTS advice_slots (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    mentor_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date       TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time   TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (mentor_id, date, start_time)
  );
  CREATE INDEX IF NOT EXISTS idx_advice_slots_date ON advice_slots(date, start_time);`);
  addColumn("advice_requests", "slot_id", "INTEGER REFERENCES advice_slots(id) ON DELETE SET NULL");

  // Columns added by the Skills / avatar-frame features.
  addColumn("users", "avatar_frame", "TEXT NOT NULL DEFAULT ''");
  addColumn("projects", "roles", "TEXT NOT NULL DEFAULT '[]'");
}

export const db: Db = globalThis.__hubDb ?? (globalThis.__hubDb = open());

export type User = {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  session_version: number;
  student_code: string | null;
  phone: string;
  avatar: string;
  /** Decorative frame id from lib/frames.ts, or "" for none. */
  avatar_frame: string;
  role: "student" | "teacher";
  pubkey: string | null;
  enc_privkey: string | null;
  created_at: string;
};

/** Columns safe to show other users. */
export const PUB = "u.id, u.username, u.student_code, u.avatar, u.role";

export type Message = { id: number; role: "user" | "assistant"; content: string; created_at: string };

export function latestConversation(userId: number): { id: number } | null {
  return (
    (db
      .prepare("SELECT id FROM conversations WHERE user_id = ? ORDER BY updated_at DESC, id DESC LIMIT 1")
      .get(userId) as { id: number } | undefined) ?? null
  );
}

export function conversationMessages(convId: number): Message[] {
  return db
    .prepare("SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY id")
    .all(convId) as Message[];
}

export function notify(userId: number, text: string, link = "") {
  db.prepare("INSERT INTO notifications (user_id, text, link) VALUES (?, ?, ?)").run(userId, text, link);
}

/** True when the two users are accepted friends. */
export function areFriends(a: number, b: number) {
  return !!db
    .prepare(
      "SELECT 1 FROM friendships WHERE status = 'accepted' AND ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?))"
    )
    .get(a, b, b, a);
}

// ---------------------------------------------------------------- calendar
export type ClassRow = {
  id: number; title: string; code: string; kind: string; weekday: number;
  start_time: string; end_time: string; room: string; teacher: string;
  source: string; valid_from: string | null; valid_to: string | null; grp: string;
};
export type EventRow = {
  id: number; exam_id: number | null; title: string; kind: string; date: string;
  start_time: string; end_time: string; location: string; note: string;
};

const TIME_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const time = (v: unknown) => {
  const s = str(v, 5).replace(".", ":");
  return TIME_RE.test(s) ? s.padStart(5, "0") : "";
};

export function listClasses(userId: number) {
  return db.prepare("SELECT * FROM classes WHERE user_id = ? ORDER BY weekday, start_time").all(userId) as ClassRow[];
}
export function listEvents(userId: number) {
  return db.prepare("SELECT * FROM events WHERE user_id = ? ORDER BY date, start_time").all(userId) as EventRow[];
}

/** Returns an error string, or the new row id. */
export function addClass(userId: number, c: Record<string, unknown>, source: "manual" | "infosys" = "manual"): string | number {
  const title = str(c.title);
  const weekday = Number(c.weekday);
  const start = time(c.start ?? c.start_time);
  const end = time(c.end ?? c.end_time);
  if (!title) return "Хичээлийн нэр оруулна уу.";
  if (!(weekday >= 1 && weekday <= 7)) return "Гараг буруу байна.";
  if (!start || !end) return "Эхлэх, дуусах цагийг ЦЦ:ММ хэлбэрээр оруулна уу.";
  if (end <= start) return "Дуусах цаг эхлэх цагаас хойш байх ёстой.";
  const kind = ["lecture", "seminar", "lab"].includes(str(c.kind)) ? str(c.kind) : "lecture";
  const info = db
    .prepare("INSERT INTO classes (user_id, title, code, kind, weekday, start_time, end_time, room, teacher, source, grp, valid_from, valid_to) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(userId, title, str(c.code, 20).toUpperCase(), kind, weekday, start, end, str(c.room, 60), str(c.teacher, 80), source, normGroup(c.group ?? c.grp),
      DATE_RE.test(str(c.valid_from, 10)) ? str(c.valid_from, 10) : null, DATE_RE.test(str(c.valid_to, 10)) ? str(c.valid_to, 10) : null);
  return Number(info.lastInsertRowid);
}

export function addEvent(userId: number, e: Record<string, unknown>, examId: number | null = null): string | number {
  const title = str(e.title);
  const date = str(e.date, 10);
  if (!title) return "Гарчиг оруулна уу.";
  if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date))) return "Огноог ЖЖЖЖ-СС-ӨӨ хэлбэрээр оруулна уу.";
  const kind = ["exam", "deadline", "event"].includes(str(e.kind)) ? str(e.kind) : "event";
  const info = db
    .prepare("INSERT INTO events (user_id, exam_id, title, kind, date, start_time, end_time, location, note) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(userId, examId, title, kind, date, time(e.start ?? e.start_time), time(e.end ?? e.end_time), str(e.location ?? e.room, 80), str(e.note, 500));
  return Number(info.lastInsertRowid);
}

/** "614", 614, "614.0", " 1-637 " → comparable group code. */
export const normGroup = (v: unknown) => String(v ?? "").trim().replace(/\.0+$/, "").replace(/\s+/g, "").toUpperCase().slice(0, 30);

type ExamRow = { code: string; name: string; grp: string; date: string; time: string; end_time: string; room: string; mode: string };

/**
 * Match the imported school-wide exam schedule against the student's own classes and add the exams
 * to their calendar. Finals are per group, so when the class knows the student's group (infosys import)
 * only that group's slot is used; a course with several differently-timed groups and no known group
 * is skipped rather than flooding the calendar.
 */
export function matchExams(userId: number): {
  added: { title: string; date: string; time: string }[]; scheduleRows: number; ambiguous: string[];
} {
  const scheduleRows = (db.prepare("SELECT COUNT(*) AS n FROM exam_schedule").get() as { n: number }).n;
  const classes = listClasses(userId);
  const seen = new Set<string>();
  const added: { title: string; date: string; time: string }[] = [];
  const ambiguous: string[] = [];
  const exists = db.prepare("SELECT 1 FROM events WHERE user_id = ? AND kind = 'exam' AND title = ? AND date = ?");
  for (const c of classes) {
    const key = (c.code || c.title).toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const rows = (c.code
      ? db.prepare("SELECT * FROM exam_schedule WHERE REPLACE(UPPER(code), ' ', '') = ?").all(c.code.replace(/\s/g, "").toUpperCase())
      : db.prepare("SELECT * FROM exam_schedule WHERE name LIKE ?").all(`%${c.title}%`)) as ExamRow[];
    let pick = rows.filter((r) => DATE_RE.test(r.date));
    if (!pick.length) continue;
    const groups = new Set(classes.filter((x) => (x.code || x.title).toUpperCase() === key && x.grp).map((x) => normGroup(x.grp)));
    const mine = pick.filter((r) => r.grp && groups.has(normGroup(r.grp)));
    if (mine.length) pick = mine;
    else if (new Set(pick.map((r) => `${r.date} ${r.time}`)).size > 1) {
      ambiguous.push(c.code || c.title);
      continue;
    }
    for (const r of pick) {
      const title = `${c.title} — эцсийн шалгалт`;
      if (exists.get(userId, title, r.date)) continue;
      const note = ["Шалгалтын хуваариас автоматаар нэмэгдсэн.", r.mode, r.grp && `Групп ${r.grp}`].filter(Boolean).join(" · ");
      const id = addEvent(userId, { title, date: r.date, start: r.time, end: r.end_time, location: r.room, kind: "exam", note });
      if (typeof id === "number") added.push({ title, date: r.date, time: r.time });
    }
  }
  return { added, scheduleRows, ambiguous };
}
