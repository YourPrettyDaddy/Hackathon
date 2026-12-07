import { db, notify } from "@/lib/db";
import { bad, id, route } from "@/lib/api";
import { department, departmentFields, departmentRow } from "@/lib/community";

export const GET = route<{ id: string }>(({ user, params }) => department(id(params.id), user));

/**
 * Student: "ask" for posting rights in an approved-only department, "cancel" the request.
 * Teacher: "approve" / "decline" / "revoke" { userId }, "deletePost" { postId } (moderation).
 */
export const POST = route<{ id: string }>(({ user, params, body }) => {
  const d = departmentRow(id(params.id));
  const link = `/community/${d.id}`;

  if (body.action === "ask") {
    if (d.post_mode === "open" || user.role === "teacher") bad("Энд та шууд бичих боломжтой.");
    const info = db.prepare("INSERT OR IGNORE INTO department_posters (department_id, user_id) VALUES (?, ?)").run(d.id, user.id);
    if (!info.changes) bad("Хүсэлт аль хэдийн илгээсэн.");
    const teachers = db.prepare("SELECT id FROM users WHERE role = 'teacher'").all() as { id: number }[];
    for (const t of teachers) notify(t.id, `${user.username} (${user.student_code ?? "—"}) «${d.name}»-д пост бичих эрх хүслээ.`, link);
    return;
  }
  if (body.action === "cancel") {
    db.prepare("DELETE FROM department_posters WHERE department_id = ? AND user_id = ? AND status = 'pending'").run(d.id, user.id);
    return;
  }

  if (user.role !== "teacher") bad("Зөвхөн багш энэ үйлдлийг хийнэ.", 403);
  switch (body.action) {
    case "approve": {
      const info = db.prepare("UPDATE department_posters SET status = 'approved' WHERE department_id = ? AND user_id = ?").run(d.id, id(body.userId));
      if (!info.changes) bad("Хүсэлт олдсонгүй.", 404);
      notify(Number(body.userId), `Та «${d.name}»-д пост оруулах эрхтэй боллоо.`, link);
      return;
    }
    case "decline":
    case "revoke":
      db.prepare("DELETE FROM department_posters WHERE department_id = ? AND user_id = ?").run(d.id, id(body.userId));
      if (body.action === "decline") notify(Number(body.userId), `«${d.name}»-д пост бичих эрхийн хүсэлтийг тань багш татгалзлаа.`, link);
      return;
    case "deletePost": {
      const info = db.prepare("DELETE FROM posts WHERE id = ? AND department_id = ?").run(id(body.postId), d.id);
      if (!info.changes) bad("Пост олдсонгүй.", 404);
      return;
    }
  }
  bad("Буруу хүсэлт.");
});

/** The teacher who created the department may edit it. */
export const PATCH = route<{ id: string }>(({ user, params, body }) => {
  const d = departmentFields(body);
  const info = db
    .prepare("UPDATE departments SET name = ?, short = ?, description = ?, hue = ?, post_mode = ? WHERE id = ? AND created_by = ?")
    .run(d.name, d.short, d.description, d.hue, d.post_mode, id(params.id), user.id);
  if (!info.changes) bad("Зөвхөн тэнхимийг үүсгэсэн багш засна.", 403);
});

/** ...or delete it, with its posts. */
export const DELETE = route<{ id: string }>(({ user, params }) => {
  const info = db.prepare("DELETE FROM departments WHERE id = ? AND created_by = ?").run(id(params.id), user.id);
  if (!info.changes) bad("Зөвхөн тэнхимийг үүсгэсэн багш устгана.", 403);
});
