import { db, type User } from "@/lib/db";
import { hashPassword, jsonError, startSession, validateEmail, validatePassword, validateStudentCode, validateUsername } from "@/lib/auth";

export async function POST(req: Request) {
  const { username, email, password, studentCode, role } = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const isTeacher = role === "teacher";

  const uErr = validateUsername(username);
  if (uErr) return jsonError(uErr, 400, "username");
  // Students are found by their code (friend requests, class lists), so it is required for them.
  const code = typeof studentCode === "string" ? studentCode.trim().toUpperCase() : "";
  if (!isTeacher || code) {
    const cErr = validateStudentCode(code);
    if (cErr) return jsonError(cErr, 400, "studentCode");
  }
  const eErr = validateEmail(email);
  if (eErr) return jsonError(eErr, 400, "email");
  const pErr = validatePassword(password);
  if (pErr) return jsonError(pErr, 400, "password");

  const mail = (email as string).trim().toLowerCase();
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(mail))
    return jsonError("Энэ имэйлээр бүртгэл аль хэдийн үүссэн байна.", 409, "email");
  if (code && db.prepare("SELECT 1 FROM users WHERE student_code = ?").get(code))
    return jsonError("Энэ оюутны кодоор бүртгэл үүссэн байна.", 409, "studentCode");

  const hash = await hashPassword(password as string);
  const info = db
    .prepare("INSERT INTO users (username, email, password_hash, student_code, role) VALUES (?, ?, ?, ?, ?)")
    .run((username as string).trim(), mail, hash, code || null, isTeacher ? "teacher" : "student");
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(info.lastInsertRowid) as User;
  await startSession(user);
  return Response.json({ ok: true });
}
