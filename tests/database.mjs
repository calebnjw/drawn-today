import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

export async function database(t) {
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
      select jsonb_build_object('session_id', nullif(current_setting('test.session', true),'')) $$;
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
  return { db, owner, session, today, migrate };
}
