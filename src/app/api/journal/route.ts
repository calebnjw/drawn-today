import { NextRequest, NextResponse } from "next/server";
import { randomUUID, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import sharp from "sharp";
import { imageSizeError, imageSizeLimit } from "@/image-upload";
import {
  cloud,
  cloudLogin,
  cloudLogout,
  cloudSave,
  discard,
  drawings,
} from "@/server/supabase";
import { type Photo } from "@/journal";
import {
  cookie,
  digest,
  path,
  photoResponse,
  read,
  root,
  snapshot,
  write,
} from "@/server/journal";

function state(req: NextRequest) {
  return snapshot(req.cookies.get(cookie)?.value, req.headers.get("host"));
}
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const error = (message: string, status = 400) =>
  json({ error: message }, status);
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("image");
  if (id) return photoResponse(id);
  const current = await state(req);
  const headers = {
    ETag: '"' + current.version + '"',
    "Cache-Control": "private, no-cache",
  };
  if (req.headers.get("if-none-match") === headers.ETag)
    return new Response(null, { status: 304, headers });
  return NextResponse.json(current, { headers });
}

const attempts: number[] = [];
async function login(data: FormData, req: NextRequest) {
  if (cloud) {
    const session = await cloudLogin(
      String(data.get("email")).trim(),
      String(data.get("password")),
    );
    if (!session) return error("Incorrect email or password.", 401);
    return signedIn(req, session.token, session.maxAge);
  }
  const owner = read("owner.json");
  if (!owner)
    return error(
      "Set up the owner using npm run owner -- your@email.com on the server.",
    );
  while (attempts.length && attempts[0] < Date.now() - 60000) attempts.shift();
  if (attempts.length >= 10) return error("Try again in a minute.", 429);
  attempts.push(Date.now());
  const key = (await promisify(scrypt)(
    String(data.get("password")),
    owner.salt,
    64,
  )) as Buffer;
  if (
    !timingSafeEqual(key, Buffer.from(owner.hash, "hex")) ||
    String(data.get("email")).trim().toLowerCase() !== owner.email
  )
    return error("Incorrect email or password.", 401);
  const token = randomBytes(32).toString("hex");
  const maxAge = 60 * 60 * 24 * 30;
  write("session.json", {
    hash: digest(token),
    salt: owner.salt,
    expires: Date.now() + maxAge * 1000,
  });
  return signedIn(req, token, maxAge);
}

function signedIn(req: NextRequest, token: string, maxAge: number) {
  const res = json({ ok: true });
  res.cookies.set(cookie, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: req.nextUrl.protocol === "https:",
    path: "/",
    maxAge,
  });
  return res;
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (
    !origin ||
    !URL.canParse(origin) ||
    new URL(origin).host !== req.headers.get("host") ||
    req.headers.get("x-journal") !== "1"
  )
    return error("Invalid request", 403);
  if (Number(req.headers.get("content-length")) > 64 * 1024 * 1024)
    return error("Choose less than 64 MB of images.");
  const data = await req.formData();
  const action = data.get("action");
  if (action === "login") return login(data, req);
  const token = req.cookies.get(cookie)?.value;
  if (action === "logout") {
    if (cloud && token) await cloudLogout(token);
    if (!cloud && (await state(req)).signedIn)
      rmSync(path("session.json"), { force: true });
    const res = json({ ok: true });
    res.cookies.delete(cookie);
    return res;
  }
  const current = await state(req);
  if (cloud && token && current.signedIn) {
    if (action === "stage") {
      const path = "staging/" + randomUUID();
      const { data: upload, error: failure } =
        await drawings(token).createSignedUploadUrl(path);
      if (failure) return error("Could not prepare upload.", 502);
      return json({ path, url: upload.signedUrl });
    }
    if (action === "discard") {
      await discard(token, data.getAll("paths").map(String).filter(isStaged));
      return json({ ok: true });
    }
  }
  const date = String(data.get("date"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return error("Invalid date.");
  const prior = current.entries[date];
  if (!current.canCreate || (prior && !current.signedIn))
    return error("Sign in as the owner to save.", 401);
  if (!prior && date !== current.today)
    return error("Only today can be submitted.");
  if ((prior?.revision ?? "") !== data.get("revision"))
    return error("This day has changed. Reload before saving.", 409);
  const prompt = String(data.get("prompt") ?? "").trim();
  const tools = [...new Set(data.getAll("tools").map((t) => String(t).trim()))];
  const files = data.getAll("images");
  if (
    !prompt ||
    prompt.length > 500 ||
    tools.some((t) => !t || t.length > 80) ||
    !files.length
  )
    return error("Check the subject, tools and images.");
  const images: Photo[] = [];
  const pending = new Map<string, Buffer>();
  let total = 0;
  for (let file of files) {
    if (cloud && token && typeof file === "string" && isStaged(file)) {
      const { data: content } = await drawings(token).download(file);
      if (!content) return error("Upload missing. Please try again.");
      file = new File([content], String(data.get(file) || "Drawing"));
    }
    if (typeof file === "string") {
      const photo = prior?.images.find((p) => p.id === file);
      if (!photo || images.some((i) => i.id === file))
        return error("Invalid image selection.");
      images.push(photo);
    } else {
      if (file.size >= imageSizeLimit) return error(imageSizeError);
      total += file.size;
      if (total > 64 * 1024 * 1024)
        return error("Choose less than 64 MB of images.");
      const id = randomUUID();
      try {
        const bytes = await sharp(await file.arrayBuffer(), {
          limitInputPixels: 60000000,
        })
          .rotate()
          .webp({ quality: 94 })
          .toBuffer();
        pending.set(id, bytes);
      } catch {
        return error(
          "Could not read " +
            file.name +
            ". Choose a smaller or supported image.",
        );
      }
      images.push({ id, name: file.name });
    }
  }
  const entry = { date, tools, prompt, images, revision: randomUUID() };
  if (cloud) {
    if (!token) return error("Please sign in again.", 401);
    return (await cloudSave(token, entry, prior, pending))
      ? json(entry)
      : error("This day has changed. Reload before saving.", 409);
  }
  const latest = await state(req);
  if (!latest.canCreate || (prior && !latest.signedIn))
    return error("Please sign in again.", 401);
  if (prior?.revision !== latest.entries[date]?.revision)
    return error("This day has changed. Reload before saving.", 409);
  mkdirSync(root, { recursive: true, mode: 0o700 });
  for (const [id, bytes] of pending) writeFileSync(path(id), bytes);
  write("entries.json", { ...latest.entries, [date]: entry });
  prior?.images
    .filter((p) => !images.some((i) => i.id === p.id))
    .forEach((p) => rmSync(path(p.id), { force: true }));
  return json(entry);
}

function isStaged(path: string) {
  return /^staging\/[0-9a-f-]{36}$/.test(path);
}
