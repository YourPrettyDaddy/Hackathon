import "server-only";
import crypto from "node:crypto";
import type { InfosysSchedule } from "./infosys-map";

// infosys.ufe.edu.mn is a Next.js + NextAuth front end; the data lives on backinfo.ufe.edu.mn behind
// `Authorization: Bearer <session.token>`. We log in exactly like the browser does (NextAuth credentials),
// keep only the session cookie, and read a fresh token from /api/auth/session on every sync.
const SITE = "https://infosys.ufe.edu.mn";
const API = "https://backinfo.ufe.edu.mn";
const TIMEOUT = 15_000;

export type Semester = { id: number; semesterName: string };

export class InfosysError extends Error {
  constructor(message: string, public kind: "auth" | "expired" | "upstream") {
    super(message);
  }
}

// ---------------------------------------------------------------- cookie jar
type Jar = Map<string, string>;
function absorb(jar: Jar, res: Response) {
  for (const c of res.headers.getSetCookie()) {
    const kv = c.split(";")[0];
    const i = kv.indexOf("=");
    if (i > 0) jar.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim());
  }
}
const toHeader = (jar: Jar) => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
function parseHeader(cookie: string): Jar {
  const jar: Jar = new Map();
  for (const part of cookie.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) jar.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
  }
  return jar;
}
const isSessionCookie = (name: string) => name.includes("next-auth.session-token");

async function call(url: string, init: RequestInit = {}, jar?: Jar) {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT),
      headers: {
        "user-agent": "Mozilla/5.0 (UFE Hub)",
        accept: "application/json, text/html;q=0.9",
        ...(jar?.size ? { cookie: toHeader(jar) } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    });
  } catch {
    throw new InfosysError("infosys.ufe.edu.mn-тэй холбогдож чадсангүй. Дараа дахин оролдоно уу.", "upstream");
  }
  if (jar) absorb(jar, res);
  return res;
}

// ---------------------------------------------------------------- auth
/** Signs in with the student's infosys credentials. Returns the session cookie header (password is not kept). */
export async function login(rawUsername: string, password: string): Promise<string> {
  // Phones lower-case / auto-correct the student code; infosys expects it as printed (B26FA1331).
  const username = /^[a-z]\d{2}[a-z]{2}\d{4}$/i.test(rawUsername.trim()) ? rawUsername.trim().toUpperCase() : rawUsername.trim();
  const jar: Jar = new Map();
  const csrfRes = await call(`${SITE}/api/auth/csrf`, {}, jar);
  const { csrfToken } = (await csrfRes.json().catch(() => ({}))) as { csrfToken?: string };
  if (!csrfToken) throw new InfosysError("infosys нэвтрэх хуудас хариу өгсөнгүй.", "upstream");

  const res = await call(
    `${SITE}/api/auth/callback/credentials`,
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ csrfToken, username, password, redirect: "false", callbackUrl: `${SITE}/`, json: "true" }),
    },
    jar
  );
  const { url } = (await res.json().catch(() => ({}))) as { url?: string };
  const session = new Map([...jar].filter(([k]) => isSessionCookie(k)));
  const reason = loginError(url);
  if (reason !== null || !session.size) {
    // Diagnostics only — never the password.
    console.warn("[infosys] login failed", { status: res.status, reason, gotSession: session.size > 0, username });
    throw new InfosysError(explainLoginError(reason ?? "", username), "auth");
  }
  return toHeader(session);
}

/** NextAuth puts the authorize() error in the callback URL: …/api/auth/error?error=Error%3A%20User%20%22x%22%20not%20found. */
function loginError(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const e = new URL(url).searchParams.get("error");
    return e === null ? null : e.replace(/^Error:\s*/, "").trim();
  } catch {
    return /[?&]error=/.test(url) ? "" : null;
  }
}

/** Turn infosys's (English) reason into a clear Mongolian message, keeping the original for anything unknown. */
function explainLoginError(reason: string, username: string): string {
  if (/not\s*found|олдсонгүй/i.test(reason))
    return `infosys-д «${username}» нэртэй хэрэглэгч олдсонгүй. infosys-д нэвтэрдэг нэрээ (ихэвчлэн оюутны код, жишээ нь B26FA1331) яг адилхан бичнэ үү.`;
  if (/password|нууц/i.test(reason)) return "infosys-ийн нууц үг буруу байна. 👁 товчоор бичсэнээ шалгаад дахин оролдоно уу.";
  if (/lock|blocked|түгж/i.test(reason)) return "infosys таны эрхийг түр түгжсэн байна. Хэсэг хүлээгээд дахин оролдоно уу.";
  if (/csrf/i.test(reason)) return "infosys-ийн нэвтрэх хуудас шинэчлэгдсэн байна. Дахин оролдоно уу.";
  return reason ? `infosys нэвтрэлт амжилтгүй: ${reason}` : "infosys-ийн нэвтрэх нэр эсвэл нууц үг буруу байна.";
}

/** Reads the backinfo bearer token. NextAuth may roll the cookie, so the (possibly refreshed) cookie is returned too. */
export async function getToken(cookie: string): Promise<{ token: string; cookie: string }> {
  const jar = parseHeader(cookie);
  const res = await call(`${SITE}/api/auth/session`, {}, jar);
  const s = (await res.json().catch(() => ({}))) as { token?: string };
  if (!res.ok || !s.token) throw new InfosysError("infosys холболтын хугацаа дууссан. Дахин холбогдоно уу.", "expired");
  return { token: s.token, cookie: toHeader(new Map([...jar].filter(([k]) => isSessionCookie(k)))) };
}

/** Semester list is server-rendered into the my-schedule page (`pageProps.semesters.semesters`). */
export async function getSemesters(cookie: string): Promise<Semester[]> {
  const res = await call(`${SITE}/lesson-schedule/my-schedule`, { headers: { accept: "text/html" } }, parseHeader(cookie));
  if (res.status >= 300 && res.status < 400) throw new InfosysError("infosys холболтын хугацаа дууссан. Дахин холбогдоно уу.", "expired");
  const html = await res.text();
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  try {
    const list = JSON.parse(m![1]).props.pageProps.semesters.semesters as Semester[];
    return list.filter((s) => Number.isInteger(s.id)).map((s) => ({ id: s.id, semesterName: String(s.semesterName) }));
  } catch {
    throw new InfosysError("infosys-ээс улирлын жагсаалтыг уншиж чадсангүй.", "upstream");
  }
}

export async function getSchedule(token: string, semesterId: number): Promise<InfosysSchedule> {
  const res = await call(`${API}/lesson-schedule/my-schedule/${semesterId}/0`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/json" },
  });
  if (res.status === 401 || res.status === 403) throw new InfosysError("infosys холболтын хугацаа дууссан. Дахин холбогдоно уу.", "expired");
  if (!res.ok) throw new InfosysError(`infosys хуваарь өгсөнгүй (HTTP ${res.status}).`, "upstream");
  const j = (await res.json().catch(() => null)) as InfosysSchedule | null;
  if (!j || !Array.isArray(j.data)) throw new InfosysError("infosys-ийн хуваарийн хариу танигдсангүй.", "upstream");
  return j;
}

// ---------------------------------------------------------------- news (same bearer token)
export type InfosysNewsSummary = {
  id: number; title: string; abstract?: string | null; categoryName?: string | null; departmentName?: string | null;
  insertedDate?: { date?: string } | string | null;
};
export type InfosysNewsPage = { page: string | number; pageCount: number; count: number; data: InfosysNewsSummary[] };

async function apiGet<T>(token: string, path: string): Promise<T> {
  const res = await call(`${API}${path}`, { headers: { authorization: `Bearer ${token}`, accept: "application/json" } });
  if (res.status === 401 || res.status === 403) throw new InfosysError("infosys холболтын хугацаа дууссан. Дахин холбогдоно уу.", "expired");
  if (!res.ok) throw new InfosysError(`infosys хариу өгсөнгүй (HTTP ${res.status}).`, "upstream");
  const j = (await res.json().catch(() => null)) as T | null;
  if (!j) throw new InfosysError("infosys-ийн хариу танигдсангүй.", "upstream");
  return j;
}

/** `GET /news/list/page/{n}` — 30 items per page, newest first. */
export const getNewsPage = (token: string, page: number) => apiGet<InfosysNewsPage>(token, `/news/list/page/${page}`);

/** `GET /news/read/{id}` — full article (HTML body). */
export const getNewsItem = (token: string, id: number) =>
  apiGet<{ news: InfosysNewsSummary & { body?: string | null } }>(token, `/news/read/${id}`);

/** "2026-12-07 11:21:00.000000" | {date: "..."} → "2026-12-07 11:21" */
export function newsDate(v: InfosysNewsSummary["insertedDate"]): string {
  const s = typeof v === "string" ? v : v?.date ?? "";
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/);
  return m ? `${m[1]} ${m[2]}` : "";
}

// ---------------------------------------------------------------- at-rest sealing of the session cookie
function key() {
  const s = process.env.INFOSYS_SECRET || process.env.AUTH_SECRET || "dev-only-insecure-secret-ufe-assistant";
  return crypto.createHash("sha256").update(`infosys-cookie:${s}`).digest();
}
export function seal(plain: string) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString("base64")).join(".");
}
export function unseal(sealed: string) {
  const [iv, tag, ct] = sealed.split(".").map((p) => Buffer.from(p, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString("utf8");
}
