import { db } from "./db";

/** Mongolia (UTC+8) calendar day of an SQLite UTC timestamp. */
const DAY = "date(created_at, '+8 hours')";

/**
 * Chat streak of a direct chat: consecutive days (Mongolian time) on which BOTH people sent at least one
 * message, ending today or yesterday. `atRisk` = the streak is alive but today isn't complete yet.
 */
export function chatStreak(chatId: number, memberIds: number[]): { days: number; atRisk: boolean } {
  if (memberIds.length !== 2) return { days: 0, atRisk: false };
  const rows = db
    .prepare(
      `SELECT ${DAY} AS day, COUNT(DISTINCT sender_id) AS senders FROM chat_messages
       WHERE chat_id = ? AND created_at > datetime('now', '-400 days') GROUP BY day ORDER BY day DESC`
    )
    .all(chatId) as { day: string; senders: number }[];
  const both = new Set(rows.filter((r) => r.senders >= 2).map((r) => r.day));
  const today = ymd(0);
  let cursor = both.has(today) ? 0 : 1; // yesterday's streak is still alive until today ends
  let days = 0;
  while (both.has(ymd(-cursor))) {
    days++;
    cursor++;
  }
  return { days, atRisk: days > 0 && !both.has(today) };
}

function ymd(offsetDays: number) {
  const d = new Date(Date.now() + 8 * 3600_000 + offsetDays * 86400_000);
  return d.toISOString().slice(0, 10);
}
