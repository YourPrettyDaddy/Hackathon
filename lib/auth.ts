import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { db, type User } from "./db";
import { SESSION_COOKIE, bearerToken, cookieOptions, signSession, verifySession } from "./session";

export async function getCurrentUser(): Promise<User | null> {
  const store = await cookies();
  // Web uses the httpOnly cookie; the mobile app sends the same JWT as a Bearer token.
  const token = store.get(SESSION_COOKIE)?.value ?? bearerToken((await headers()).get("authorization"));
  const s = await verifySession(token);
  if (!s) return null;
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(s.uid) as User | undefined;
  // session_version lets a password change sign out every other device.
  if (!user || user.session_version !== s.v) return null;
  return user;
}

export async function requireUser(): Promise<User> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}

export async function startSession(u: Pick<User, "id" | "session_version">) {
  const token = await signSession({ uid: u.id, v: u.session_version });
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions);
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export const hashPassword = (p: string) => bcrypt.hash(p, 11);
export const checkPassword = (p: string, h: string) => bcrypt.compare(p, h);

// ---- validation (shared by API routes) ----
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 254 || !EMAIL_RE.test(v.trim())) return "Имэйл хаяг буруу байна.";
  return null;
}
export function validateUsername(v: unknown): string | null {
  if (typeof v !== "string" || v.trim().length < 2) return "Нэр хамгийн багадаа 2 тэмдэгттэй байна.";
  if (v.trim().length > 40) return "Нэр 40 тэмдэгтээс хэтрэхгүй.";
  return null;
}
/** UFE student codes look like B26FA1315. */
export function validateStudentCode(v: unknown): string | null {
  if (typeof v !== "string" || !/^[A-Z]\d{2}[A-Z]{2}\d{4}$/i.test(v.trim()))
    return "Оюутны код буруу байна. Жишээ: B26FA1315";
  return null;
}
export function validatePassword(v: unknown): string | null {
  if (typeof v !== "string" || v.length < 8) return "Нууц үг хамгийн багадаа 8 тэмдэгттэй байна.";
  if (v.length > 128) return "Нууц үг хэт урт байна.";
  return null;
}

export function jsonError(message: string, status = 400, field?: string) {
  return Response.json({ error: message, field }, { status });
}
