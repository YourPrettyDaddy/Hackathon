import { requireUser } from "@/lib/auth";
import DocumentCenter from "@/components/DocumentCenter";

export const metadata = { title: "Баримт бичиг" };

export default async function DocumentsPage() {
  const u = await requireUser();
  return <DocumentCenter author={{ username: u.username, studentCode: u.student_code ?? "" }} />;
}
