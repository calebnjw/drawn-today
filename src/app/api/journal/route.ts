import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import sharp, { type Metadata, type Sharp } from "sharp";
import { clearSession, cookie, withSession } from "@/server/session";
import { error, json, readForm, validOrigin } from "@/server/forms";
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
  photoResponse,
  manageTool,
  moveTool,
  cloudLogout,
  cloudSave,
  discard,
  drawings,
} from "@/server/supabase";
import {
  profilePage,
  validDate,
  type Photo,
  type ToolAction,
  type ToolSelection,
  type PromptUsage,
} from "@/journal";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maxInputMegapixels = 120;
const avifMaxSide = 16_384;

function resizeDrawing(image: Sharp, { width, height }: Metadata) {
  const pixels = width * height;
  const longest = Math.max(width, height);
  // Leave room for the decoder and AVIF encoder when processing large originals.
  const scale = pixels > 60_000_000 ? Math.sqrt(32_000_000 / pixels) : 1;
  const side = Math.min(avifMaxSide, Math.floor(longest * scale));
  if (side < longest)
    image.resize({ width: side, height: side, fit: "inside" });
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

function state(req: NextRequest, savedDay?: string) {
  const token = req.cookies.get(cookie)?.value;
  const page = req.nextUrl.searchParams.get("page");
  if (page !== null) return snapshot(token, { page: profilePage(page) });
  const date = savedDay ?? req.nextUrl.searchParams.get("date");
  return snapshot(token, date && validDate(date) ? { date } : {});
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("image");
  if (id) return photoResponse(id);
  return withSession(req, readJournal);
}

async function readJournal(req: NextRequest) {
  const current = await state(req);
  const headers = {
    ETag: '"' + current.version + '"',
    "Cache-Control": "private, no-cache",
  };
  if (req.headers.get("if-none-match") === headers.ETag)
    return new Response(null, { status: 304, headers });
  return NextResponse.json(current, { headers });
}

export async function POST(req: NextRequest) {
  if (!validOrigin(req)) return error("Invalid request", 403);
  return withSession(req, writeJournal);
}

async function writeJournal(req: NextRequest) {
  // Authenticate before buffering large uploads, including those without a length.
  const length = Number(req.headers.get("content-length"));
  const formOverhead = 128 * 1024;
  const bodyLimit = submissionLimit + formOverhead;
  if (length > bodyLimit) return error(submissionError, 413);
  const token = req.cookies.get(cookie)?.value;
  const access =
    token && (!length || length > formOverhead)
      ? await snapshot(token, { access: true })
      : undefined;
  const data = await readForm(
    req,
    access?.signedIn ? bodyLimit : formOverhead,
    () =>
      access?.signedIn
        ? error(submissionError, 413)
        : error("Sign in as the owner to save.", 401),
  );
  if (data instanceof Response) return data;
  const action = data.get("action");
  if (action === "login") return error("Reload the page to sign in.", 400);
  if (action === "logout") {
    if (token) await cloudLogout(token);
    const res = json({ ok: true });
    clearSession(res);
    return res;
  }
  if (!token) return error("Sign in as the owner to save.", 401);
  const date = String(data.get("date"));
  const sourceDate = String(data.get("sourceDate") ?? date);
  const editing =
    action !== "tool" &&
    action !== "stage" &&
    action !== "discard" &&
    validDate(date) &&
    validDate(sourceDate);
  // For submissions, the owner check and conflict checks share one read.
  const current = editing
    ? await snapshot(token, { date, source: sourceDate })
    : (access ?? (await snapshot(token, { access: true })));
  if (!current.signedIn) return error("Sign in as the owner to save.", 401);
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
  if (!editing) return error("Invalid date.");
  if (date > current.today) return error("Choose today or a past date.");
  const moving = sourceDate !== date;
  const prior = current.entries[sourceDate];
  if (moving && !prior)
    return error("This check-in has moved. Reopen it before saving.", 409);
  if (moving && current.entries[date])
    return error("That date already has a check-in. Choose another date.", 409);
  if (!prior && date !== current.today)
    return error("Only today can be submitted.");
  if ((prior?.revision ?? "") !== data.get("revision"))
    return error("This day has changed. Reload before saving.", 409);
  const sameDayEntry = moving ? undefined : prior;
  const expectedAssignment = sameDayEntry
    ? sameDayEntry.assignedPrompt
    : (current.assignments[date] ?? null);
  if (
    !sameDayEntry &&
    data.get("expectedAssignment") !== (expectedAssignment ?? "")
  )
    return error(
      "The prompt changed. Review the latest prompt before saving.",
      409,
    );
  const promptUsage = data.get("promptUsage");
  if (!validUsage(promptUsage, expectedAssignment, sameDayEntry?.promptUsage))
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
    let orientation = 0;
    const id =
      typeof file === "string" && isStaged(file)
        ? file.slice("staging/".length)
        : randomUUID();
    if (typeof file === "string" && isStaged(file)) {
      const value = data.get("orientation:" + file);
      if (value !== null && !/^[1-8]$/.test(String(value)))
        return error("Invalid orientation.");
      orientation = Number(value);
      const { data: content } = await drawings(token).download(file);
      if (!content) return error("Upload missing. Please try again.");
      file = new File([content], id, { type: content.type });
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

      try {
        const image = sharp(await file.arrayBuffer(), {
          limitInputPixels: maxInputMegapixels * 1_000_000,
          failOn: "warning",
        });
        const metadata = await image.metadata();
        if (metadata.mediaType !== file.type)
          return error("The image contents do not match its type.");
        image.timeout({ seconds: 15 });
        // Sharp applies reflections before rotation. Direct uploads still carry EXIF.
        if (!orientation) image.autoOrient();
        if (orientation === 2 || orientation === 7) image.flop();
        if (orientation === 4 || orientation === 5) image.flip();
        if (orientation === 3) image.rotate(180);
        if ([5, 6, 7].includes(orientation)) image.rotate(90);
        if (orientation === 8) image.rotate(270);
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
            `This image exceeds the upload limit. Resize it to ${maxInputMegapixels} megapixels or less.`,
          );
        return error(
          "Could not read image. Choose a smaller or supported image.",
        );
      }
      images.push({ id, format: "avif" });
    }
  }
  const entry = {
    date,
    sourceDate,
    tools,
    prompt,
    images,
    revision: randomUUID(),
    promptUsage,
    expectedAssignment,
  } as const;
  if (!(await cloudSave(token, entry, prior, pending)))
    return error(
      sameDayEntry
        ? "This day has changed. Reopen the entry before saving."
        : "This day has changed. Review the latest prompt before saving.",
      409,
    );
  return json(await state(req, date));
}

function isStaged(path: string) {
  return /^staging\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
    path,
  );
}
