// Run: HUB_SQLITE_DRIVER=node node --import ./scripts/ts-resolve-hook.mjs scripts/test-kb-fallback.ts
// Knowledge search without FTS5 (node:sqlite) must still find the right regulation sections.
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hub-kbfb-"));
process.env.DATABASE_PATH = path.join(dir, "t.sqlite3");
const { db } = await import("../lib/db.ts");
const { searchKb } = await import("../lib/kb-search.ts");

const top = (q: string) => searchKb(q, { limit: 3 }).map((p) => p.title);
console.log("driver:", db.driver);
assert.ok(top("Ректорын нэрэмжит тэтгэлэгт хэн хамрагдах вэ").includes("Ректорын нэрэмжит тэтгэлэг"));
assert.ok(top("Гомдол гаргавал хэд хоногт хариу өгөх вэ").includes("Санал, гомдол шийдвэрлэх журам"));
assert.ok(top("Оюутны байранд яаж орох вэ").includes("Оюутны байрны журам"));
assert.deepEqual(searchKb("юу вэ"), [], "stop words only → nothing");
fs.rmSync(dir, { recursive: true, force: true });
console.log("kb-fallback: all assertions passed");
