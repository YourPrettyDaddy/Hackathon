import { DOMParser } from "linkedom";
import { db } from "@/lib/db";
import { bad, id, route } from "@/lib/api";
import { docxBuffer, docxFileName } from "@/lib/esha-docx";
import { formDocxBuffer, formFileName } from "@/lib/form-docx";
import { getTemplate, renderForm } from "@/lib/forms";
import type { DocData } from "@/lib/esha";

export const runtime = "nodejs";

// The Word builders are shared with the browser and parse HTML fragments through the DOMParser
// global. linkedom, unlike browsers, does not wrap a fragment in <html><body>, so do it here.
class FragmentParser {
  parseFromString(html: string, type: string) {
    return new DOMParser().parseFromString(`<!doctype html><html><head></head><body>${html}</body></html>`, type as "text/html");
  }
}
(globalThis as { DOMParser?: unknown }).DOMParser = FragmentParser; // Node has none of its own

/**
 * GET ?id= → the saved document as a .docx file, built exactly like the web's «Word татах».
 * Used by the mobile app, which lists and downloads documents but has no editor.
 */
export const GET = route(async ({ user, req }) => {
  const docId = id(new URL(req.url).searchParams.get("id"));
  const doc = db.prepare("SELECT template, title, data FROM docs WHERE id = ? AND user_id = ?").get(docId, user.id) as
    | { template: string; title: string; data: string }
    | undefined;
  if (!doc) bad("Баримт олдсонгүй.", 404);
  const data = JSON.parse(doc.data || "{}");
  const tpl = getTemplate(doc.template);

  let buf: Buffer;
  let name: string;
  if (tpl?.kind === "form") {
    const html: string = typeof data.customHtml === "string" && data.customHtml ? data.customHtml : renderForm(tpl, data.values ?? {});
    buf = await formDocxBuffer(doc.title, html);
    name = formFileName(doc.title);
  } else {
    const d = data as Partial<DocData>;
    buf = await docxBuffer(doc.title, { cover: d.cover ?? null, sections: d.sections ?? [] });
    name = docxFileName(doc.title);
  }
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-disposition": `attachment; filename="barimt-${docId}.docx"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "no-store",
    },
  });
});
