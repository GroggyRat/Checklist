import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Refreshes the Supabase session cookie on every request and routes by role:
 *   /admin/** admin only, /app/** cleaner only, logged-out users go to /login.
 * Pages and route handlers re-check authorisation themselves; this is the first gate.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const isApi = pathname.startsWith("/api/");
  const isLogin = pathname === "/login";
  const isProtected = pathname === "/" || pathname.startsWith("/app") || pathname.startsWith("/admin");

  if (!url || !anon) {
    // Not configured yet: nobody can be logged in.
    if (isProtected) return redirectTo(request, "/login");
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  // Validates the JWT (do not trust getSession() on the server).
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (isApi) return response; // route handlers answer 401/403 themselves

  if (!userId) {
    if (isProtected) return withCookies(redirectTo(request, "/login"), response);
    return response;
  }

  if (!isProtected && !isLogin) return response;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, active")
    .eq("id", userId)
    .maybeSingle();

  const role = profile?.active ? profile.role : null;
  const home = role === "admin" ? "/admin/submissions" : role === "cleaner" ? "/app" : null;

  if (!home) {
    // Signed in but no active profile: sign out and send to login.
    await supabase.auth.signOut();
    if (isLogin) return response;
    return withCookies(redirectTo(request, "/login"), response);
  }

  if (isLogin || pathname === "/") return withCookies(redirectTo(request, home), response);
  if (pathname.startsWith("/admin") && role !== "admin") return withCookies(redirectTo(request, home), response);
  if (pathname.startsWith("/app") && role !== "cleaner") return withCookies(redirectTo(request, home), response);

  return response;
}

function redirectTo(request: NextRequest, path: string) {
  const url = request.nextUrl.clone();
  url.pathname = path;
  url.search = "";
  return NextResponse.redirect(url);
}

function withCookies(target: NextResponse, source: NextResponse) {
  for (const cookie of source.cookies.getAll()) target.cookies.set(cookie);
  return target;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|icons/|manifest.webmanifest|sw.js|robots.txt).*)",
  ],
};
