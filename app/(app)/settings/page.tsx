import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import Settings from "@/components/Settings";

export const metadata = { title: "Тохиргоо" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const stats = db
    .prepare(
      `SELECT COUNT(DISTINCT c.id) AS conversations, COUNT(m.id) AS messages
       FROM conversations c LEFT JOIN messages m ON m.conversation_id = c.id
       WHERE c.user_id = ?`
    )
    .get(user.id) as { conversations: number; messages: number };
  return (
    <div className="page">
      <div className="page-inner" style={{ maxWidth: 760 }}>
        <header className="page-head">
          <h1>Тохиргоо</h1>
          <p>Профайл зураг, нэр, оюутны код, холбоо барих мэдээлэл, нууц үгээ удирдах.</p>
        </header>
        <Settings user={{ username: user.username, email: user.email, created_at: user.created_at, studentCode: user.student_code ?? "", phone: user.phone, avatar: user.avatar, frame: user.avatar_frame, role: user.role }} stats={stats} />
      </div>
    </div>
  );
}
