import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import Friends from "@/components/Friends";

export const metadata = { title: "Найзууд" };

export default async function FriendsPage() {
  const u = await requireUser();
  return (
    <Suspense>
      <Friends me={{ id: u.id, username: u.username, student_code: u.student_code, avatar: u.avatar, role: u.role, email: u.email, phone: u.phone }} />
    </Suspense>
  );
}
