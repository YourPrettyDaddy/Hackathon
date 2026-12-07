import { db } from "@/lib/db";
import { bad, id, route, text } from "@/lib/api";
import { maybeSyncNews, newsStatus } from "@/lib/infosys-news";

const PAGE = 20;

/**
 * GET ?id=123        → one article
 * GET ?q=…&page=1    → newest first, optional search over title/abstract/body
 * Every call also nudges the throttled background sync.
 */
export const GET = route(({ req }) => {
  void maybeSyncNews()?.catch(() => {});
  const u = new URL(req.url).searchParams;
  if (u.get("id")) {
    const item = db.prepare("SELECT * FROM news WHERE id = ?").get(id(u.get("id")));
    if (!item) bad("Мэдээ олдсонгүй.", 404);
    return { item };
  }
  const q = text(u.get("q"), 80);
  const page = Math.max(1, Math.min(200, Number(u.get("page")) || 1));
  const where = q ? "WHERE title LIKE ? OR abstract LIKE ? OR body LIKE ? OR category LIKE ?" : "";
  const args = q ? Array(4).fill(`%${q}%`) : [];
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM news ${where}`).get(...args) as { n: number }).n;
  const items = db
    .prepare(`SELECT id, title, abstract, category, department, published_at FROM news ${where} ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?`)
    .all(...args, PAGE, (page - 1) * PAGE);
  return { items, total, page, pageSize: PAGE, status: newsStatus() };
});

/** { sync: true } → refresh now (still single-flight). */
export const POST = route(async ({ body }) => {
  if (!body.sync) bad("Буруу хүсэлт.");
  const r = await (maybeSyncNews(true) ?? Promise.resolve({ ok: true, added: 0, message: "Шинэчилж байна." }));
  return { ...r, status: newsStatus() };
});
