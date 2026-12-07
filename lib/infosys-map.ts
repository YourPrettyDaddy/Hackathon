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
    });
  }
  return out.sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));
}
