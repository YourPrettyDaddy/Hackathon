import { db } from "@/lib/db";
import { bad, route } from "@/lib/api";
import { departmentFields, overview } from "@/lib/community";

/** All departments. */
export const GET = route(() => ({ departments: overview() }));

/** Teacher: create a department { name, short, description, hue, post_mode }. */
export const POST = route(({ user, body }) => {
  if (user.role !== "teacher") bad("Тэнхимийг зөвхөн багш үүсгэнэ.", 403);
  const d = departmentFields(body);
  const info = db
    .prepare("INSERT INTO departments (name, short, description, hue, post_mode, created_by) VALUES (?, ?, ?, ?, ?, ?)")
    .run(d.name, d.short, d.description, d.hue, d.post_mode, user.id);
  return { id: Number(info.lastInsertRowid) };
});
