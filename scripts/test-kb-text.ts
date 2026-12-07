// Run: node scripts/test-kb-text.ts
import assert from "node:assert/strict";
import { ftsQuery, htmlToText, splitSections } from "../lib/kb-text.ts";

assert.equal(ftsQuery("Оюутны байранд яаж орох вэ?"), '"оюут"* OR "байра"* OR "орох"*');
assert.equal(ftsQuery("Эцсийн шалгалтад хоцорвол юу болох вэ"), '"эцси"* OR "шалгал"* OR "хоцор"*');
assert.equal(ftsQuery("юу вэ ?"), "", "only stop words → nothing to search");
assert.match(ftsQuery("GPA 3.70 хэд байх ёстой"), /"gpa"\* OR "70"/);

const secs = splitSections("# Журам\n\n> Эх\n\n## 1. Нийтлэг\n\nа\n\n## 2. Эрх\n\nб");
assert.deepEqual(secs.map((s) => s.heading), ["", "1. Нийтлэг", "2. Эрх"]);
const long = splitSections("## Урт\n\n" + Array.from({ length: 30 }, (_, i) => `Догол ${i} `.repeat(20)).join("\n\n"), 1000);
assert.ok(long.length > 3 && long.every((s) => s.body.length <= 1300 && s.heading === "Урт"), "long section chunked with heading kept");

assert.equal(
  htmlToText("<p>Хичээл&nbsp;сонголт:</p><ul><li>2026.11.17</li><li>B23 &amp; өмнөх</li></ul><br>Баярлалаа &#8211; БСА"),
  "Хичээл сонголт:\n• 2026.11.17\n• B23 & өмнөх\n\nБаярлалаа – БСА"
);
console.log("kb-text: all assertions passed");
