/**
 * End-to-end encryption for the messenger (browser only, WebCrypto).
 *
 * - Every user has an ECDH P-256 key pair. The private key is wrapped with a key derived from
 *   the user's password (PBKDF2) before it is uploaded, so the server cannot read it; the
 *   unwrapped copy lives only in this browser's localStorage.
 * - Every chat has a random AES-256-GCM key. Whoever creates the chat (or adds a member) wraps
 *   that key for each member with the pairwise ECDH secret. The server stores wrapped keys and
 *   ciphertext only.
 */
const STORE = "hub:priv";
const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
type Bytes = Uint8Array<ArrayBuffer>;
const unb64 = (s: string): Bytes => {
  const bin = atob(s);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const rand = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(new ArrayBuffer(n)));

export const e2eAvailable = () => typeof crypto !== "undefined" && !!crypto.subtle;

async function passwordKey(password: string, salt: Bytes) {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 150_000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function wrapPrivate(privJwk: string, password: string) {
  const salt = rand(16);
  const iv = rand(12);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await passwordKey(password, salt), enc.encode(privJwk));
  return JSON.stringify({ salt: b64(salt), iv: b64(iv), ct: b64(ct) });
}

type Me = { id: number; priv: string };
const stored = (): Me | null => {
  try {
    return JSON.parse(localStorage.getItem(STORE) || "null");
  } catch {
    return null;
  }
};

/** True when this browser holds the unlocked private key of user `id`. */
export const hasIdentity = (id: number) => stored()?.id === id;
export const forgetIdentity = () => {
  try {
    localStorage.removeItem(STORE);
  } catch {}
};

/**
 * Called right after login/registration (and from the "unlock" prompt) while we still have the
 * password: creates the key pair on first use, otherwise unwraps the stored one.
 */
export async function unlockIdentity(password: string): Promise<void> {
  if (!e2eAvailable()) throw new Error("Энэ хөтөч шифрлэлтийг дэмжихгүй байна (HTTPS эсвэл localhost шаардлагатай).");
  const res = await fetch("/api/keys");
  const { id, pubkey, enc_privkey } = await res.json();
  if (pubkey && enc_privkey) {
    const w = JSON.parse(enc_privkey);
    let plain: ArrayBuffer;
    try {
      plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(w.iv) }, await passwordKey(password, unb64(w.salt)), unb64(w.ct));
    } catch {
      throw new Error("Нууц үг буруу байна.");
    }
    localStorage.setItem(STORE, JSON.stringify({ id, priv: dec.decode(plain) }));
    return;
  }
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]);
  const priv = JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey));
  const pub = JSON.stringify(await crypto.subtle.exportKey("jwk", pair.publicKey));
  const put = await fetch("/api/keys", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ pubkey: pub, enc_privkey: await wrapPrivate(priv, password) }) });
  if (!put.ok) throw new Error("Түлхүүр хадгалж чадсангүй.");
  localStorage.setItem(STORE, JSON.stringify({ id, priv }));
}

/** After a password change: re-wrap the same private key with the new password. */
export async function rewrapIdentity(newPassword: string) {
  const me = stored();
  if (!me) return;
  await fetch("/api/keys", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ enc_privkey: await wrapPrivate(me.priv, newPassword) }) });
}

const pairCache = new Map<string, Promise<CryptoKey>>();
/** AES key shared between me and the owner of `peerPub` (ECDH). */
function pairKey(peerPub: string) {
  let k = pairCache.get(peerPub);
  if (!k) {
    k = (async () => {
      const me = stored();
      if (!me) throw new Error("locked");
      const priv = await crypto.subtle.importKey("jwk", JSON.parse(me.priv), { name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"]);
      const pub = await crypto.subtle.importKey("jwk", JSON.parse(peerPub), { name: "ECDH", namedCurve: "P-256" }, false, []);
      return crypto.subtle.deriveKey({ name: "ECDH", public: pub }, priv, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    })();
    pairCache.set(peerPub, k);
  }
  return k;
}

export const newChatKey = () => b64(rand(32));

/** Wrap a raw chat key for one member. `by` is my user id so the member knows whose public key to use. */
export async function wrapChatKey(rawKey: string, memberPub: string, by: number) {
  const iv = rand(12);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await pairKey(memberPub), unb64(rawKey));
  return JSON.stringify({ by, iv: b64(iv), ct: b64(ct) });
}

const chatCache = new Map<string, Promise<{ key: CryptoKey; raw: string }>>();
/** Unwrap my copy of a chat key. `pubOf(by)` returns the public key of the member who wrapped it. */
export function openChatKey(encKey: string, pubOf: (userId: number) => string | undefined) {
  let k = chatCache.get(encKey);
  if (!k) {
    k = (async () => {
      const w = JSON.parse(encKey);
      // `pub` is set when the wrapper later reset their password (their key pair changed): use the key they wrapped with.
      const pub = w.pub ?? pubOf(w.by);
      if (!pub) throw new Error("missing key");
      const raw = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(w.iv) }, await pairKey(pub), unb64(w.ct)));
      return { key: await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]), raw: b64(raw) };
    })();
    chatCache.set(encKey, k);
    k.catch(() => chatCache.delete(encKey));
  }
  return k;
}

export async function encryptText(key: CryptoKey, text: string) {
  const iv = rand(12);
  return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(text))) };
}
export async function decryptText(key: CryptoKey, iv: string, ct: string) {
  return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, key, unb64(ct)));
}
