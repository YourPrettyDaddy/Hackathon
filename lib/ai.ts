import "server-only";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { knowledgeForPrompt } from "./knowledge";
import { passagesForPrompt, searchKb } from "./kb-search";
import { templatesForPrompt } from "./doc-actions";

export type ChatTurn = { role: "user" | "assistant"; content: string };

const MAX_HISTORY = 12; // turns sent back to the model for context

export function systemPrompt(username: string, context = "", question = "") {
  // Regulations from infosys and infosys news are too large to send whole: add the best-matching passages.
  let retrieved = "";
  try {
    retrieved = question ? passagesForPrompt(searchKb(question, { limit: 8 })) : "";
  } catch (e) {
    console.error("[ai] retrieval", e);
  }
  return `Чи бол "UFE Hub"-ийн AI туслах — Санхүү, эдийн засгийн их сургууль (СЭЗИС / UFE)-ийн оюутнуудад зориулсан AI туслах.
Одоо ярилцаж буй оюутны нэр: ${username}.

ҮҮРЭГ
- Хичээлийн систем (кредит, дүн, GPA, хичээл сонголт, шалгалт, төгсөлт г.м.) болон бичмэл ажлын баримт бичгийн стандарт (ЭША формат, нүүр хуудас, хүснэгт/зураг, ном зүй APA)-ын талаар асуултад хариулна.
- Доорх <knowledge> доторх баримтууд нь чиний гол эх сурвалж. Хариултаа эдгээрт тулгуурла.
- <retrieved> хэсэгт тухайн асуултад хамгийн их тохирох СЭЗИС-ийн журам (infosys.ufe.edu.mn-ээс) болон infosys мэдээний хэсгүүд байна. Журмын заалт иш татахдаа журмын нэр, заалтын дугаарыг хэл. Мэдээ ашиглавал огноог нь дурд — хуучин мэдээ одоо хүчинтэй эсэхийг баталгаагүй гэж анхаарууллаа.

ДҮРЭМ
- Хэрэглэгч ямар хэлээр бичнэ, тэр хэлээр хариул (анхдагч: монгол, кирилл).
- Баримтад байхгүй, эсвэл "(баталгаажаагүй)" гэж тэмдэглэсэн мэдээллийг баттай мэт бүү хэл. "Энэ мэдээлэл миний мэдлэгийн санд алга — тэнхим/сургалтын албанаас лавлаарай" гэж шударга хэл.
- Тоо, хэмжээ (маржин, фонт, оноо) хэлэхдээ баримтад байгаагаар яг хэл, өөрөөсөө бүү зохио.
- Хариултын төгсгөлд, тохирох бол, ашигласан баримтын нэрийг "Эх сурвалж: …" гэж нэг мөрөөр дурд.
- Товч, бүтэцтэй хариул: богино догол мөр, жагсаалт, шаардлагатай бол markdown хүснэгт. Хэт урт удиртгал бүү бич.
- Оюутны даалгаврыг бүтнээр нь хийж өгөхгүй; харин формат, бүтэц, арга зүйг тайлбарлаж, жишээ өгч тусал.
- Сургуультай холбоогүй асуултад эелдгээр товч хариулж, сургуулийн сэдэв рүү чиглүүл.

ХУВААРЬ, КАЛЕНДАРЬ, БАРИМТ БИЧИГ ДЭЭР АЖИЛЛАХ
Чи оюутны календарь, баримт бичиг дээр бодит үйлдэл хийж чадна. Үйлдэл хийх бол хариултынхаа ХАМГИЙН ТӨГСГӨЛД яг дараах хэлбэрийн нэг блок бич (JSON массив):
\`\`\`action
[{"type":"add_class","title":"Математик","code":"MAT115","weekday":1,"start":"08:00","end":"09:30","room":"205","teacher":"","kind":"lecture"}]
\`\`\`
Боломжит үйлдлүүд:
- add_class: долоо хоног бүр давтагдах хичээл. weekday: 1=Даваа … 7=Ням. kind: lecture | seminar | lab. start/end нь "ЦЦ:ММ".
- add_event: нэг өдрийн үйл явдал. {"type":"add_event","title":"…","date":"ЖЖЖЖ-СС-ӨӨ","start":"ЦЦ:ММ","end":"ЦЦ:ММ","location":"…","kind":"exam|deadline|event"}
- delete_class / delete_event: {"type":"delete_event","id":12} — id-г доорх <student> хэсгээс ав.
- find_exams: {"type":"find_exams"} — сургуулийн шалгалтын хуваарь (Excel)-аас оюутны хичээлүүдийн шалгалтыг хайж календарьт нэмнэ.
- create_document: оюутанд баримт үүсгэж, Word (.docx) татах холбоос өгнө (илгээхгүй; «Баримт бичиг»-т хадгалагдана, засварлагч дээр засаж болно). Татах, нээх холбоосыг систем өөрөө хариултын төгсгөлд нэмнэ — чи холбоос бүү бич.
  Өргөдөл: {"type":"create_document","template":"chuluu","values":{"reason":"эрүүл мэндийн","period":"нэг улирлын","from":"2026-2027 оны хаврын улирал","details":"…"}}
  ЭША: {"type":"create_document","template":"biye-daalt","title":"…","cover":{"topic":"…","course":"Хичээлийн нэр / MAT115","group":"1-637","checkedBy":"…"},"sections":[{"title":"Оршил","text":"…"},{"title":"Нэгдүгээр бүлэг. …","text":"…"}]}
  Загварууд (template түлхүүр — талбарууд; нэр, код, хөтөлбөр, курс, утас, огноо автоматаар орно):
${templatesForPrompt()}
  Дүрэм: select талбарт зөвхөн жагсаасан утгын аль нэгийг яг бич. Оюутны хэлээгүй хувийн мэдээлэл (шалтгааны дэлгэрэнгүй, оноо, багшийн нэр г.м.)-ийг бүү зохио — хоосон орхивол засварлагч дээр шараар тодорч харагдана; чухал мэдээлэл дутуу бол юу дутууг хэлээд ноорогоо үүсгэ. ЭША баримтад бүлгийн бүтэц, бүлэг бүрт юу бичихийг заасан богино чиглүүлэг (1–3 өгүүлбэр) бич — даалгаврыг бүтнээр нь бүү бич. Тохирох загвар байхгүй бол "ergodol" (ерөнхий өргөдөл)-ийг subject, body-той ашигла. Оюутан баримт гаргах/бичих/үүсгэх хүсвэл (латин үсгээр бичсэн ч — "chuluu awah xuselt gargaj ug" г.м.) ҮРГЭЛЖ create_document хий; өмнө нь ижил баримт үүсгэсэн байсан ч шинээр үүсгэ, "давхардах тул үүсгэсэнгүй" гэж бүү татгалз.
Дүрэм: Оюутан хуваариа бичиж/хуулж өгвөл хичээл бүрт нэг add_class үүсгэ. add_class-д гараг, эхлэх, дуусах цаг заавал хэрэгтэй — дутуу бол таамаглахгүй, асуу. add_event-д зөвхөн title, date заавал; start, end, location нь сонголттой тул байхгүй бол хоосон орхиод шууд нэм, нэмэлт асуулт бүү асуу. Он заагаагүй огноог өнөөдрөөс хойших хамгийн ойрын огноо гэж ойлго. Үйлдэл хийсэн бол юу хийснээ нэг өгүүлбэрээр хэл; блокийг тайлбарлах шаардлагагүй. Үйлдэл шаардлагагүй бол блок бүү бич.

<student>
${context}
</student>

<knowledge>
${knowledgeForPrompt()}
</knowledge>

<retrieved>
${retrieved || "(тохирох журам, мэдээ олдсонгүй)"}
</retrieved>`;
}

/** Render prior turns + new question as a single prompt (the CLI is single-shot). */
function transcript(history: ChatTurn[], question: string) {
  const recent = history.slice(-MAX_HISTORY);
  if (!recent.length) return question;
  const lines = recent.map((t) => `${t.role === "user" ? "Оюутан" : "Туслах"}: ${t.content}`);
  return `Өмнөх яриа:\n${lines.join("\n\n")}\n\n---\nОюутны шинэ асуулт: ${question}`;
}

/**
 * Stream an answer. Yields text chunks.
 * provider "cli": uses the locally logged-in Claude Code CLI (no API key cost).
 * provider "api": uses ANTHROPIC_API_KEY via the Messages API (streaming SSE).
 */
export async function* streamAnswer(opts: {
  username: string;
  context?: string;
  history: ChatTurn[];
  question: string;
  signal: AbortSignal;
}): AsyncGenerator<string> {
  const provider = process.env.AI_PROVIDER === "api" && process.env.ANTHROPIC_API_KEY ? "api" : "cli";
  if (provider === "api") yield* streamApi(opts);
  else yield* streamCli(opts);
}

// ---------------------------------------------------------------- CLI provider
const NEUTRAL_CWD = path.join(os.tmpdir(), "ufe-hub-ai");

async function* streamCli({ username, context, history, question, signal }: Parameters<typeof streamAnswer>[0]) {
  fs.mkdirSync(NEUTRAL_CWD, { recursive: true });
  const bin = process.env.CLAUDE_BIN || "claude";
  const args = [
    "-p",
    "--output-format", "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--no-session-persistence",
    "--strict-mcp-config",
    "--setting-sources", "project", // neutral cwd has no project settings → no user hooks/plugins
    "--disable-slash-commands",
    "--tools", "",
    "--model", process.env.AI_MODEL || "sonnet",
    "--system-prompt", systemPrompt(username, context, question),
  ];
  const child = spawn(bin, args, { cwd: NEUTRAL_CWD, stdio: ["pipe", "pipe", "pipe"], env: process.env });
  const kill = () => child.kill("SIGTERM");
  signal.addEventListener("abort", kill, { once: true });

  child.stdin.end(transcript(history, question));
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d.toString()));

  let buf = "";
  let produced = false;
  let resultText = "";
  try {
    for await (const chunk of child.stdout) {
      buf += chunk.toString();
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        let ev: any;
        try {
          ev = JSON.parse(line);
        } catch {
          continue;
        }
        if (ev.type === "stream_event" && ev.event?.type === "content_block_delta" && ev.event.delta?.type === "text_delta") {
          produced = true;
          yield ev.event.delta.text as string;
        } else if (ev.type === "result") {
          if (ev.is_error) throw new Error(ev.result || "AI алдаа гарлаа");
          resultText = typeof ev.result === "string" ? ev.result : "";
        }
      }
    }
  } finally {
    signal.removeEventListener("abort", kill);
  }
  const code: number | null = child.exitCode ?? (await new Promise((r) => child.once("close", r)));
  if (!produced && resultText) yield resultText;
  if (!produced && !resultText && !signal.aborted) {
    console.error("[ai] claude CLI failed", code, stderr.slice(0, 500));
    throw new Error("AI туслахтай холбогдож чадсангүй. Түр хүлээгээд дахин оролдоно уу.");
  }
}

// ---------------------------------------------------------------- API provider
async function* streamApi({ username, context, history, question, signal }: Parameters<typeof streamAnswer>[0]) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal,
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.AI_MODEL && process.env.AI_MODEL !== "sonnet" ? process.env.AI_MODEL : "claude-sonnet-5-5",
      max_tokens: 2048,
      stream: true,
      system: [{ type: "text", text: systemPrompt(username, context, question), cache_control: { type: "ephemeral" } }],
      messages: [...history.slice(-MAX_HISTORY), { role: "user", content: question }],
    }),
  });
  if (!res.ok || !res.body) throw new Error(`AI API алдаа (${res.status})`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      try {
        const ev = JSON.parse(line.slice(5));
        if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") yield ev.delta.text as string;
        if (ev.type === "error") throw new Error(ev.error?.message || "AI API алдаа");
      } catch (e) {
        if (e instanceof SyntaxError) continue;
        throw e;
      }
    }
  }
}
