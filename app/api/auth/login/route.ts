import { db, type User } from "@/lib/db";
import { checkPassword, jsonError, startSession } from "@/lib/auth";

export async function POST(req: Request) {
  const { email, password } = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof email !== "string" || typeof password !== "string" || !email || !password)
    return jsonError("Имэйл (эсвэл оюутны код) болон нууц үгээ оруулна уу.");
  const login = email.trim();
  const user = db.prepare("SELECT * FROM users WHERE email = ? OR student_code = ?").get(login.toLowerCase(), login.toUpperCase()) as User | undefined;
  // Same message for unknown account and wrong password (no account enumeration).
  if (!user || !(await checkPassword(password, user.password_hash)))
    return jsonError("Нэвтрэх нэр эсвэл нууц үг буруу байна.", 401);
  await startSession(user);
  return Response.json({ ok: true });
}
