import { requireUser } from "@/lib/auth";
import Skills from "@/components/Skills";

export const metadata = { title: "Ур чадвар" };

export default async function SkillsPage() {
  const u = await requireUser();
  return <Skills me={{ id: u.id, username: u.username, student_code: u.student_code, avatar: u.avatar, role: u.role }} />;
}
