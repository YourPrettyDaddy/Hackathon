import { db } from "@/lib/db";
import { bad, route } from "@/lib/api";

// The server stores the public key and the private key *wrapped with a key derived
// from the user's password in the browser*. It never sees the private key itself.
export const GET = route(({ user }) => ({ id: user.id, pubkey: user.pubkey, enc_privkey: user.enc_privkey }));

export const PUT = route(({ user, body }) => {
  const { pubkey, enc_privkey } = body;
  if (typeof enc_privkey !== "string" || enc_privkey.length > 4000) bad("Түлхүүр буруу байна.");
  if (user.pubkey) {
    // Re-wrap after a password change: the key pair itself must not change.
    db.prepare("UPDATE users SET enc_privkey = ? WHERE id = ?").run(enc_privkey, user.id);
  } else {
    if (typeof pubkey !== "string" || pubkey.length > 1000) bad("Түлхүүр буруу байна.");
    db.prepare("UPDATE users SET pubkey = ?, enc_privkey = ? WHERE id = ?").run(pubkey, enc_privkey, user.id);
  }
});
