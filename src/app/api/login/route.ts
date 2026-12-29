import type { NextRequest } from "next/server";
import { error, json, readForm, validOrigin } from "@/server/forms";
import { cloudLogin, cookie } from "@/server/supabase";

// Keep sign-in on its own route so the firewall never throttles gallery saves.
export async function POST(req: NextRequest) {
  if (!validOrigin(req)) return error("Invalid request", 403);
  const data = await readForm(req, 16 * 1024, () =>
    error("Sign-in form is too large.", 413),
  );
  if (data instanceof Response) return data;
  const email = data.get("email");
  const password = data.get("password");
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  )
    return error("Email and password are required.");

  const session = await cloudLogin(email.trim(), password);
  if (!session) return error("Incorrect email or password.", 401);
  const res = json({ ok: true });
  res.cookies.set(cookie, session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: req.nextUrl.protocol === "https:",
    path: "/",
    maxAge: session.maxAge,
  });
  return res;
}
