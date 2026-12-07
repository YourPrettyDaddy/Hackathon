"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, MessageCircle, Settings, UserPlus } from "lucide-react";
import { api } from "@/lib/client";

export type Relation = "me" | "friends" | "incoming" | "outgoing" | "none";

/** Buttons under a profile: chat with a friend, send / accept a friend request, or edit your own profile. */
export default function ProfileActions({ id, code, relation }: { id: number; code: string | null; relation: Relation }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function request() {
    if (!code) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/friends", "POST", { code }); // also accepts their pending request
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="profile-actions">
      {relation === "me" && <Link href="/settings" className="btn btn-ghost"><Settings size={16} /> Профайл засах</Link>}
      {relation === "friends" && <Link href={`/messages?with=${id}`} className="btn btn-primary"><MessageCircle size={16} /> Чат бичих</Link>}
      {relation === "incoming" && (
        <button className="btn btn-primary" onClick={request} disabled={busy}><Check size={16} /> Найзын хүсэлт зөвшөөрөх</button>
      )}
      {relation === "outgoing" && <button className="btn btn-ghost" disabled>Хүсэлт илгээсэн</button>}
      {relation === "none" && code && (
        <button className="btn btn-primary" onClick={request} disabled={busy}><UserPlus size={16} /> Найз болох</button>
      )}
      {error && <p className="error-text" role="alert">{error}</p>}
    </div>
  );
}
