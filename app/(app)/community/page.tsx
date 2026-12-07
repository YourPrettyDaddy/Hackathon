import { requireUser } from "@/lib/auth";
import CommunityHome from "@/components/community/CommunityHome";

export const metadata = { title: "Хамт олон" };

export default async function CommunityPage() {
  const u = await requireUser();
  return <CommunityHome me={{ id: u.id, role: u.role }} />;
}
