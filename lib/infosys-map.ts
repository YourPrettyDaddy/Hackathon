// Pure mapping from the infosys (backinfo.ufe.edu.mn) schedule response to UFE Hub weekly classes.
// Kept free of server imports so it can be unit-tested with plain node.

/** One timetable slot from `GET /lesson-schedule/my-schedule/{semesterId}/0` → `data[]`. */
export type InfosysSlot = {
  dayId: number; // 1 = Monday … 7 = Sunday
  mglName?: string;
  startTime: string; // "07:40"
  finishTime: string; // "10:30"
  lessonCode: string;
  lessonGroupCode?: string | null; // "MAT115-Лекц", "1-637", "614"
  lessonId?: number;
  fullNameL?: string | null; // teacher
  buildingNameAbb?: string | null;
  roomNumber?: string | null; // "C506" (already includes the building)
};

/** `myCurrentLessons[]` — the student's enrolled lessons for that semester. */
export type InfosysLesson = {
  lessonCode: string;
  lessonName: string;
  lessonGroupCode?: string | null;
  credit?: number;
  isOnline?: boolean;
};

export type InfosysSchedule = {
  data: InfosysSlot[];
  myCurrentLessons: InfosysLesson[];
  name?: string;
  studentCode?: string;
  profession?: string;
};

export type HubClass = {
  title: string; code: string; kind: "lecture" | "seminar" | "lab";
  weekday: number; start: string; end: string; room: string; teacher: string;
  /** The student's registered group (myCurrentLessons.lessonGroupCode) — finals are scheduled per group. */
  group: string;
};

/** "БИЗНЕСИЙН ҮНДЭС" → "Бизнесийн үндэс" */
export function sentenceCase(s: string) {
  const t = s.trim().toLocaleLowerCase("mn");
  return t ? t[0].toLocaleUpperCase("mn") + t.slice(1) : t;
}

export function slotKind(groupCode: string | null | undefined): HubClass["kind"] {
  const g = (groupCode ?? "").toLocaleLowerCase("mn");
  if (g.includes("лекц") || g.includes("lecture")) return "lecture";
  if (g.includes("лаб") || g.includes("lab")) return "lab";
  return "seminar";
}

export function slotsToClasses(s: InfosysSchedule): HubClass[] {
  const names = new Map<string, InfosysLesson>();
  for (const l of s.myCurrentLessons ?? []) names.set(l.lessonCode, l);
  const seen = new Set<string>();
  const out: HubClass[] = [];
  for (const d of s.data ?? []) {
    if (!d.lessonCode || !(d.dayId >= 1 && d.dayId <= 7) || !d.startTime || !d.finishTime) continue;
    const key = `${d.dayId}|${d.startTime}|${d.lessonCode}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const lesson = names.get(d.lessonCode);
    out.push({
      title: lesson ? sentenceCase(lesson.lessonName) : d.lessonCode,
      code: d.lessonCode,
      kind: slotKind(d.lessonGroupCode),
      weekday: d.dayId,
      start: d.startTime.slice(0, 5),
      end: d.finishTime.slice(0, 5),
      room: d.roomNumber?.trim() || (lesson?.isOnline ? "Цахим" : ""),
      teacher: d.fullNameL?.trim() ?? "",
      group: lesson?.lessonGroupCode?.trim() ?? "",
    });
  }
  return out.sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));
}

// ---------------------------------------------------------------- term (semester) date range
// БСЗБЖ 2.5: autumn/spring = 16 weeks, winter/summer = 5 weeks. Exact 2026-27 start dates are not
// published in our sources, so these starts are defaults the student can edit in the calendar.
const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const utc = (d: string) => Date.parse(d + "T00:00:00Z");

export type Term = { from: string; to: string };

/**
 * Default class period for an infosys semester name like "2026-2027, намрын улирал".
 * When the student's final exams are known, classes stop the day before the first one.
 */
export function defaultTerm(semesterName: string, finalExamDates: string[] = []): Term | null {
  const m = semesterName.match(/(\d{4})\s*-\s*(\d{4})/);
  if (!m) return null;
  const [y1, y2] = [m[1], m[2]];
  const n = semesterName.toLocaleLowerCase("mn");
  let from: string, weeks: number;
  if (n.includes("намар") || n.includes("намрын")) [from, weeks] = [`${y1}-09-01`, 16];
  else if (n.includes("хавар") || n.includes("хаврын")) [from, weeks] = [`${y2}-01-26`, 16];
  else if (n.includes("өвөл") || n.includes("өвлийн")) [from, weeks] = [`${y2}-01-02`, 5];
  else if (n.includes("зун") || n.includes("зуны")) [from, weeks] = [`${y2}-06-15`, 5];
  else return null;
  let to = iso(utc(from) + weeks * 7 * DAY - DAY);
  // Finals must fall after at least 4 teaching weeks and within ~6 weeks of the nominal end to count.
  const finals = finalExamDates
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .filter((d) => utc(d) >= utc(from) + 28 * DAY && utc(d) <= utc(to) + 42 * DAY)
    .sort();
  if (finals.length) to = iso(utc(finals[0]) - DAY);
  return { from, to };
}

/** True when a weekly class is held on `date` (YYYY-MM-DD); open-ended ranges always match. */
export const classOnDate = (c: { valid_from?: string | null; valid_to?: string | null }, date: string) =>
  (!c.valid_from || date >= c.valid_from) && (!c.valid_to || date <= c.valid_to);
