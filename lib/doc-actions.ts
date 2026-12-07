// Turn an AI-agent `create_document` action into a saved draft (same shape the Documents editors use).
// Pure (no server imports) so it can be unit-tested; the caller inserts the row.
import { newDoc, type DocData, type Section, type TemplateId } from "./esha";
import { getTemplate, prefill, TEMPLATES, type Student } from "./forms";

export type DraftDoc = { template: string; title: string; data: unknown; kind: "form" | "esha" };

const str = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : "");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toHtml = (text: string) =>
  text.split(/\n{2,}|\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join("") || "<p></p>";

/** Returns an error message, or the draft to insert. */
export function draftFromAction(a: Record<string, unknown>, student: Student, today: string): string | DraftDoc {
  const t = getTemplate(str(a.template, 40));
  if (!t) return `Ийм загвар алга. Боломжтой: ${TEMPLATES.map((x) => x.key).join(", ")}.`;
  const title = str(a.title, 200) || t.title;

  if (t.kind === "form") {
    const values = prefill(t, student, today);
    const given = (a.values && typeof a.values === "object" ? a.values : {}) as Record<string, unknown>;
    for (const f of t.fields) {
      const raw = str(given[f.key], f.type === "textarea" ? 4000 : 300);
      if (!raw) continue;
      if (f.type === "select") {
        // Accept an exact option, or an option the model wrote with different case/extra words.
        const hit = f.options?.find((o) => o === raw) ?? f.options?.find((o) => raw.toLocaleLowerCase("mn").includes(o.toLocaleLowerCase("mn")));
        if (hit) values[f.key] = hit;
      } else if (f.type === "date") {
        if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) values[f.key] = raw;
      } else {
        values[f.key] = raw;
      }
    }
    return { template: t.key, title, kind: "form", data: { values } };
  }

  // ЭША report: standard cover + sections. The agent may set cover fields and section headings with short guidance.
  const doc: DocData = newDoc(t.key as TemplateId, { username: student.name, studentCode: student.code });
  const cover = (a.cover && typeof a.cover === "object" ? a.cover : {}) as Record<string, unknown>;
  if (doc.cover) {
    for (const k of ["department", "topic", "course", "group", "checkedBy", "workType"] as const) {
      const v = str(cover[k], 200);
      if (v) doc.cover[k] = v;
    }
  }
  if (Array.isArray(a.sections) && a.sections.length) {
    const refs = doc.sections.filter((s) => s.kind === "refs");
    const custom: Section[] = (a.sections as Record<string, unknown>[])
      .slice(0, 20)
      .map((s, i) => ({ id: `ai${i}${Math.random().toString(36).slice(2, 6)}`, title: str(s?.title, 160) || `Бүлэг ${i + 1}`, kind: "text" as const, html: toHtml(str(s?.text, 6000)) }))
      .filter((s) => s.title.toUpperCase() !== "НОМ ЗҮЙ");
    doc.sections = [...custom, ...refs];
  }
  return { template: t.key, title: title === t.title && doc.cover?.topic && cover.topic ? `${t.title} — ${doc.cover.topic}` : title, kind: "esha", data: doc };
}

/** Catalog description for the system prompt, generated from the template registry so it never drifts. */
export function templatesForPrompt(): string {
  return TEMPLATES.map((t) => {
    if (t.kind === "esha") return `- ${t.key} (ЭША): ${t.title} — cover: {topic, course, group, department, checkedBy}; sections: [{title, text}]`;
    const fields = t.fields
      .filter((f) => !f.source && f.type !== "date")
      .map((f) => `${f.key}${f.options ? `=${f.options.map((o) => `"${o}"`).join("|")}` : ""}`)
      .join(", ");
    return `- ${t.key} (өргөдөл): ${t.title} — values: {${fields}}`;
  }).join("\n");
}
