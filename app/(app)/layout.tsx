import { requireUser } from "@/lib/auth";
import Shell from "@/components/Shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  return (
    <Shell user={{ username: u.username, email: u.email, avatar: u.avatar, frame: u.avatar_frame, role: u.role, student_code: u.student_code }}>
      {children}
    </Shell>
  );
}
