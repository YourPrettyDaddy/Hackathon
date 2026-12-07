import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { db } from "@/lib/db";
import { getCurrentUser, jsonError } from "@/lib/auth";
import { ensureUploadDir, FILE_TYPES, MAX_FILE, UPLOAD_DIR } from "@/lib/post-extras";

/** Upload one file for a post (multipart field "file"). Returns its id; the post links it on publish. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return jsonError("Нэвтрэх шаардлагатай.", 401);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return jsonError("Файл сонгоно уу.");
  if (file.size === 0) return jsonError("Файл хоосон байна.");
  if (file.size > MAX_FILE) return jsonError("Файл 15 MB-аас бага байх ёстой.");
  const ext = path.extname(file.name).slice(1).toLowerCase();
  const mime = FILE_TYPES[ext];
  if (!mime) return jsonError("PDF, Word, Excel, PowerPoint, текст, ZIP эсвэл зураг хавсаргана уу.");

  const name = path.basename(file.name).replace(/[\u0000-\u001f\\/]/g, "_").slice(0, 120) || `file.${ext}`;
  const stored = crypto.randomUUID();
  ensureUploadDir();
  await fs.writeFile(path.join(UPLOAD_DIR, stored), Buffer.from(await file.arrayBuffer()), { mode: 0o600 });
  const info = db.prepare("INSERT INTO uploads (user_id, name, mime, size, stored) VALUES (?,?,?,?,?)").run(user.id, name, mime, file.size, stored);
  return Response.json({ id: Number(info.lastInsertRowid), name, size: file.size, mime });
}
