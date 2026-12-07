"use client";

import { useRouter } from "next/navigation";
import { MessageSquare } from "lucide-react";

/** Jumps to chat with a pre-filled question about this document. */
export default function AskAboutDoc({ title }: { title: string }) {
  const router = useRouter();
  return (
    <button
      className="btn btn-secondary"
      onClick={() => {
        try {
          sessionStorage.setItem("ufe:prefill", `«${title}» баримтын гол санааг товч тайлбарлаж өгөөч.`);
        } catch {}
        router.push("/chat");
      }}
    >
      <MessageSquare size={16} /> Энэ баримтын талаар асуух
    </button>
  );
}
