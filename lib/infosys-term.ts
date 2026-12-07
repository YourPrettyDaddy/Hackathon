import "server-only";
import { db } from "./db";
import { defaultTerm, type Term } from "./infosys-map";

/** Default class period for an infosys semester: ends the day before the first final of any of these courses. */
export function deriveTerm(semesterName: string, codes: string[]): Term | null {
  const norm = [...new Set(codes.map((c) => c.replace(/\s/g, "").toUpperCase()).filter(Boolean))];
  const finals = norm.length
    ? (db
        .prepare(`SELECT date FROM exam_schedule WHERE REPLACE(UPPER(code), ' ', '') IN (${norm.map(() => "?").join(",")})`)
        .all(...norm) as { date: string }[]).map((r) => r.date)
    : [];
  return defaultTerm(semesterName, finals);
}

/**
 * Re-derive the term of a user's imported timetable (e.g. after a new exam schedule was imported).
 * A term the student set by hand (term_semester = last_semester) is left alone.
 */
export function refreshTerm(userId: number): Term | null {
  const link = db
    .prepare("SELECT semesters, last_semester, term_semester FROM infosys_links WHERE user_id = ?")
    .get(userId) as { semesters: string; last_semester: number | null; term_semester: number | null } | undefined;
  if (!link?.last_semester || link.term_semester === link.last_semester) return null;
  const name = (JSON.parse(link.semesters) as { id: number; semesterName: string }[]).find((s) => s.id === link.last_semester)?.semesterName ?? "";
  const codes = (db.prepare("SELECT code FROM classes WHERE user_id = ? AND source = 'infosys'").all(userId) as { code: string }[]).map((r) => r.code);
  const term = deriveTerm(name, codes);
  if (!term) return null;
  db.transaction(() => {
    db.prepare("UPDATE classes SET valid_from = ?, valid_to = ? WHERE user_id = ? AND source = 'infosys'").run(term.from, term.to, userId);
    db.prepare("UPDATE infosys_links SET term_from = ?, term_to = ? WHERE user_id = ?").run(term.from, term.to, userId);
  })();
  return term;
}
