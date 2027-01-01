import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { parseArgs } from "node:util";

const {
  values: { date, "dry-run": dryRun },
} = parseArgs({
  options: { date: { type: "string" }, "dry-run": { type: "boolean" } },
});
const dir = process.env.JOURNAL_DIR || ".drawn-today";
const entries = JSON.parse(readFileSync(join(dir, "entries.json"), "utf8"));
assert.match(date ?? "", /^\d{4}-\d{2}-\d{2}$/, "Specify --date YYYY-MM-DD");
const entry = entries[date];
assert.equal(entry?.date, date, "Missing local check-in");
assert.ok(entry.images.length);
const files = entry.images.map(({ id }) => {
  assert.match(id, /^[a-f0-9-]{36}$/);
  const bytes = readFileSync(join(dir, id));
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  return { path: id + ".webp", bytes };
});
console.log("Local check-in verified", date, files.length, "images");
if (dryRun) process.exit(0);

const {
  SUPABASE_URL: url,
  SUPABASE_PUBLISHABLE_KEY: key,
  OWNER_EMAIL: email,
  OWNER_PASSWORD: password,
} = process.env;
assert.ok(
  url && key?.startsWith("sb_publishable_") && email && password,
  "Missing Supabase configuration or owner credentials.",
);
const connect = () =>
  createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
const db = connect();
const viewer = connect();
const snapshot = async (client) => {
  const { data, error } = await client.rpc("journal_snapshot");
  if (error) throw new Error("Could not load journal: " + error.code);
  return data;
};
const { error } = await db.auth.signInWithPassword({ email, password });
if (error) throw new Error("Owner sign-in failed.");
try {
  const before = await snapshot(db);
  assert.ok(before.signedIn, "This account is not the designated owner.");
  const tools = entry.tools.map((name) => {
    const tool = before.catalog.find(
      (t) => t.name.toLowerCase() === name.trim().toLowerCase(),
    );
    return tool ? { id: tool.id } : { name: name.trim() };
  });
  function verifyEntry(saved) {
    function legacyFields(record) {
      return {
        date: record.date,
        revision: record.revision,
        prompt: record.prompt,
        tools: record.tools.map((name) => name.trim().toLowerCase()),
        images: record.images.map(({ id, format = "webp" }) => ({
          id,
          format,
        })),
      };
    }
    assert.deepEqual(
      legacyFields(saved),
      legacyFields(entry),
      "A different entry exists. No overwrite.",
    );
  }
  const existing = before.entries[date];
  if (existing) verifyEntry(existing);
  const bucket = db.storage.from("drawn-today");
  for (const { path, bytes } of files) {
    if (!existing) {
      const { error } = await bucket.upload(path, bytes, {
        contentType: "image/webp",
        upsert: false,
      });
      if (
        error &&
        Number(error.statusCode) !== 409 &&
        error.error !== "Duplicate"
      )
        throw new Error("Could not copy image.");
    }
    const { data } = await bucket.download(path);
    assert.ok(
      data && bytes.equals(Buffer.from(await data.arrayBuffer())),
      "Stored image differs. Stopping before publication.",
    );
  }
  if (!existing) {
    const { data, error } = await db.rpc("import_journal_entry", {
      payload: {
        ...entry,
        images: entry.images.map(({ id, format = "webp" }) => ({id, format})),
        tools,
        createdAt: entry.createdAt ?? entry.created_at ?? null,
        updatedAt: entry.updatedAt ?? entry.updated_at ?? null,
      },
    });
    if (error || !data)
      throw new Error(
        "Could not publish. Existing entries will not be overwritten.",
      );
  }
  const after = await snapshot(viewer);
  verifyEntry(after.entries[date]);
  for (const { path, bytes } of files) {
    const { data } = await viewer.storage.from("drawn-today").download(path);
    assert.ok(
      data && bytes.equals(Buffer.from(await data.arrayBuffer())),
      "Public image verification failed.",
    );
  }
  console.log(
    "Verified published entry, gallery order and image contents",
    date,
    files.length,
    "images",
  );
} finally {
  await db.auth.signOut({ scope: "local" });
}
