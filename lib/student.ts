import "server-only";
import { db, type User } from "./db";
import type { Student } from "./forms";

/** Auto-fill data for documents: profile + infosys (name, program) + course year derived from the student code. */
export function studentOf(user: User): Student {
  const link = db.prepare("SELECT profession, student_name FROM infosys_links WHERE user_id = ?").get(user.id) as
    | { profession: string; student_name: string }
    | undefined;
  let course = "";
  const m = (user.student_code ?? "").match(/^[A-Z](\d{2})/i);
  if (m) {
    const now = new Date();
    const academicStart = now.getMonth() + 1 >= 8 ? now.getFullYear() : now.getFullYear() - 1;
    const n = academicStart - (2000 + Number(m[1])) + 1;
    if (n >= 1 && n <= 6) course = String(n);
  }
  return {
    name: link?.student_name || user.username,
    code: user.student_code ?? "",
    program: link?.profession ?? "",
    course,
    phone: user.phone ?? "",
    email: user.email,
  };
}
