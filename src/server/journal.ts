import "server-only";
import { cloud, cloudSnapshot, cloudPhoto } from "./supabase";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { todayKey, type Journal, type Snapshot } from "@/journal";

export const root = process.env.JOURNAL_DIR || ".drawn-today";
export const path = (file: string) =>
  join(/* turbopackIgnore: true */ root, file);
export const cookie = "drawn-owner";
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");

export function read(file: string) {
  return existsSync(path(file))
    ? JSON.parse(readFileSync(path(file), "utf8"))
    : null;
}
export function write(file: string, data: unknown) {
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const tmp = path(randomUUID() + ".tmp");
  writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
  renameSync(tmp, path(file));
}

// Atomic renames replace the index. Reuse it across image requests until it changes.
let cached: { version: string; entries: Journal; ids: Set<string> } | undefined;
function index() {
  const stat = statSync(path("entries.json"), { throwIfNoEntry: false });
  const version = stat ? `${stat.ino}:${stat.mtimeMs}:${stat.size}` : "empty";
  if (cached?.version === version) return cached;
  const entries: Journal = read("entries.json") ?? {};
  const ids = new Set(
    Object.values(entries).flatMap((entry) =>
      entry.images.map((photo) => photo.id),
    ),
  );
  cached = { version, entries, ids };
  return cached;
}

export async function snapshot(
  token: string | undefined,
  host: string | null,
): Promise<Snapshot> {
  if (cloud) return cloudSnapshot(token);
  const owner = read("owner.json");
  const session = token && read("session.json");
  const signedIn = Boolean(
    token &&
    owner &&
    session &&
    session.expires > Date.now() &&
    session.salt === owner.salt &&
    session.hash === digest(token),
  );
  const localDemo =
    !owner &&
    process.env.NODE_ENV === "development" &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? "");
  const access = {
    configured: !!owner,
    signedIn,
    canCreate: signedIn || localDemo,
    today: todayKey(),
  };
  const { entries, version } = index();
  return {
    ...access,
    entries,
    version: digest(version + JSON.stringify(access)),
  };
}

export async function photoResponse(id: string) {
  if (!/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 404 });
  if (cloud) return cloudPhoto(id);
  if (!index().ids.has(id)) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await readFile(path(id))), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-cache",
    },
  });
}
