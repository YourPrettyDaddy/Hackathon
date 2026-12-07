import { db, type User } from "@/lib/db";
import { checkPassword, jsonError } from "@/lib/auth";
import { signSession } from "@/lib/session";

/**
 * Login for the mobile app. Same checks as /api/auth/login, but instead of setting the httpOnly
 * cookie it returns the session JWT, which the app keeps in secure storage and sends as
 * `Authorization: Bearer <token>`.
 */
export async function POST(req: Request) {
  const { email, password } = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof email !== "string" || typeof password !== "string" || !email || !password)
    return jsonError("Имэйл (эсвэл оюутны код) болон нууц үгээ оруулна уу.");
  const login = email.trim();
  const user = db.prepare("SELECT * FROM users WHERE email = ? OR student_code = ?").get(login.toLowerCase(), login.toUpperCase()) as User | undefined;
  if (!user || !(await checkPassword(password, user.password_hash)))
    return jsonError("Нэвтрэх нэр эсвэл нууц үг буруу байна.", 401);
  const token = await signSession({ uid: user.id, v: user.session_version });
  return Response.json({
    token,
    user: { id: user.id, username: user.username, email: user.email, student_code: user.student_code, avatar: user.avatar, role: user.role, phone: user.phone },
  });
}
