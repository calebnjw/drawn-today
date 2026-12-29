import { NextRequest, NextResponse } from "next/server";
import { randomUUID, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import sharp from "sharp";
import {
  countError,
  imageSizeLimit,
  imageUploadError,
  maxNewImages,
  submissionError,
  submissionLimit,
} from "@/image-upload";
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
  // Small forms include login, logout and staging references. Authenticate
  // before buffering large uploads, including requests sent without a length.
  const length = Number(req.headers.get("content-length"));
  const formOverhead = 128 * 1024;
  const bodyLimit = submissionLimit + formOverhead;
  if (length > bodyLimit) return error(submissionError, 413);
  if (!req.body) return error("Missing form data.");
  const access =
    !length || length > formOverhead ? await state(req) : undefined;
  if (length > formOverhead && !access?.canCreate)
    return error("Sign in as the owner to save.", 401);
  const limit = access?.canCreate ? bodyLimit : formOverhead;
  let received = 0;
  const bounded = req.body.pipeThrough(
    new TransformStream({
      transform(chunk: Uint8Array, controller) {
        received += chunk.byteLength;
        if (received > limit) controller.error(new Error("Request too large"));
        else controller.enqueue(chunk);
      },
    }),
  );
  let data: FormData;
  try {
    data = await new Response(bounded, { headers: req.headers }).formData();
  } catch {
    if (received > limit)
      return access?.canCreate
        ? error(submissionError, 413)
        : error("Sign in as the owner to save.", 401);
    return error("Invalid form data.");
  }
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
  const current = access ?? (await state(req));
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
  const uploads = files.filter(
    (file) => typeof file !== "string" || isStaged(file),
  );
  if (uploads.length > maxNewImages) return error(countError);
  const staged = uploads.filter((file) => typeof file === "string");
  if (new Set(staged).size !== staged.length)
    return error("Duplicate staged image.");

  const images: Photo[] = [];
  const pending = new Map<string, Buffer>();
  let total = 0;
  let encodedTotal = 0;
  for (let file of files) {
    if (cloud && token && typeof file === "string" && isStaged(file)) {
      const name = data.get(file);
      if (typeof name !== "string") return error("Missing image name.");
      const { data: content } = await drawings(token).download(file);
      if (!content) return error("Upload missing. Please try again.");
      file = new File([content], name, { type: content.type });
    }
    if (typeof file === "string") {
      const photo = prior?.images.find((p) => p.id === file);
      if (!photo || images.some((i) => i.id === file))
        return error("Invalid image selection.");
      images.push(photo);
    } else {
      const message = imageUploadError(file);
      if (message) return error(message);
      total += file.size;
      if (total > submissionLimit) return error(submissionError);
      const id = randomUUID();
      try {
        const image = sharp(await file.arrayBuffer(), {
          limitInputPixels: 60_000_000,
          failOn: "warning",
        });
        if ((await image.metadata()).mediaType !== file.type)
          return error("The image contents do not match its type.");
        const bytes = await image
          .timeout({ seconds: 15 })
          .rotate()
          .webp({ quality: 94 })
          .toBuffer();
        // A WebP can be larger than its source. Check before any storage writes.
        encodedTotal += bytes.length;
        if (bytes.length >= imageSizeLimit || encodedTotal > submissionLimit)
          return error(
            "Converted images are too large. Choose smaller images.",
          );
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
  return /^staging\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
    path,
  );
}
