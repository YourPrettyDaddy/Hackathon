import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import Teacher from "@/components/Teacher";

export const metadata = { title: "Багшийн хэсэг" };

export default async function TeacherPage() {
  const u = await requireUser();
  if (u.role !== "teacher") redirect("/feed");
  return <Teacher />;
}
