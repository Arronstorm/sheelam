import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Signed-in people opening the home page go straight to Today. This only checks that a
 * sign-in cookie exists; Today itself checks the session and sends anyone whose sign-in
 * has expired to the login page.
 */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.redirect(new URL("/today", request.url));
  return NextResponse.next();
}

export const config = { matcher: "/" };
