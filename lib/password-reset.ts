import { db } from "@/lib/db";

/**
 * Apply a verified password reset: new hash, every device logged out, and the chat keys made recoverable.
 * The old private key was locked with the old password, so it is gone: drop the key pair (a new one is made at
 * the next login), mark this user's chat-key copies pending so a friend's app re-delivers them (old messages
 * come back), and pin the old public key inside copies this user wrapped for others so their chats keep opening.
 */
export function resetAccount(userId: number, hash: string) {
  const oldPub = (db.prepare("SELECT pubkey FROM users WHERE id = ?").get(userId) as { pubkey: string | null } | undefined)?.pubkey;
  db.transaction(() => {
    // Logs out every device (session_version) and drops the unrecoverable key pair.
    db.prepare("UPDATE users SET password_hash = ?, session_version = session_version + 1, pubkey = NULL, enc_privkey = NULL WHERE id = ?")
      .run(hash, userId);
    db.prepare("UPDATE chat_members SET enc_key = '' WHERE user_id = ?").run(userId);
    if (oldPub) {
      const copies = db
        .prepare("SELECT chat_id, user_id, enc_key FROM chat_members WHERE user_id != ? AND enc_key != '' AND chat_id IN (SELECT chat_id FROM chat_members WHERE user_id = ?)")
        .all(userId, userId) as { chat_id: number; user_id: number; enc_key: string }[];
      const upd = db.prepare("UPDATE chat_members SET enc_key = ? WHERE chat_id = ? AND user_id = ?");
      for (const c of copies) {
        try {
          const w = JSON.parse(c.enc_key);
          if (w.by === userId && !w.pub) upd.run(JSON.stringify({ ...w, pub: oldPub }), c.chat_id, c.user_id);
        } catch {}
      }
    }
  })();
}
