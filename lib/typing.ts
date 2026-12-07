// "Who is typing" per chat. Ephemeral, so it lives in memory (one server process), not in SQLite.

const TTL_MS = 6_000;
const g = globalThis as unknown as { __hubTyping?: Map<number, Map<number, number>> };
const store = (g.__hubTyping ??= new Map());

export function setTyping(chatId: number, userId: number, on: boolean) {
  let chat = store.get(chatId);
  if (!on) return void chat?.delete(userId);
  if (!chat) store.set(chatId, (chat = new Map()));
  chat.set(userId, Date.now());
}

/** Members other than `me` who typed in the last few seconds. */
export function typingIn(chatId: number, me: number): number[] {
  const chat = store.get(chatId);
  if (!chat) return [];
  const now = Date.now();
  const out: number[] = [];
  for (const [uid, t] of chat) {
    if (now - t > TTL_MS) chat.delete(uid);
    else if (uid !== me) out.push(uid);
  }
  if (!chat.size) store.delete(chatId);
  return out;
}
