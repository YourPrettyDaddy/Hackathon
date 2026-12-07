import { requireUser } from "@/lib/auth";
import Feed from "@/components/Feed";

export const metadata = { title: "Мэдээ" };

export default async function FeedPage() {
  const u = await requireUser();
  return <Feed me={{ id: u.id, username: u.username, student_code: u.student_code, avatar: u.avatar, role: u.role }} />;
}
