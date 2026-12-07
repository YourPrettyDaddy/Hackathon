import { db } from "@/lib/db";
import { bad, id, route } from "@/lib/api";
import { getTemplate, renderForm } from "@/lib/forms";
import { buildFormDocument } from "@/lib/form-docx";
import { buildEshaDocument, docxFileName } from "@/lib/esha-docx";
import type { DocData } from "@/lib/esha";

export const runtime = "nodejs";

/** GET ?id=12 → the student's document as a ready .docx (used by the AI assistant's download links). */
export const GET = route(async ({ user, req }) => {
  const docId = id(new URL(req.url).searchParams.get("id"));
  const doc = db.prepare("SELECT template, title, data FROM docs WHERE id = ? AND user_id = ?").get(docId, user.id) as
    | { template: string; title: string; data: string }
    | undefined;
  if (!doc) bad("Баримт олдсонгүй.", 404);
  const t = getTemplate(doc.template);
  const data = JSON.parse(doc.data || "{}");
  const { Packer } = await import("docx");
  const document =
    t?.kind === "form"
      ? await buildFormDocument(doc.title, (data.customHtml as string | null) ?? renderForm(t, data.values ?? {}))
      : await buildEshaDocument(doc.title, data as DocData);
  const buf = await Packer.toBuffer(document);
  const name = docxFileName(doc.title);
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-disposition": `attachment; filename="document.docx"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "no-store",
    },
  });
});
