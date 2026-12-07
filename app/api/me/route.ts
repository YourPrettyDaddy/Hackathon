import { route } from "@/lib/api";

/** The signed-in user's own profile (the mobile app has no server-rendered layout to read it from). */
export const GET = route(({ user }) => ({
  user: { id: user.id, username: user.username, email: user.email, student_code: user.student_code, avatar: user.avatar, role: user.role, phone: user.phone },
}));
