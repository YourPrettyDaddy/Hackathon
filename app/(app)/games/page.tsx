import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import Games from "@/components/Games";

export const metadata = { title: "Тоглоом" };

export default async function GamesPage() {
  const u = await requireUser();
  return (
    <Suspense>
      <Games me={{ id: u.id, role: u.role }} />
    </Suspense>
  );
}
