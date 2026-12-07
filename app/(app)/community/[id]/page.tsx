import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import DepartmentView from "@/components/community/DepartmentView";

export const metadata = { title: "Тэнхим" };

export default async function DepartmentPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <DepartmentView key={id} id={id} me={{ id: u.id, username: u.username, student_code: u.student_code, avatar: u.avatar, role: u.role }} />;
}
