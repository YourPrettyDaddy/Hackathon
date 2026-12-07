import { db } from "@/lib/db";
import { checkPassword, getCurrentUser, hashPassword, jsonError, startSession, validatePassword } from "@/lib/auth";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return jsonError("Нэвтрэх шаардлагатай.", 401);
  const { currentPassword, newPassword } = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof currentPassword !== "string" || !(await checkPassword(currentPassword, user.password_hash)))
    return jsonError("Одоогийн нууц үг буруу байна.", 400, "currentPassword");
  const pErr = validatePassword(newPassword);
  if (pErr) return jsonError(pErr, 400, "newPassword");
  if (currentPassword === newPassword)
    return jsonError("Шинэ нууц үг хуучнаасаа өөр байх ёстой.", 400, "newPassword");

  const hash = await hashPassword(newPassword as string);
  const v = user.session_version + 1; // invalidates sessions on other devices
  db.prepare("UPDATE users SET password_hash = ?, session_version = ? WHERE id = ?").run(hash, v, user.id);
  await startSession({ id: user.id, session_version: v });
  return Response.json({ ok: true });
}
