import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, bearerToken, verifySession } from "./lib/session";

const PUBLIC = ["/login", "/register", "/reset"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value ?? bearerToken(req.headers.get("authorization")));
  const isPublic = PUBLIC.includes(pathname);

  if (pathname.startsWith("/api/")) {
    if (pathname.startsWith("/api/auth/")) return NextResponse.next();
    if (!session) return NextResponse.json({ error: "Нэвтрэх шаардлагатай." }, { status: 401 });
    return NextResponse.next();
  }
  if (!session && !isPublic) return NextResponse.redirect(publicUrl(req, "/login"));
  if (session && isPublic) return NextResponse.redirect(publicUrl(req, "/feed"));
  return NextResponse.next();
}

/**
 * The address the visitor actually used. Behind a proxy/tunnel (Cloudflare → 127.0.0.1:3010) `req.url` carries the
 * internal host, so `new URL(path, req.url)` sent everyone to https://localhost:3010. The tunnel forwards the public
 * host and scheme in the headers; locally these are absent and req.url is right.
 */
function publicUrl(req: NextRequest, path: string) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",")[0].trim();
  const proto = (req.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim() || req.nextUrl.protocol.replace(":", "");
  if (host && /^[a-z0-9.-]+(:\d+)?$/i.test(host) && /^https?$/.test(proto)) return new URL(path, `${proto}://${host}`);
  return new URL(path, req.url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|icon.svg|brand/).*)"],
};
