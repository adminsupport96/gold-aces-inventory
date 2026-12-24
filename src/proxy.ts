import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { sellerLinkBase } from "@/lib/docs/seller-link";

// These endpoints authenticate inside the route, not with a session: the scheduled jobs with CRON_SECRET, the grokbot's answers with the token of the job they answer,
// the repairs bot with REPAIRS_BOT_TOKEN, and DocsBot with DOCSBOT_API_TOKEN (POST /api/bot/docs/add only).
const CRON_PATHS = ["/api/sync/run", "/api/docs/handoff-reminders", "/api/grokbot/callback", "/api/repairs", "/api/repairs/telegram", "/api/bot/docs/add"];
// The grokbot opens a photo with a signed, short-lived link instead of a login; the seller opens the seller's page (/f/) the same way.
const PUBLIC_PREFIXES = ["/api/docs/scan-file/", "/f/"];
/** The seller's neutral address serves the seller's page only: anything else there is "not found", so the app cannot be reached through it. */
export function neutralHostBlocks(host: string, pathname: string): boolean {
  return host.split(":")[0].toLowerCase() === new URL(sellerLinkBase()).hostname && !pathname.startsWith("/f/");
}

/** True when this path checks its own secret and must not be turned away for lack of a login. Exact paths only, except the signed photo links. */
export function sessionNotRequired(pathname: string): boolean {
  return CRON_PATHS.includes(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

// Refreshes the Supabase session cookie on every request, then:
// logged out → /login (API routes get 401); logged in on /login → /.
// This is an optimistic check only; pages and routes still verify the user.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (neutralHostBlocks(request.headers.get("host") ?? "", pathname)) return new NextResponse("Not found", { status: 404 });
  if (sessionNotRequired(pathname)) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const loggedIn = !!data?.claims;
  const onLogin = pathname === "/login";

  if (!loggedIn && !onLogin) {
    if (pathname.startsWith("/api/")) {
      return Response.json({ error: "Not logged in" }, { status: 401 });
    }
    return redirectKeepingCookies(request, response, "/login");
  }
  if (loggedIn && onLogin) {
    return redirectKeepingCookies(request, response, "/");
  }

  return response;
}

// A redirect must carry any refreshed session cookies, or the user gets logged out.
function redirectKeepingCookies(request: NextRequest, from: NextResponse, path: string) {
  const redirect = NextResponse.redirect(new URL(path, request.url));
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = {
  matcher: [
    // api/bot/ (DocsBot's photo uploads) is left out: the proxy would cut a request body over 10 MB, and that route checks its own token.
    // api/docs/file/ (every photo) and api/docs/car-state/ (the car page's check every few seconds) are left out too: both check the person themselves,
    // and the proxy's own login check would add a round trip to each of them. osd/ holds only the photo direction finder's own files.
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|offline\\.html|manifest\\.webmanifest|osd/|api/bot/|api/docs/file/|api/docs/car-state/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
