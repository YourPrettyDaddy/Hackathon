import { requireUser } from "@/lib/auth";
import Messenger from "@/components/Messenger";

export const metadata = { title: "Чат" };

export default async function MessagesPage() {
  const u = await requireUser();
  return <Messenger me={{ id: u.id, username: u.username, student_code: u.student_code, avatar: u.avatar, role: u.role }} />;
}
