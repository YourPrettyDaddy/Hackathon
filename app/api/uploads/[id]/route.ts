import fs from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { getCurrentUser, jsonError } from "@/lib/auth";
import { UPLOAD_DIR } from "@/lib/post-extras";

/** Download a post attachment. Always as an attachment (never rendered inline), logged-in users only. */
export async function GET(_req: Request, c: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return jsonError("Нэвтрэх шаардлагатай.", 401);
  const id = Number((await c.params).id);
  const f = db.prepare("SELECT name, mime, stored FROM uploads WHERE id = ?").get(id) as { name: string; mime: string; stored: string } | undefined;
  if (!f || !/^[0-9a-f-]{36}$/.test(f.stored)) return jsonError("Файл олдсонгүй.", 404);
  const data = await fs.readFile(path.join(UPLOAD_DIR, f.stored)).catch(() => null);
  if (!data) return jsonError("Файл олдсонгүй.", 404);
  const ascii = f.name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new Response(new Uint8Array(data), {
    headers: {
      "content-type": f.mime,
      "content-length": String(data.length),
      "content-disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=3600",
    },
  });
}
