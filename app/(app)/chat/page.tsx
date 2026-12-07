import { requireUser } from "@/lib/auth";
import { conversationMessages, latestConversation } from "@/lib/db";
import Chat from "@/components/Chat";

export const metadata = { title: "Чат" };
export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const user = await requireUser();
  const conv = latestConversation(user.id);
  const messages = conv ? conversationMessages(conv.id) : [];
  return (
    <Chat
      key={conv?.id ?? "none"}
      username={user.username}
      initial={messages.map((m) => ({ id: String(m.id), role: m.role, content: m.content }))}
    />
  );
}
