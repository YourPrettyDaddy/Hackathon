import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, bearerToken, verifySession } from "./lib/session";

const PUBLIC = ["/login", "/register"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value ?? bearerToken(req.headers.get("authorization")));
  const isPublic = PUBLIC.includes(pathname);

  if (pathname.startsWith("/api/")) {
    if (pathname.startsWith("/api/auth/")) return NextResponse.next();
    if (!session) return NextResponse.json({ error: "Нэвтрэх шаардлагатай." }, { status: 401 });
    return NextResponse.next();
  }
  if (!session && !isPublic) return NextResponse.redirect(new URL("/login", req.url));
  if (session && isPublic) return NextResponse.redirect(new URL("/feed", req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
