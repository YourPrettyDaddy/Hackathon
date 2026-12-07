import { requireUser } from "@/lib/auth";
import DocEditor from "@/components/DocEditor";

export const metadata = { title: "Баримт бичиг" };

export default async function DocumentsPage() {
  const u = await requireUser();
  return <DocEditor author={{ username: u.username, studentCode: u.student_code ?? "" }} />;
}
