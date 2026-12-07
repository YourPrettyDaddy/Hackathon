import { db } from "@/lib/db";
import { checkPassword, getCurrentUser, jsonError, validateEmail, validateStudentCode, validateUsername } from "@/lib/auth";

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return jsonError("Нэвтрэх шаардлагатай.", 401);
  const { username, email, currentPassword, studentCode, phone, avatar } = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const uErr = validateUsername(username);
  if (uErr) return jsonError(uErr, 400, "username");
  const eErr = validateEmail(email);
  if (eErr) return jsonError(eErr, 400, "email");

  const code = typeof studentCode === "string" ? studentCode.trim().toUpperCase() : "";
  if (code || user.role === "student") {
    const cErr = validateStudentCode(code);
    if (cErr) return jsonError(cErr, 400, "studentCode");
    if (db.prepare("SELECT 1 FROM users WHERE student_code = ? AND id <> ?").get(code, user.id))
      return jsonError("Энэ оюутны кодыг өөр хэрэглэгч ашиглаж байна.", 409, "studentCode");
  }
  const tel = typeof phone === "string" ? phone.trim() : "";
  if (tel && !/^\+?[\d\s-]{6,16}$/.test(tel)) return jsonError("Утасны дугаар буруу байна.", 400, "phone");

  let pic = user.avatar;
  if (typeof avatar === "string") {
    if (avatar && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(avatar) || avatar.length > 120_000))
      return jsonError("Профайл зураг буруу эсвэл хэт том байна.", 400, "avatar");
    pic = avatar;
  }

  const mail = (email as string).trim().toLowerCase();
  if (mail !== user.email.toLowerCase()) {
    // Changing the login email is sensitive → require the current password.
    if (typeof currentPassword !== "string" || !(await checkPassword(currentPassword, user.password_hash)))
      return jsonError("Имэйл солихын тулд одоогийн нууц үгээ зөв оруулна уу.", 400, "currentPassword");
    if (db.prepare("SELECT 1 FROM users WHERE email = ? AND id <> ?").get(mail, user.id))
      return jsonError("Энэ имэйлийг өөр хэрэглэгч ашиглаж байна.", 409, "email");
  }
  const name = (username as string).trim();
  db.prepare("UPDATE users SET username = ?, email = ?, student_code = ?, phone = ?, avatar = ? WHERE id = ?")
    .run(name, mail, code || null, tel, pic, user.id);
  return Response.json({ ok: true, username: name, email: mail, studentCode: code, phone: tel, avatar: pic });
}
