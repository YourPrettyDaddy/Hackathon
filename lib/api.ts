import "server-only";
import type { User } from "./db";
import { getCurrentUser, jsonError } from "./auth";

export class ApiError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}
export function bad(message: string, status = 400): never {
  throw new ApiError(message, status);
}

type Ctx<P> = { user: User; req: Request; params: P; body: Record<string, any> };

/** Wraps a route handler: requires a session, parses the JSON body, maps ApiError → JSON error. */
export function route<P = Record<string, string>>(fn: (ctx: Ctx<P>) => unknown | Promise<unknown>) {
  return async (req: Request, c: { params: Promise<P> }) => {
    const user = await getCurrentUser();
    if (!user) return jsonError("Нэвтрэх шаардлагатай.", 401);
    const params = await c.params;
    const body = req.method === "GET" ? {} : ((await req.json().catch(() => ({}))) as Record<string, any>);
    try {
      const out = await fn({ user, req, params, body });
      return out instanceof Response ? out : Response.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof ApiError) return jsonError(e.message, e.status);
      console.error("[api]", e);
      return jsonError("Серверийн алдаа гарлаа.", 500);
    }
  };
}

export const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const id = (v: unknown) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) bad("Буруу ID.");
  return n;
};
/** Small images are stored inline as data URLs (resized in the browser first). */
export const image = (v: unknown, maxBytes = 400_000) => {
  if (typeof v !== "string" || !v) return "";
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)) bad("Зургийн формат буруу байна.");
  if (v.length > maxBytes) bad("Зураг хэт том байна.");
  return v;
};
