// Run: node --import ./scripts/ts-resolve-hook.mjs scripts/test-doc-actions.ts
import assert from "node:assert/strict";
import { draftFromAction, templatesForPrompt } from "../lib/doc-actions.ts";
import { renderForm, getTemplate } from "../lib/forms.ts";
import type { DocData } from "../lib/esha.ts";

const student = { name: "Б.Төгөлдөр", code: "B26FA0001", program: "Мэдээллийн систем", course: "1", phone: "", email: "t@demo.mn" };
const today = "2026-12-07";

// Form: profile prefilled, valid values kept, invalid select / unknown keys / bad date dropped.
const leave = draftFromAction(
  { type: "create_document", template: "chuluu", values: { reason: "Эрүүл мэндийн шалтгаан", period: "хоёр жилийн", from: "2026-2027 оны хаврын улирал", hacker: "x", date: "tomorrow" } },
  student, today
);
assert.ok(typeof leave !== "string");
assert.equal(leave.kind, "form");
assert.equal(leave.title, "Сургалтын чөлөө авах хүсэлт");
const v = (leave.data as { values: Record<string, string> }).values;
assert.equal(v.name, "Б.Төгөлдөр");
assert.equal(v.program, "Мэдээллийн систем");
assert.equal(v.reason, "эрүүл мэндийн", "select matched case-insensitively inside a longer phrase");
assert.equal(v.period, undefined, "option not in the list is dropped");
assert.equal(v.hacker, undefined, "unknown keys ignored");
assert.equal(v.date, today, "invalid date keeps today's");
const html = renderForm(getTemplate("chuluu")!, v);
assert.match(html, /эрүүл мэндийн шалтгаанаар/);
assert.match(html, /class="f-blank">Хугацаа</, "missing period shows as a highlighted blank");

// ЭША: cover fields + custom sections, references section kept at the end.
const esha = draftFromAction(
  { type: "create_document", template: "biye-daalt", cover: { topic: "Монголын инфляци", course: "Макро эдийн засаг / ECN101", group: "1-205", evil: "<script>" },
    sections: [{ title: "Оршил", text: "Сэдвийн үндэслэлээ бич.\nЗорилгоо тодорхойл." }, { title: "Нэгдүгээр бүлэг. Онол", text: "<b>Инфляцийн</b> онолын тойм." }] },
  student, today
);
assert.ok(typeof esha !== "string");
assert.equal(esha.kind, "esha");
assert.equal(esha.title, "Бие даан гүйцэтгэх ажил — Монголын инфляци");
const d = esha.data as DocData;
assert.equal(d.cover?.topic, "Монголын инфляци");
assert.equal(d.cover?.group, "1-205");
assert.match(d.cover!.author, /Б\.Төгөлдөр \/B26FA0001\//);
assert.deepEqual(d.sections.map((s) => s.title), ["Оршил", "Нэгдүгээр бүлэг. Онол", "НОМ ЗҮЙ"]);
assert.equal(d.sections[0].html, "<p>Сэдвийн үндэслэлээ бич.</p><p>Зорилгоо тодорхойл.</p>");
assert.equal(d.sections[1].html, "<p>&lt;b&gt;Инфляцийн&lt;/b&gt; онолын тойм.</p>", "model text is escaped, not injected as HTML");

// ЭША without sections keeps the template's default chapters.
const plain = draftFromAction({ template: "dadlaga" }, student, today);
assert.ok(typeof plain !== "string" && (plain.data as DocData).sections.length >= 4);

assert.match(String(draftFromAction({ template: "nope" }, student, today)), /Ийм загвар алга/);

const p = templatesForPrompt();
assert.match(p, /chuluu \(өргөдөл\).*reason="эрүүл мэндийн"/);
assert.match(p, /biye-daalt \(ЭША\)/);
assert.doesNotMatch(p, /values: \{[^}]*\bname\b/, "auto-filled profile fields are not asked from the model");
console.log("doc-actions: all assertions passed");
