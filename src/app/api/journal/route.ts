import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import sharp, { type Metadata, type Sharp } from "sharp";
import {
  countError,
  imageSizeLimit,
  imageUploadError,
  maxNewImages,
  submissionError,
  submissionLimit,
} from "@/image-upload";
import {
  snapshot,
  cookie,
  photoResponse,
  manageTool,
  moveTool,
  cloudLogin,
  cloudLogout,
  cloudSave,
  discard,
  drawings,
} from "@/server/supabase";
import type { Photo, ToolAction, ToolSelection, PromptUsage } from "@/journal";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maxInputMegapixels = 120;
const avifMaxSide = 16_384;

function resizeDrawing(image: Sharp, { width, height }: Metadata) {
  const pixels = width * height;
  const longest = Math.max(width, height);
  // Leave room for the decoder and AVIF encoder when processing large originals.
  const scale = pixels > 60_000_000 ? Math.sqrt(32_000_000 / pixels) : 1;
  const side = Math.min(avifMaxSide, Math.floor(longest * scale));
  if (side < longest) image.resize({ width: side, height: side, fit: "inside" });
}

function validUsage(
  choice: FormDataEntryValue | null,
  assignment: string | null,
  previous?: PromptUsage,
): choice is PromptUsage {
  if (choice === "unknown") return previous === "unknown";
  if (assignment) return choice === "custom" || choice === "followed";
  return previous !== "unknown" && choice === "unassigned";
}

function parseTools(values: FormDataEntryValue[]): ToolSelection[] | null {
  const tools: ToolSelection[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string") return null;
    const split = value.indexOf(":");
    if (split < 1) return null;
    const kind = value.slice(0, split);
    const text = value.slice(split + 1).trim();
    const key = (kind === "new" ? "name:" : "id:") + text.toLowerCase();
    if (seen.has(key)) return null;
    seen.add(key);
    if (kind === "new" && text && text.length <= 80) tools.push({ name: text });
    else if ((kind === "id" || kind === "restore") && uuid.test(text))
      tools.push({ id: text, restore: kind === "restore" });
    else return null;
  }
  return tools;
}

function state(req: NextRequest) {
  return snapshot(req.cookies.get(cookie)?.value);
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

async function login(data: FormData, req: NextRequest) {
  const session = await cloudLogin(
    String(data.get("email")).trim(),
    String(data.get("password")),
  );
  if (!session) return error("Incorrect email or password.", 401);
  return signedIn(req, session.token, session.maxAge);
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
  if (length > formOverhead && !access?.signedIn)
    return error("Sign in as the owner to save.", 401);
  const limit = access?.signedIn ? bodyLimit : formOverhead;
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
      return access?.signedIn
        ? error(submissionError, 413)
        : error("Sign in as the owner to save.", 401);
    return error("Invalid form data.");
  }
  const action = data.get("action");
  if (action === "login") return login(data, req);
  const token = req.cookies.get(cookie)?.value;
  if (action === "logout") {
    if (token) await cloudLogout(token);
    const res = json({ ok: true });
    res.cookies.delete(cookie);
    return res;
  }
  const current = access ?? (await state(req));
  if (!token || !current.signedIn)
    return error("Sign in as the owner to save.", 401);
  if (action === "tool") {
    const id = String(data.get("id"));
    const operation = String(data.get("operation")) as ToolAction;
    if (!uuid.test(id)) return error("Invalid tool change.");
    if (operation === "move" || operation === "retire") {
      const { catalog } = current;
      const archive = operation === "retire";
      const from = catalog.findIndex((item) => item.id === id);
      const to = archive
        ? catalog.length - 1
        : catalog.findIndex((item) => item.id === data.get("target"));
      if (
        from < 0 ||
        to < 0 ||
        (archive
          ? !catalog[from].active
          : from === to || catalog[from].active !== catalog[to].active)
      )
        return error("Invalid tool destination.");
      const message = await moveTool(
        token,
        id,
        archive ? null : catalog[to].id,
        to - from,
      );
      return message ? error(message, 409) : json(await state(req));
    }
    const name = String(data.get("name") ?? "").trim();
    if (
      !["rename", "restore"].includes(operation) ||
      (operation === "rename" && (!name || name.length > 80))
    )
      return error("Invalid tool change.");
    const message = await manageTool(token, id, operation, name);
    return message ? error(message, 409) : json(await state(req));
  }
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
  const date = String(data.get("date"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return error("Invalid date.");
  const prior = current.entries[date];
  if (!prior && date !== current.today)
    return error("Only today can be submitted.");
  if ((prior?.revision ?? "") !== data.get("revision"))
    return error("This day has changed. Reload before saving.", 409);
  const expectedAssignment = prior
    ? prior.assignedPrompt
    : (current.assignments[date] ?? null);
  if (!prior && data.get("expectedAssignment") !== (expectedAssignment ?? ""))
    return error(
      "The prompt changed. Review the latest prompt before saving.",
      409,
    );
  const promptUsage = data.get("promptUsage");
  if (!validUsage(promptUsage, expectedAssignment, prior?.promptUsage))
    return error("Choose a valid drawing subject.");
  const prompt =
    promptUsage === "followed"
      ? expectedAssignment
      : String(data.get("prompt") ?? "").trim();
  const tools = parseTools(data.getAll("tools"));
  const files = data.getAll("images");
  if (!prompt || prompt.length > 500 || !tools || !files.length)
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
    if (typeof file === "string" && isStaged(file)) {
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
          limitInputPixels: maxInputMegapixels * 1_000_000,
          failOn: "warning",
        });
        const metadata = await image.metadata();
        if (metadata.mediaType !== file.type)
          return error("The image contents do not match its type.");
        image.timeout({ seconds: 15 }).autoOrient();
        resizeDrawing(image, metadata);
        const bytes = await image
          // Preserve fine colored lines in sketches.
          .avif({ quality: 65, effort: 3, chromaSubsampling: "4:4:4" })
          .toBuffer();
        // An AVIF can be larger than its source. Check before any storage writes.
        encodedTotal += bytes.length;
        if (bytes.length >= imageSizeLimit || encodedTotal > submissionLimit)
          return error(
            "Converted images are too large. Choose smaller images.",
          );
        pending.set(id, bytes);
      } catch (cause) {
        if (
          cause instanceof Error &&
          cause.message === "Input image exceeds pixel limit"
        )
          return error(
            `${file.name} exceeds the upload limit. Resize it to ${maxInputMegapixels} megapixels or less.`,
          );
        return error(
          "Could not read " +
            file.name +
            ". Choose a smaller or supported image.",
        );
      }
      images.push({ id, name: file.name, format: "avif" });
    }
  }
  const entry = {
    date,
    tools,
    prompt,
    images,
    revision: randomUUID(),
    promptUsage,
    expectedAssignment,
  } as const;
  if (!(await cloudSave(token, entry, prior, pending)))
    return error(
      prior
        ? "This day has changed. Reopen the entry before saving."
        : "This day has changed. Review the latest prompt before saving.",
      409,
    );
  return json(await state(req));
}

function isStaged(path: string) {
  return /^staging\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
    path,
  );
}
