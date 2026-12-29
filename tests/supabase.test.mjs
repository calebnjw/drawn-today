import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import prompts from "../src/prompts.json" with { type: "json" };

test("Supabase migrations, prompt history and access rules", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const owner = randomUUID();
  const session = randomUUID();
  // Stand-ins for the tables, roles and JWT helpers provided by Supabase.
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create table auth.sessions (id uuid primary key, user_id uuid);
    create function auth.uid() returns uuid language sql as $$
      select current_setting('test.uid', true)::uuid $$;
    create function auth.jwt() returns jsonb language sql as $$
      select jsonb_build_object('session_id', current_setting('test.session', true)) $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, delete on storage.objects to anon, authenticated;
    insert into auth.users values ('${owner}');
    insert into auth.sessions values ('${session}', '${owner}');
  `);
  const migrate = (name) =>
    db.exec(readFileSync("supabase/migrations/" + name + ".sql", "utf8"));
  await migrate("202612290001_journal");
  const today = (date) =>
    db.exec(
      `create or replace function drawn.today() returns date language sql stable set search_path = '' as $$ select date '${date}' $$`,
    );
  await today("2026-12-29");
  await migrate("202612290002_prompts");
  await migrate("202612290003_image_uploads");
  const bucket = await db.query(
    "select file_size_limit, allowed_mime_types from storage.buckets where id = 'drawn-today'",
  );
  assert.equal(Number(bucket.rows[0].file_size_limit), 32 * 1024 * 1024 - 1);
  assert.deepEqual(bucket.rows[0].allowed_mime_types, [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/avif",
    "image/tiff",
  ]);
  await db.exec(
    "update storage.buckets set file_size_limit = 1000, allowed_mime_types = array['image/webp']",
  );
  await migrate("202612290003_image_uploads");
  const strict = await db.query(
    "select file_size_limit, allowed_mime_types from storage.buckets",
  );
  assert.equal(Number(strict.rows[0].file_size_limit), 1000);
  assert.deepEqual(strict.rows[0].allowed_mime_types, ["image/webp"]);
  await db.exec(`insert into drawn.owner (user_id) values ('${owner}');`);
  const scalar = async (sql, args) =>
    (await db.query("select " + sql + " as result", args)).rows[0].result;
  const snapshot = () => scalar("public.journal_snapshot()");
  await db.exec("set role anon");
  const initial = await snapshot();
  assert.equal(initial.signedIn, false);
  assert.deepEqual(initial.assignments, {
    "2026-12-28": prompts[0],
    "2026-12-29": prompts[1],
  });
  await assert.rejects(
    db.query("select * from drawn.owner"),
    /permission denied/,
  );
  await assert.rejects(
    db.query("insert into public.prompts (subject) values ('bad')"),
    /permission denied/,
  );
  await db.exec("reset role");
  await today("2027-12-28");
  await db.exec("set role anon");
  const history = (await snapshot()).assignments;
  assert.equal(Object.keys(history).length, 366);
  assert.equal(new Set(Object.values(history).slice(0, 365)).size, 365);
  assert.deepEqual((await snapshot()).assignments, history);
  const id = randomUUID();
  const entry = {
    date: initial.today,
    prompt: "A drawing",
    revision: randomUUID(),
    tools: ["Ink"],
    images: [{ id, name: "ink.jpg" }],
  };
  const save = (payload, expected = null) =>
    scalar("public.save_journal_entry($1::jsonb, $2::uuid)", [
      JSON.stringify(payload),
      expected,
    ]);
  await assert.rejects(save(entry), /permission denied/);
  await db.exec(
    `set role authenticated; set test.uid = '${randomUUID()}'; set test.session = '${session}';`,
  );
  await assert.rejects(
    save(entry),
    /insufficient_privilege|permission denied|insufficient privilege/,
  );
  await assert.rejects(
    db.query("insert into storage.objects values ('drawn-today','test')"),
    /row-level security/,
  );
  await db.exec(`set test.uid = '${owner}';`);
  assert.equal((await snapshot()).signedIn, true);
  await assert.rejects(save(entry), /Missing image/);
  assert.deepEqual((await snapshot()).entries, {});
  await db.exec(
    `insert into storage.objects values ('drawn-today','${id}.webp'),('drawn-today','staging/test');`,
  );
  assert.equal(await save(entry), true);
  assert.equal(await save(entry), false);
  const updated = { ...entry, revision: randomUUID(), prompt: "Edited" };
  assert.equal(await save(updated, entry.revision), true);
  assert.equal(await save(entry, entry.revision), false);
  await db.exec("set role anon");
  assert.deepEqual((await snapshot()).entries[entry.date], updated);
  assert.equal(await scalar("(select count(*) from storage.objects)"), 1);
  await db.exec(
    "reset role; delete from auth.sessions; set role authenticated",
  );
  assert.equal((await snapshot()).signedIn, false);
  await assert.rejects(save(entry, updated.revision));
});
