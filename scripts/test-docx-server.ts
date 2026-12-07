// Run: node --import ./scripts/ts-resolve-hook.mjs scripts/test-docx-server.ts
// The .docx builders must work in Node (chat download links), not only in the browser.
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { Packer } from "docx";
import { htmlToBlocks } from "../lib/html-blocks.ts";
import { buildFormDocument } from "../lib/form-docx.ts";
import { buildEshaDocument } from "../lib/esha-docx.ts";
import { getTemplate, renderForm } from "../lib/forms.ts";
import { newDoc } from "../lib/esha.ts";

// --- htmlToBlocks (DOM-free) keeps blocks, formatting, layout classes; drops scripts.
const b = htmlToBlocks('<div class="f-to">Албаны дарга танаа</div><h1 class="f-title">ӨРГӨДӨЛ</h1><p>Би <b>тод</b> &amp; <i>налуу</i><br>шинэ мөр</p><script>alert(1)</script><div class="f-sign"><p>Утас: <span class="f-blank">Утас</span></p></div><ul><li>нэг</li></ul>');
assert.deepEqual(b.map((x) => [x.type, x.cls ?? "", x.runs.map((r) => r.text).join("")]), [
  ["p", "f-to", "Албаны дарга танаа"],
  ["h", "f-title", "ӨРГӨДӨЛ"],
  ["p", "", "Би тод & налуу"],
  ["p", "", "шинэ мөр"],
  ["p", "f-sign", "Утас: Утас"],
  ["li", "", "нэг"],
]);
assert.deepEqual(b[2].runs.map((r) => [r.text, !!r.bold, !!r.italic]), [["Би ", false, false], ["тод", true, false], [" & ", false, false], ["налуу", false, true]]);

/** Minimal zip reader: return word/document.xml text. */
function documentXml(buf: Buffer) {
  let eocd = buf.length - 22;
  while (buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < buf.readUInt16LE(eocd + 10); i++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), off = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nl);
    if (name === "word/document.xml") {
      const s = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
      const data = buf.subarray(s, s + size);
      return (method === 8 ? inflateRawSync(data) : data).toString("utf8");
    }
    p += 46 + nl + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  throw new Error("no document.xml");
}

// --- Form document
const t = getTemplate("chuluu")!;
const html = renderForm(t, { name: "Б.Төгөлдөр", code: "B26FA0001", program: "Мэдээллийн систем", course: "1", reason: "эрүүл мэндийн", period: "нэг улирлын", from: "2026-2027 оны хаврын улирал", date: "2026-12-07" });
const formXml = documentXml(await Packer.toBuffer(await buildFormDocument("Чөлөөний хүсэлт", html)));
assert.match(formXml, /ӨРГӨДӨЛ/);
assert.match(formXml, /эрүүл мэндийн шалтгаанаар/);
assert.match(formXml, /<w:jc w:val="center"\/>/, "title centred");
assert.match(formXml, /w:left="4536"/, "addressee block indented 8cm");
assert.match(formXml, /Утас: \.{20}/, "empty phone becomes a dotted line, not a highlighted label");
assert.doesNotMatch(formXml, /f-blank|<span/);

// --- ЭША document
const esha = newDoc("biye-daalt", { username: "Б.Төгөлдөр", studentCode: "B26FA0001" });
esha.cover!.topic = "Уламжлалын хэрэглээ";
const eshaXml = documentXml(await Packer.toBuffer(await buildEshaDocument("Бие даалт", esha)));
assert.match(eshaXml, /БИЕ ДААН ГҮЙЦЭТГЭХ АЖИЛ/);
assert.match(eshaXml, /Уламжлалын хэрэглээ/);
assert.match(eshaXml, /ОРШИЛ/);
assert.match(eshaXml, /НОМ ЗҮЙ/);
console.log("docx-server: all assertions passed");
