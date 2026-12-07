import { db, conversationMessages, latestConversation } from "@/lib/db";
import { getCurrentUser, jsonError } from "@/lib/auth";
import { streamAnswer } from "@/lib/ai";
import { runActions, stripActions, studentContext } from "@/lib/agent";
import { maybeSyncNews } from "@/lib/infosys-news";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const busy = new Set<number>(); // one in-flight answer per user

/** The current assistant thread (the web page reads it server-side; the mobile app needs it over HTTP). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return jsonError("Нэвтрэх шаардлагатай.", 401);
  const conv = latestConversation(user.id);
  const messages = conv ? conversationMessages(conv.id) : [];
  return Response.json({ messages: messages.map((m) => ({ id: m.id, role: m.role, content: m.content })) });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return jsonError("Нэвтрэх шаардлагатай.", 401);
  const { message } = (await req.json().catch(() => ({}))) as { message?: unknown };
  if (typeof message !== "string" || !message.trim()) return jsonError("Асуултаа бичнэ үү.");
  if (message.length > 4000) return jsonError("Асуулт 4000 тэмдэгтээс хэтрэхгүй.");
  if (busy.has(user.id)) return jsonError("Өмнөх хариулт дуусаагүй байна.", 429);

  let conv = latestConversation(user.id);
  if (!conv) {
    const info = db.prepare("INSERT INTO conversations (user_id) VALUES (?)").run(user.id);
    conv = { id: Number(info.lastInsertRowid) };
  }
  const convId = conv.id;
  const history = conversationMessages(convId).map((m) => ({ role: m.role, content: m.content }));
  const question = message.trim();

  db.prepare("INSERT INTO messages (conversation_id, role, content) VALUES (?, 'user', ?)").run(convId, question);
  if (!history.length) db.prepare("UPDATE conversations SET title = ? WHERE id = ?").run(question.slice(0, 60), convId);
  db.prepare("UPDATE conversations SET updated_at = datetime('now') WHERE id = ?").run(convId);

  busy.add(user.id);
  void maybeSyncNews()?.catch(() => {}); // keep infosys news fresh for retrieval (throttled)
  const ac = new AbortController();
  req.signal.addEventListener("abort", () => ac.abort(), { once: true });
  const enc = new TextEncoder();
  let answer = "";

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of streamAnswer({ username: user.username, context: studentContext(user), history, question, signal: ac.signal })) {
          answer += chunk;
          controller.enqueue(enc.encode(chunk));
        }
      } catch (e) {
        if (!ac.signal.aborted) {
          const msg = e instanceof Error ? e.message : "Алдаа гарлаа.";
          controller.enqueue(enc.encode(`\n\n[[error]]${msg}`));
        }
      } finally {
        busy.delete(user.id);
        if (answer.trim()) {
          // Run the calendar actions the assistant asked for, then store the answer without the raw blocks.
          let final = stripActions(answer);
          try {
            const done = runActions(user, answer);
            if (done.length) {
              final += "\n\n" + done.map((d) => `> ${d}`).join("\n>\n");
              controller.enqueue(enc.encode(`\n\n[[final]]${final}`));
            }
          } catch (e) {
            console.error("[agent]", e);
          }
          db.prepare("INSERT INTO messages (conversation_id, role, content) VALUES (?, 'assistant', ?)").run(convId, final);
          db.prepare("UPDATE conversations SET updated_at = datetime('now') WHERE id = ?").run(convId);
        }
        try {
          controller.close();
        } catch {}
      }
    },
    cancel() {
      ac.abort();
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}
