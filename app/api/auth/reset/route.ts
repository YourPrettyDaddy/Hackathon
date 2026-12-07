import { db, type User } from "@/lib/db";
import { resetAccount } from "@/lib/password-reset";
import { hashPassword, jsonError, validatePassword } from "@/lib/auth";
import { InfosysError, login as infosysLogin } from "@/lib/infosys";

/**
 * Forgot password: a student proves who they are by signing in to infosys with their student code,
 * then sets a new Hub password. Nothing is emailed; the infosys password is used once and never stored.
 * What happens to the encrypted chats is in lib/password-reset.ts.
 */

const WINDOW_MS = 15 * 60_000;
const MAX_TRIES = 5;
const tries = new Map<string, number[]>();

function limited(key: string) {
  const now = Date.now();
  const recent = (tries.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  tries.set(key, recent);
  return recent.length > MAX_TRIES;
}

export async function POST(req: Request) {
  const { studentCode, infosysPassword, newPassword } = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const code = typeof studentCode === "string" ? studentCode.trim().toUpperCase() : "";
  if (!code) return jsonError("Оюутны кодоо оруулна уу.", 400, "studentCode");
  if (typeof infosysPassword !== "string" || !infosysPassword) return jsonError("infosys-ийн нууц үгээ оруулна уу.", 400, "infosysPassword");
  const pErr = validatePassword(newPassword);
  if (pErr) return jsonError(pErr, 400, "newPassword");

  const ip = (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (limited(`code:${code}`) || limited(`ip:${ip}`))
    return jsonError("Хэт олон оролдлого. 15 минутын дараа дахин оролдоно уу.", 429);

  const user = db.prepare("SELECT * FROM users WHERE student_code = ?").get(code) as User | undefined;
  if (!user) return jsonError("Ийм оюутны кодтой UFE Hub бүртгэл алга.", 404, "studentCode");

  try {
    await infosysLogin(code, infosysPassword);
  } catch (e) {
    if (e instanceof InfosysError && e.kind === "auth") return jsonError(e.message, 401, "infosysPassword");
    return jsonError("infosys одоогоор хариу өгөхгүй байна. Хэсэг хүлээгээд дахин оролдоно уу.", 502);
  }

  const hash = await hashPassword(newPassword as string);
  resetAccount(user.id, hash);
  console.info("[reset] password reset via infosys", { userId: user.id });
  return Response.json({ ok: true });
}
