import { test } from "node:test";
import assert from "node:assert/strict";
import { database } from "./database.mjs";
import { randomUUID } from "node:crypto";

test("Supabase migrations, prompt history and access rules", async (t) => {
  const { db, owner, session, today, migrate } = await database(t);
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
  // Reproduce the legacy custom check-in before changing the schema.
  const legacy = randomUUID();
  const cover = randomUUID();
  const other = randomUUID();
  await db.exec(`
    insert into public.entries values ('2026-12-28','Taipei',array['Camera','watercolor'],'${legacy}');
    insert into public.entry_images values
      ('${other}','2026-12-28','other.jpg',1), ('${cover}','2026-12-28','first.jpg',0);
    insert into storage.objects values ('drawn-today','${cover}.webp'),('drawn-today','${other}.webp');
  `);
  await migrate("202612290004_catalog");
  assert.equal(await scalar("(select count(*) from public.prompts)"), 369);
  assert.equal(
    await scalar("(select count(distinct lower(subject)) from public.prompts)"),
    369,
  );
  assert.equal(
    await scalar(
      "exists(select from public.prompts where subject='Draw something with wings')",
    ),
    false,
  );
  await assert.rejects(
    db.exec("delete from public.prompts where day='2026-12-28'"),
    /foreign key/,
  );
  await assert.rejects(
    db.exec("insert into public.prompts values ('2026-12-28','test')"),
    /duplicate/,
  );
  const seeded = await snapshot();
  await migrate("202612290004_catalog");
  assert.deepEqual(await snapshot(), seeded);
  await migrate("202612290005_avif");
  await migrate("202612290007_move_tool");
  await db.exec("set role anon");
  const initial = await snapshot();
  assert.equal(initial.signedIn, false);
  assert.deepEqual(initial.assignments, {
    "2026-12-28": "Taipei",
    "2026-12-29": "Draw a pair",
  });
  const old = initial.entries["2026-12-28"];
  assert.equal(old.revision, legacy);
  assert.ok(old.images.every((image) => image.format === "webp"));
  assert.deepEqual(
    old.images.map((i) => i.id),
    [cover, other],
  );
  assert.deepEqual(old.tools, ["Camera", "Watercolor"]);
  assert.equal(initial.catalog.length, 6);
  assert.equal(await scalar("(select count(*) from public.prompts)"), 2);
  await assert.rejects(
    db.query("select * from drawn.owner"),
    /permission denied/,
  );
  await assert.rejects(
    db.query("delete from public.prompts"),
    /permission denied/,
  );
  const id = randomUUID();
  const entry = {
    date: initial.today,
    prompt: "Taipei",
    revision: randomUUID(),
    tools: [{ name: "Ink" }],
    images: [{ id, name: "ink.jpg", format: "avif" }],
  };
  const save = (payload, expected = null) =>
    scalar("public.save_journal_entry($1::jsonb,$2::uuid)", [
      JSON.stringify(payload),
      expected,
    ]);
  const manage = (tool, operation, name = null) =>
    scalar("public.manage_tool($1,$2,$3)", [tool, operation, name]);
  const camera = old.toolIds[0];
  const move = (target) => scalar("public.move_tool($1,$2)", [camera, target]);
  const first = initial.catalog[0].id;
  await assert.rejects(move(first), /permission denied/);
  await assert.rejects(save(entry), /permission denied/);
  await assert.rejects(manage(camera, "retire"), /permission denied/);
  await db.exec(
    `set role authenticated; set test.uid='${randomUUID()}'; set test.session='${session}';`,
  );
  await assert.rejects(save(entry));
  await assert.rejects(manage(camera, "retire"));
  await assert.rejects(move(first));
  await assert.rejects(
    db.query("insert into storage.objects values ('drawn-today','test')"),
    /row-level security/,
  );
  await db.exec(`set test.uid='${owner}'`);
  assert.equal((await snapshot()).signedIn, true);
  await move(first);
  const moved = await snapshot();
  assert.deepEqual(moved.catalog, [
    initial.catalog.at(-1),
    ...initial.catalog.slice(0, -1),
  ]);
  assert.deepEqual(moved.entries, initial.entries);
  await assert.rejects(move(randomUUID()));
  assert.deepEqual((await snapshot()).catalog, moved.catalog);
  await move(initial.catalog.at(-2).id);
  await assert.rejects(save(entry), /Missing image/);
  assert.deepEqual((await snapshot()).assignments, initial.assignments);
  assert.deepEqual((await snapshot()).catalog, initial.catalog);
  await db.exec(
    `insert into storage.objects values ('drawn-today','${id}.avif'),('drawn-today','staging/test')`,
  );
  await assert.rejects(
    save({ ...entry, images: [{ id, name: "ink.jpg", format: "webp" }] }),
    /Missing image/,
  );
  assert.equal(await save(entry), true);
  assert.equal((await snapshot()).entries[entry.date].images[0].format, "avif");
  await db.exec("delete from storage.objects where name not like 'staging/%'");
  assert.equal(await scalar("(select count(*) from storage.objects)"), 4);
  assert.equal(await save(entry), false);
  const saved = await snapshot();
  assert.equal(saved.assignments[entry.date], "Taipei");
  assert.deepEqual(saved.entries[entry.date].tools, ["Ink"]);
  const ink = saved.entries[entry.date].toolIds[0];
  await manage(camera, "rename", "Photography");
  assert.deepEqual((await snapshot()).entries[old.date].tools, [
    "Photography",
    "Watercolor",
  ]);
  await assert.rejects(manage(camera, "rename", " ink "), /duplicate/);
  await manage(ink, "up");
  assert.equal((await snapshot()).catalog.at(-1).id, camera);
  await manage(ink, "down");
  await manage(ink, "retire");
  const updated = {
    ...entry,
    revision: randomUUID(),
    tools: [{ id: ink }, { id: camera }],
    prompt: "Edited",
  };
  assert.equal(await save(updated, entry.revision), true);
  assert.equal(
    await save({ ...entry, tools: [{ name: "Unexpected" }] }, entry.revision),
    false,
  );
  const edited = await snapshot();
  assert.equal(edited.catalog.at(-1).active, false);
  assert.equal(edited.catalog.length, 7);
  assert.equal(edited.assignments[entry.date], "Edited");
  assert.deepEqual(edited.entries[entry.date].tools, ["Ink", "Photography"]);
  await assert.rejects(
    save(
      {
        ...updated,
        revision: randomUUID(),
        tools: [{ name: "Ink" }, { id: ink }],
      },
      updated.revision,
    ),
    /duplicate/,
  );
  assert.equal((await snapshot()).catalog.at(-1).active, false);
  assert.equal(
    await save(
      { ...entry, revision: randomUUID(), tools: [{ name: " INK " }] },
      updated.revision,
    ),
    true,
  );
  assert.deepEqual((await snapshot()).catalog.at(-1), {
    id: ink,
    name: "Ink",
    active: true,
  });
  await db.exec("reset role");
  await today("2028-01-01");
  await db.exec("set role authenticated");
  assert.equal(Object.keys((await snapshot()).assignments).length, 369);
  const gap = {
    ...entry,
    date: "2028-01-01",
    tools: [],
    images: [{ id: randomUUID(), name: "gap.jpg" }],
  };
  await assert.rejects(save(gap), /Missing image/);
  assert.equal((await snapshot()).assignments[gap.date], undefined);
  await db.exec(
    `insert into storage.objects values ('drawn-today','${gap.images[0].id}.webp')`,
  );
  assert.equal(await save(gap), true);
  await db.exec("set role anon");
  assert.equal((await snapshot()).assignments[gap.date], gap.prompt);
  assert.equal(await scalar("(select count(*) from storage.objects)"), 4);
  await db.exec(
    "reset role; delete from auth.sessions; set role authenticated",
  );
  assert.equal((await snapshot()).signedIn, false);
  await assert.rejects(save(entry, updated.revision));
  await assert.rejects(manage(ink, "retire"));
  await assert.rejects(move(first));
});

test("mixed galleries preserve format and protect only published paths", async (t) => {
  const { db, migrate, owner, session } = await database(t);
  await migrate("202612290004_catalog");
  await migrate("202612290005_avif");
  await migrate("202701010011_link_previews");
  const webp = randomUUID();
  const avif = randomUUID();
  await db.exec(`
    insert into drawn.owner(user_id) values ('${owner}');
    set role authenticated;
    set test.uid='${owner}';
    set test.session='${session}';
    insert into storage.objects values
      ('drawn-today','${webp}.webp'),
      ('drawn-today','${avif}.avif'),
      ('drawn-today','${webp}.avif'),
      ('drawn-today','${webp}.jpg'),
      ('drawn-today','${avif}.jpg'),
      ('drawn-today','staging/test');
  `);
  const entry = {
    date: "2026-12-29",
    revision: randomUUID(),
    prompt: "Mixed",
    tools: [],
    images: [
      { id: webp, name: "legacy.jpg", format: "webp" },
      { id: avif, name: "new.png", format: "avif" },
    ],
  };
  const save = async (expected = null) =>
    db.query("select public.save_journal_entry($1,$2) as saved", [
      JSON.stringify(entry),
      expected,
    ]);
  assert.ok((await save()).rows[0].saved);
  const previous = entry.revision;
  entry.revision = randomUUID();
  entry.images.reverse();
  assert.ok((await save(previous)).rows[0].saved);
  await db.exec("set role anon");
  const snapshot = (await db.query("select public.journal_snapshot() as snap"))
    .rows[0].snap;
  assert.deepEqual(snapshot.entries[entry.date].images, entry.images);
  const paths = async () =>
    (await db.query("select name from storage.objects")).rows
      .map((r) => r.name)
      .sort();
  assert.deepEqual(await paths(), [webp + ".webp", avif + ".avif", avif + ".jpg"].sort());
  await db.exec("set role authenticated; delete from storage.objects");
  assert.deepEqual(await paths(), [webp + ".webp", avif + ".avif", avif + ".jpg"].sort());
});

test("duplicate scheduled wording aborts the migration without losing the old schema", async (t) => {
  const { db, migrate } = await database(t);
  await db.exec("update public.prompts set subject=' DRAW A PAIR ' where id=3");
  await assert.rejects(
    migrate("202612290004_catalog"),
    /Duplicate scheduled prompt/,
  );
  await db.exec("rollback");
  assert.equal(
    (await db.query("select * from public.daily_prompts")).rows.length,
    2,
  );
});
