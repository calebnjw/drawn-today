import "server-only";
import { dangerouslyDeleteBySrcImage } from "@vercel/functions";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import {
  imageUrl,
  type Entry,
  type JournalView,
  type Snapshot,
  type ToolSelection,
  type ToolAction,
} from "@/journal";

export const cookie = "drawn-owner";
const bucket = "drawn-today";

function client(token?: string) {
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

type Read = JournalView | { access: true } | { date: string; source: string };

export async function snapshot(
  token?: string,
  view: Read = {},
): Promise<Snapshot> {
  // PostgREST validates the JWT and the RPC checks the owner and active Auth session.
  const { data, error, status } = await client(token).rpc("journal_view", {
    view_name:
      "page" in view
        ? "profile"
        : "access" in view
          ? "access"
          : "source" in view
            ? "edit"
            : "day",
    requested_page: "page" in view ? view.page : 1,
    selected_day: "date" in view ? (view.date ?? null) : null,
    source_day: "source" in view ? view.source : null,
  });
  if (token && status === 401) return snapshot(undefined, view);
  if (error) throw new Error("Supabase journal unavailable: " + error.code);
  if (!Array.isArray(data?.catalog))
    throw new Error("Apply the journal catalog migration.");
  return {
    ...data,
    version: createHash("sha256").update(JSON.stringify(data)).digest("hex"),
  };
}

export async function cloudLogin(email: string, password: string) {
  const db = client();
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error || !data.session) return null;
  if (!(await snapshot(data.session.access_token, { access: true })).signedIn) {
    await db.auth.signOut({ scope: "local" });
    return null;
  }
  return { token: data.session.access_token, maxAge: data.session.expires_in };
}

export async function cloudLogout(token: string) {
  const { error } = await client().auth.admin.signOut(token, "local");
  if (error && error.status !== 401 && error.status !== 403)
    throw new Error("Unable to revoke session.");
}

export function drawings(token?: string) {
  return client(token).storage.from(bucket);
}

export async function photoResponse(id: string) {
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}(?:\.avif)?$/.test(
      id,
    )
  )
    return new Response(null, { status: 404 });
  // Use the anonymous role even when the request came from the owner.
  const avif = id.endsWith(".avif");
  const { data, error } = await drawings().download(avif ? id : id + ".webp");
  if (error) return new Response(null, { status: 404 });
  return new Response(data, {
    headers: {
      "Content-Type": avif ? "image/avif" : "image/webp",
      "Cache-Control": "private, no-cache",
    },
  });
}

export async function discard(token: string, paths: string[]) {
  if (!paths.length) return;
  // The bucket's delete policy protects referenced images, including when a
  // commit succeeded but its response was lost.
  const { error } = await drawings(token).remove(paths);
  if (error) console.warn("Could not clean up unused journal uploads.");
}

export async function cloudSave(
  token: string,
  entry: Pick<
    Entry,
    "date" | "revision" | "images" | "prompt" | "promptUsage"
  > & {
    sourceDate: string;
    tools: ToolSelection[];
    expectedAssignment: string | null;
  },
  prior: Entry | undefined,
  pending: Map<string, Buffer>,
) {
  const db = client(token);
  const uploaded: string[] = [];
  let committed = false;
  try {
    for (const [id, bytes] of pending) {
      const path = id + ".avif";
      const { error } = await db.storage
        .from(bucket)
        .upload(path, bytes, { contentType: "image/avif" });
      if (error) throw new Error("Could not upload drawing.");
      uploaded.push(path);
    }
    const { data, error } = await db.rpc("save_journal_entry", {
      payload: entry,
      expected: prior?.revision ?? null,
    });
    if (error) throw new Error("Could not save drawing: " + error.code);
    committed = data === true;
    return committed;
  } finally {
    const removed =
      prior?.images.filter((p) => !entry.images.some((i) => i.id === p.id)) ??
      [];
    if (!committed) {
      await discard(token, uploaded);
    } else if (removed.length) {
      // The committed links control Storage access. Purge all sizes without
      // serving a stale image while Vercel checks the now-unpublished source.
      const sources = removed.map(imageUrl);
      await Promise.all([
        discard(
          token,
          removed.map((p) => p.id + "." + p.format),
        ),
        purgeDrawings(sources),
      ]);
    }
  }
}

async function purgeDrawings(sources: string[]) {
  try {
    await dangerouslyDeleteBySrcImage(sources, {
      revalidationDeadlineSeconds: 0,
    });
  } catch (error) {
    // The edit already committed. Keep the URLs for a manual purge.
    console.warn("Could not purge removed drawings", sources, error);
  }
}

export async function moveTool(
  token: string,
  tool: string,
  target: string | null,
  distance: number,
) {
  const db = client(token);
  const { error } = await db.rpc("move_tool", {
    tool,
    target,
    archive: target === null,
  });
  if (!error) return;
  const failure = "Could not move the tool. Check the order and try again.";
  // Projects awaiting migration 007 only support adjacent moves.
  if (error.code !== "PGRST202") return failure;
  if (target === null) {
    const archived = await db.rpc("manage_tool", {
      tool,
      operation: "retire",
      new_name: null,
    });
    if (archived.error) return "Could not archive the tool. Try again.";
  }
  const operation = distance > 0 ? "down" : "up";
  for (let i = 0; i < Math.abs(distance); i++) {
    const step = await db.rpc("manage_tool", {
      tool,
      operation,
      new_name: null,
    });
    if (step.error) return failure;
  }
}

export async function manageTool(
  token: string,
  tool: string,
  operation: Exclude<ToolAction, "move" | "retire">,
  name: string,
) {
  const { error } = await client(token).rpc("manage_tool", {
    tool,
    operation,
    new_name: name,
  });
  if (error?.code === "23505") return "A tool with that name already exists.";
  if (error) return "Could not update the tool. Refresh and try again.";
}
