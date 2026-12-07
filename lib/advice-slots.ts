// Teacher availability for Зөвлөгөө: turn "this day, from–to, N-minute slots, repeat weekly" into bookable slots.
// Pure (no server imports) so it can be unit-tested.

export type SlotInput = { date: string; from: string; to: string; length: number; weeks: number };
export type Slot = { date: string; start: string; end: string };

export const SLOT_LENGTHS = [20, 30, 45, 60] as const;
export const MAX_WEEKS = 8;
export const MAX_SLOTS = 120;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);

/** Returns an error message, or the slots (one range split into `length`-minute pieces, repeated weekly). */
export function makeSlots(input: SlotInput, today: string): string | Slot[] {
  const { date, from, to } = input;
  const length = Number(input.length);
  const weeks = Math.trunc(Number(input.weeks) || 1);
  if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date))) return "Огноогоо сонгоно уу.";
  if (date < today) return "Өнөөдрөөс хойших өдөр сонгоно уу.";
  if (!TIME_RE.test(from) || !TIME_RE.test(to)) return "Эхлэх, дуусах цагаа сонгоно уу.";
  if (toMin(to) <= toMin(from)) return "Дуусах цаг эхлэх цагаас хойш байх ёстой.";
  if (!(SLOT_LENGTHS as readonly number[]).includes(length)) return "Нэг уулзалтын хугацааг сонгоно уу.";
  if (weeks < 1 || weeks > MAX_WEEKS) return `Давталт 1–${MAX_WEEKS} долоо хоног байна.`;
  if (toMin(to) - toMin(from) < length) return "Сонгосон хугацаанд нэг ч уулзалт багтахгүй байна.";

  const out: Slot[] = [];
  for (let w = 0; w < weeks; w++) {
    const day = addDays(date, w * 7);
    for (let m = toMin(from); m + length <= toMin(to); m += length) out.push({ date: day, start: toTime(m), end: toTime(m + length) });
  }
  if (out.length > MAX_SLOTS) return `Нэг удаад ${MAX_SLOTS}-аас олон цаг үүсгэх боломжгүй. Хугацаагаа багасгана уу.`;
  return out;
}

const WEEKDAYS = ["Ням", "Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан", "Бямба"];
/** "2026-12-08" → "12/08 Мягмар" */
export const dayLabel = (d: string) => `${d.slice(5, 7)}/${d.slice(8, 10)} ${WEEKDAYS[new Date(d + "T00:00:00Z").getUTCDay()]}`;
