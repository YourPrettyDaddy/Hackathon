import "server-only";
import { db } from "./db";
import { getNewsItem, getNewsPage, getToken, newsDate, seal, unseal } from "./infosys";
import { indexNews } from "./kb-search";
import { htmlToText } from "./kb-text";

// News is the same for every UFE student, so one connected student's infosys session is enough to keep
// the shared copy fresh. Runs at most every SYNC_EVERY, never concurrently, and only fetches new articles.
const SYNC_EVERY_MS = 3 * 60 * 60 * 1000;
const FIRST_RUN_PAGES = 5; // 150 most recent articles on the first sync
const MAX_PAGES = 5;

declare global {
  // eslint-disable-next-line no-var
  var __newsSync: Promise<NewsSyncResult> | undefined;
}

export type NewsSyncResult = { ok: boolean; added: number; message: string };

const meta = (k: string) => (db.prepare("SELECT value FROM app_meta WHERE key = ?").get(k) as { value: string } | undefined)?.value;
const setMeta = (k: string, v: string) =>
  db.prepare("INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(k, v);

export function newsStatus() {
  return {
    count: (db.prepare("SELECT COUNT(*) AS n FROM news").get() as { n: number }).n,
    lastSync: meta("news_last_sync") ?? null,
    lastError: meta("news_last_error") ?? null,
  };
}

/** Fire-and-forget friendly: returns the in-flight run, or null when synced recently. */
export function maybeSyncNews(force = false): Promise<NewsSyncResult> | null {
  if (globalThis.__newsSync) return globalThis.__newsSync;
  const last = Date.parse((meta("news_last_attempt") ?? "").replace(" ", "T") + "Z");
  if (!force && Number.isFinite(last) && Date.now() - last < SYNC_EVERY_MS) return null;
  globalThis.__newsSync = run().finally(() => {
    globalThis.__newsSync = undefined;
  });
  return globalThis.__newsSync;
}

async function withToken(): Promise<string | null> {
  const links = db
    .prepare("SELECT user_id, enc_cookie FROM infosys_links ORDER BY last_sync IS NULL, last_sync DESC LIMIT 5")
    .all() as { user_id: number; enc_cookie: string }[];
  for (const l of links) {
    try {
      const t = await getToken(unseal(l.enc_cookie));
      db.prepare("UPDATE infosys_links SET enc_cookie = ? WHERE user_id = ?").run(seal(t.cookie), l.user_id);
      return t.token;
    } catch {
      // expired or unreadable — try the next connected student
    }
  }
  return null;
}

async function run(): Promise<NewsSyncResult> {
  setMeta("news_last_attempt", new Date().toISOString().slice(0, 19).replace("T", " "));
  try {
    const token = await withToken();
    if (!token) {
      const message = "infosys-тэй холбогдсон оюутан алга — мэдээ шинэчлэх боломжгүй.";
      setMeta("news_last_error", message);
      return { ok: false, added: 0, message };
    }
    const known = db.prepare("SELECT 1 FROM news WHERE id = ?");
    const firstRun = !(db.prepare("SELECT 1 FROM news LIMIT 1").get());
    const pages = firstRun ? FIRST_RUN_PAGES : MAX_PAGES;
    const fresh: number[] = [];
    const summaries = new Map<number, Awaited<ReturnType<typeof getNewsPage>>["data"][number]>();
    for (let p = 1; p <= pages; p++) {
      const page = await getNewsPage(token, p);
      const items = Array.isArray(page.data) ? page.data : [];
      let newOnPage = 0;
      for (const it of items) {
        if (!Number.isInteger(it.id)) continue;
        summaries.set(it.id, it);
        if (!known.get(it.id)) {
          fresh.push(it.id);
          newOnPage++;
        }
      }
      if (!firstRun && newOnPage === 0) break; // caught up
      if (p >= page.pageCount) break;
    }

    const ins = db.prepare(
      `INSERT INTO news (id, title, abstract, body, category, department, published_at) VALUES (?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET title = excluded.title, abstract = excluded.abstract, body = excluded.body,
         category = excluded.category, department = excluded.department, published_at = excluded.published_at, fetched_at = datetime('now')`
    );
    let added = 0;
    // Fetch article bodies a few at a time.
    for (let i = 0; i < fresh.length; i += 5) {
      const batch = fresh.slice(i, i + 5);
      const details = await Promise.all(batch.map((id) => getNewsItem(token, id).catch(() => null)));
      db.transaction(() => {
        batch.forEach((id, k) => {
          const s = summaries.get(id)!;
          const d = details[k]?.news;
          const row = {
            id,
            title: String(d?.title ?? s.title ?? "").trim().slice(0, 300),
            abstract: htmlToText(String(d?.abstract ?? s.abstract ?? "")).slice(0, 1000),
            body: htmlToText(String(d?.body ?? "")).slice(0, 20_000),
            category: String(d?.categoryName ?? s.categoryName ?? "").slice(0, 120),
            department: String(d?.departmentName ?? s.departmentName ?? "").slice(0, 120),
            published: newsDate(d?.insertedDate ?? s.insertedDate),
          };
          if (!row.title) return;
          ins.run(row.id, row.title, row.abstract, row.body, row.category, row.department, row.published);
          indexNews(row);
          added++;
        });
      })();
    }
    setMeta("news_last_sync", new Date().toISOString().slice(0, 19).replace("T", " "));
    db.prepare("DELETE FROM app_meta WHERE key = 'news_last_error'").run();
    return { ok: true, added, message: added ? `${added} шинэ мэдээ татлаа.` : "Шинэ мэдээ алга." };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Мэдээ татахад алдаа гарлаа.";
    setMeta("news_last_error", message);
    console.error("[news-sync]", e);
    return { ok: false, added: 0, message };
  }
}
