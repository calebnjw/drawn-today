import "server-only";
import { createClient, type Session } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const cookie = "drawn-owner";
const refreshCookie = "drawn-refresh";

export function client(token?: string) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key?.startsWith("sb_publishable_"))
    throw new Error("Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.");
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    ...(token && { accessToken: async () => token }),
  });
}

export function setSession(req: NextRequest, res: NextResponse, session: Session) {
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: req.nextUrl.protocol === "https:",
    path: "/",
  };
  // Drop the access cookie early so a request can finish before JWT expiry.
  res.cookies.set(cookie, session.access_token, {
    ...options,
    maxAge: Math.max(1, session.expires_in - 60),
  });
  res.cookies.set(refreshCookie, session.refresh_token, {
    ...options,
    maxAge: 30 * 24 * 60 * 60,
  });
  res.headers.set("Cache-Control", "no-store");
}

export function clearSession(res: NextResponse) {
  res.cookies.delete(cookie);
  res.cookies.delete(refreshCookie);
}

export async function withSession(
  req: NextRequest,
  handle: (req: NextRequest) => Response | Promise<Response>,
) {
  const refresh = req.cookies.get(refreshCookie)?.value;
  if (!refresh || req.cookies.has(cookie)) return handle(req);

  const { data, error } = await client().auth.refreshSession({
    refresh_token: refresh,
  });
  if (error && ![400, 401, 403].includes(error.status ?? 0)) {
    // Keep the refresh cookie through outages and rate limits.
    return NextResponse.json(
      { error: "Could not renew your session. Please try again." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  // Make the renewed token available to this render or write as well.
  if (data.session) req.cookies.set(cookie, data.session.access_token);
  const response = await handle(req);
  const res =
    response instanceof NextResponse
      ? response
      : new NextResponse(response.body, response);
  // A logout during renewal already cleared both cookies.
  if (!res.cookies.has(refreshCookie)) {
    if (data.session) setSession(req, res, data.session);
    else clearSession(res);
  }
  return res;
}
