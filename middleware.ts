import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "./lib/session";

const PUBLIC = ["/login", "/register"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  const isPublic = PUBLIC.includes(pathname);

  if (pathname.startsWith("/api/")) {
    if (pathname.startsWith("/api/auth/")) return NextResponse.next();
    if (!session) return NextResponse.json({ error: "Нэвтрэх шаардлагатай." }, { status: 401 });
    return NextResponse.next();
  }
  if (!session && !isPublic) return redirect("/login");
  if (session && isPublic) return redirect("/feed");
  return NextResponse.next();
}

/**
 * Relative redirect. Behind a proxy/tunnel (e.g. Cloudflare → 127.0.0.1:3010) `req.url` carries the internal
 * host, so an absolute URL would send visitors to https://localhost:3010. A relative Location keeps whatever
 * public address the browser is already on.
 */
function redirect(path: string) {
  return new NextResponse(null, { status: 307, headers: { Location: path } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
