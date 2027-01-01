import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database } from "./database.mjs";

async function history(t) {
  const { db, owner, session, migrate, today } = await database(t);
  await migrate("202612290004_catalog");
  await migrate("202612290005_avif");
  const old = randomUUID();
  await db.exec(`
    insert into drawn.owner(user_id) values ('${owner}');
    update public.prompts set subject='taipei' where day='2026-12-28';
    insert into public.prompts values ('2026-12-27','Legacy caption');
    insert into public.entries values ('2026-12-28','${old}'), ('2026-12-27',gen_random_uuid());
  `);
  await migrate("202612290006_history");
  await migrate("202612290007_move_tool");
  await migrate("202612300008_prompt_day");
  await migrate("202612300009_move_entry");
  const ownerRole = async () =>
    db.exec(
      `set role authenticated;set test.uid='${owner}';set test.session='${session}'`,
    );
  await ownerRole();
  const query = async (sql, params) =>
    (await db.query("select " + sql + " as v", params)).rows[0].v;
  const snapshot = () => query("public.journal_snapshot()");
  const save = (payload, revision = null) =>
    query("public.save_journal_entry($1,$2)", [
      JSON.stringify(payload),
      revision,
    ]);
  const restore = (payload) =>
    query("public.import_journal_entry($1)", [JSON.stringify(payload)]);
  const photo = async () => {
    const id = randomUUID();
    await db.query("insert into storage.objects values ('drawn-today',$1)", [
      id + ".avif",
    ]);
    return { id, format: "avif", name: "Art.png" };
  };
  const entry = {
    date: "2026-12-29",
    prompt: "Forged wording",
    expectedAssignment: "Draw a pair",
    promptUsage: "followed",
    revision: randomUUID(),
    tools: [],
    images: [await photo()],
    createdAt: "1990-01-01T01:02:03Z",
    updatedAt: "1991-01-01T01:02:03Z",
  };
  return { db, migrate, old, ownerRole, today, save, restore, snapshot, entry, photo };
}

test("migration preserves captions, verified assignments and unknown legacy times", async (t) => {
  const { db, old, snapshot, save, entry } = await history(t);
  const snap = await snapshot();
  const taipei = snap.entries["2026-12-28"];
  assert.equal(taipei.revision, old);
  assert.equal(taipei.assignedPrompt, "Draw something with wings");
  assert.equal(snap.assignments[taipei.date], taipei.assignedPrompt);
  assert.equal(taipei.customSubject, "taipei");
  assert.equal(taipei.followedPrompt, false);
  assert.equal(taipei.createdAt, null);
  assert.equal(taipei.updatedAt, null);
  const legacy = snap.entries["2026-12-27"];
  assert.equal(legacy.promptUsage, "unknown");
  assert.equal(legacy.followedPrompt, null);
  assert.equal(legacy.prompt, "Legacy caption");
  assert.equal(legacy.assignedPrompt, null);
  assert.ok(
    await save(
      {
        ...entry,
        date: legacy.date,
        promptUsage: "unknown",
        prompt: legacy.prompt,
      },
      legacy.revision,
    ),
  );
  const edited = (await snapshot()).entries[legacy.date];
  assert.equal(edited.createdAt, null);
  assert.ok(edited.updatedAt);
  assert.equal(edited.promptUsage, "unknown");
  await db.exec("reset role");
  await assert.rejects(
    db.exec(
      "update public.entries set prompt_usage='followed' where day='2026-12-28'",
    ),
    /valid_usage/,
  );
});

test("published prompts are protected across edits and Singapore midnight", async (t) => {
  const { db, snapshot, entry, save, today, ownerRole, photo } =
    await history(t);
  assert.equal(await save({ ...entry, expectedAssignment: "Stale" }), false);
  await assert.rejects(save({ ...entry, promptUsage: "unknown" }));
  assert.equal((await snapshot()).entries[entry.date], undefined);
  assert.ok(await save(entry));
  const first = (await snapshot()).entries[entry.date];
  assert.equal(first.prompt, "Draw a pair");
  assert.equal(first.followedPrompt, true);
  assert.equal(first.customSubject, null);
  assert.equal(first.createdAt, first.updatedAt);
  assert.notEqual(first.createdAt, entry.createdAt);
  assert.match(first.createdAt, /\+00:00$/);
  await db.exec("reset role");
  await assert.rejects(
    db.exec(
      "update public.prompts set subject='Changed' where day='2026-12-29'",
    ),
    /Cannot change a published prompt/,
  );
  await assert.rejects(
    db.exec(
      "update public.prompts set day='2026-12-25' where day='2026-12-29'",
    ),
    /entries_prompt_day_fkey/,
  );
  await today("2026-12-30");
  await ownerRole();
  const edit = { ...entry, revision: randomUUID(), tools: [{ name: "Pen" }] };
  assert.ok(await save(edit, first.revision));
  const second = (await snapshot()).entries[entry.date];
  assert.equal(second.date, entry.date);
  assert.equal(second.prompt, first.prompt);
  assert.equal(second.promptUsage, "followed");
  assert.equal(second.createdAt, first.createdAt);
  assert.ok(Date.parse(second.updatedAt) > Date.parse(first.updatedAt));
  await db.query("select public.manage_tool($1,'rename','Ink')", [
    second.toolIds[0],
  ]);
  assert.equal(await save(entry, first.revision), false);
  await assert.rejects(
    save(
      { ...entry, images: [{ id: randomUUID(), name: "absent" }] },
      second.revision,
    ),
    /Missing image/,
  );
  const same = (await snapshot()).entries[entry.date];
  assert.equal(same.updatedAt, second.updatedAt);
  assert.equal(same.createdAt, first.createdAt);
  assert.equal(same.revision, second.revision);
  const imageOnly = {
    ...edit,
    revision: randomUUID(),
    images: [await photo()],
    tools: [{ id: second.toolIds[0] }],
  };
  assert.ok(await save(imageOnly, second.revision));
  const third = (await snapshot()).entries[entry.date];
  assert.ok(Date.parse(third.updatedAt) > Date.parse(second.updatedAt));
  assert.equal(third.createdAt, first.createdAt);
  assert.equal(third.followedPrompt, true);
  assert.ok(
    await save(
      { ...entry, promptUsage: "custom", prompt: first.prompt },
      third.revision,
    ),
  );
  const custom = (await snapshot()).entries[entry.date];
  assert.equal(custom.prompt, custom.assignedPrompt);
  assert.equal(custom.followedPrompt, false);
  await db.exec("reset role");
  await assert.rejects(
    db.exec("delete from public.prompts where day='2026-12-29'"),
    /entries_prompt_day_fkey/,
  );
  await assert.rejects(
    db.exec(
      "update public.entries set prompt_day=null, prompt_usage='unassigned' where day='2026-12-29'",
    ),
    /Cannot change the original prompt link/,
  );
  await ownerRole();
  assert.ok(await save({ ...entry, revision: randomUUID() }, custom.revision));
  const final = (await snapshot()).entries[entry.date];
  assert.equal(final.followedPrompt, true);
  assert.equal(final.prompt, first.prompt);
  assert.equal(final.createdAt, first.createdAt);
});

test("missing assignments stay unassigned and recovery preserves precise known timestamps", async (t) => {
  const { db, snapshot, entry, save, restore, ownerRole, photo, today } =
    await history(t);
  const gap = {
    ...entry,
    date: "2026-12-26",
    expectedAssignment: null,
    promptUsage: "unassigned",
    prompt: "  My cat  ",
  };
  assert.equal(await save(gap), false);
  assert.equal((await snapshot()).entries[gap.date], undefined);
  await db.exec("reset role");
  await today(gap.date);
  await ownerRole();
  assert.ok(await save(gap));
  assert.equal((await snapshot()).assignments[gap.date], undefined);
  await db.exec(
    "reset role;insert into public.prompts values ('2026-12-26','Late arrival')",
  );
  await assert.rejects(
    db.exec(
      "update public.entries set prompt_day=day, prompt_usage='custom' where day='2026-12-26'",
    ),
    /Cannot change the original prompt link/,
  );
  await today(entry.date);
  await ownerRole();
  assert.ok(await save({ ...gap, revision: randomUUID() }, gap.revision));
  const current = (await snapshot()).entries[gap.date];
  assert.equal(current.prompt, "My cat");
  assert.equal(current.assignedPrompt, null);
  assert.equal(current.followedPrompt, null);
  assert.equal(current.promptUsage, "unassigned");
  const file = {
    ...entry,
    date: "2026-12-25",
    createdAt: "2026-12-25T15:59:59.123456Z",
    updatedAt: "2026-12-25T16:00:01.123456Z",
    images: [await photo()],
  };
  await db.exec("set role anon");
  await assert.rejects(restore(file), /permission denied/);
  await ownerRole();
  assert.ok(await restore(file));
  assert.equal(await restore(file), false);
  const restored = (await snapshot()).entries[file.date];
  assert.equal(restored.createdAt, file.createdAt.replace("Z", "+00:00"));
  assert.equal(restored.updatedAt, file.updatedAt.replace("Z", "+00:00"));
  assert.equal(restored.promptUsage, "unknown");
  assert.equal(restored.followedPrompt, null);
});

test("prompt links require a matching day and leave unused prompts editable", async (t) => {
  const { db, snapshot, entry, save, ownerRole } = await history(t);
  await db.exec("reset role");
  const links = await db.query(
    "select day::text, prompt_day::text from public.entries order by day",
  );
  assert.deepEqual(links.rows, [
    { day: "2026-12-27", prompt_day: null },
    { day: "2026-12-28", prompt_day: "2026-12-28" },
  ]);
  await assert.rejects(
    db.query("select assigned_prompt from public.entries"),
    /does not exist/,
  );
  await assert.rejects(
    db.exec(`insert into public.entries(day,revision,prompt_day,prompt_usage)
             values ('2026-12-29',gen_random_uuid(),'2026-12-28','followed')`),
    /same_prompt_day/,
  );
  await assert.rejects(
    db.exec(`insert into public.entries(day,revision,prompt_day,prompt_usage)
             values ('2026-12-26',gen_random_uuid(),'2026-12-26','followed')`),
    /entries_prompt_day_fkey/,
  );
  await db.exec(`
    update public.prompts set subject='New idea' where day='2026-12-29';
    delete from public.prompts where day='2026-12-30';
  `);
  await ownerRole();
  assert.equal(await save(entry), false);
  assert.ok(
    await save({
      ...entry,
      expectedAssignment: "New idea",
      promptUsage: "custom",
      prompt: "Clouds",
    }),
  );
  const saved = (await snapshot()).entries[entry.date];
  assert.equal(saved.assignedPrompt, "New idea");
  assert.equal(saved.prompt, "Clouds");
});

test("prompt link migration rolls back on changed or missing assignments", async (t) => {
  const { db, migrate } = await database(t);
  await migrate("202612290004_catalog");
  await migrate("202612290005_avif");
  await migrate("202612290006_history");
  await migrate("202612290007_move_tool");
  await db.exec(`
    insert into public.entries(day,revision,assigned_prompt,prompt_usage)
    values ('2026-12-29',gen_random_uuid(),'Original','followed');
  `);
  for (const change of [
    "update public.prompts set subject='Changed' where day='2026-12-29'",
    "delete from public.prompts where day='2026-12-29'",
  ]) {
    await db.exec(change);
    await assert.rejects(
      migrate("202612300008_prompt_day"),
      /Missing or changed prompt for 2026-12-29/,
    );
    await db.exec("rollback");
    const { rows } = await db.query(
      "select assigned_prompt from public.entries",
    );
    assert.equal(rows[0].assigned_prompt, "Original");
  }
  await db.exec("insert into public.prompts values ('2026-12-29','Original')");
  const before = await db.query("select public.journal_snapshot() as journal");
  await migrate("202612300008_prompt_day");
  const after = await db.query("select public.journal_snapshot() as journal");
  assert.deepEqual(after.rows, before.rows);
});

test("moving a check-in is atomic and uses the destination schedule", async (t) => {
  const { db, entry, save, photo, snapshot, ownerRole } = await history(t);
  const images = [...entry.images, await photo()];
  assert.ok(
    await save({
      ...entry,
      images,
      tools: [{ name: "Ink" }, { name: "Chalk" }],
    }),
  );
  const before = await snapshot();
  const original = before.entries[entry.date];
  const move = {
    ...entry,
    sourceDate: entry.date,
    date: "2026-12-26",
    expectedAssignment: null,
    promptUsage: "unassigned",
    prompt: original.prompt,
    revision: randomUUID(),
    tools: original.toolIds.map((id) => ({ id })),
    images,
  };
  await db.exec("set role anon");
  await assert.rejects(save(move, original.revision), /permission denied/);
  await ownerRole();
  assert.equal(await save(move), false);
  assert.equal(await save(move, randomUUID()), false);
  assert.equal(
    await save({ ...move, date: "2026-12-28" }, original.revision),
    false,
  );
  assert.equal(
    await save({ ...move, expectedAssignment: "Stale" }, original.revision),
    false,
  );
  await assert.rejects(
    save({ ...move, date: "2026-12-30" }, original.revision),
    /Invalid entry/,
  );
  await assert.rejects(
    save(
      {
        ...move,
        tools: [{ name: "Should roll back" }],
        images: [{ ...images[0], id: randomUUID() }],
      },
      original.revision,
    ),
    /Missing image/,
  );
  assert.deepEqual(await snapshot(), before);

  assert.ok(await save(move, original.revision));
  const after = await snapshot();
  const moved = after.entries[move.date];
  assert.equal(after.entries[entry.date], undefined);
  assert.deepEqual(after.assignments, before.assignments);
  assert.deepEqual(moved.images, original.images);
  assert.deepEqual(moved.toolIds, original.toolIds);
  assert.equal(moved.createdAt, original.createdAt);
  assert.notEqual(moved.updatedAt, original.updatedAt);
  assert.equal(moved.revision, move.revision);
  assert.equal(moved.prompt, original.prompt);
  assert.equal(moved.assignedPrompt, null);
  assert.equal(moved.promptUsage, "unassigned");
  assert.equal(moved.followedPrompt, null);
  assert.equal(await save(move, original.revision), false);

  const back = {
    ...move,
    sourceDate: move.date,
    date: entry.date,
    revision: randomUUID(),
    expectedAssignment: entry.expectedAssignment,
    promptUsage: "followed",
    prompt: "Ignored",
  };
  assert.equal(
    await save({ ...back, expectedAssignment: null }, moved.revision),
    false,
  );
  assert.ok(await save(back, moved.revision));
  const restored = (await snapshot()).entries[entry.date];
  assert.equal(restored.assignedPrompt, original.assignedPrompt);
  assert.equal(restored.prompt, original.prompt);
  assert.equal(restored.followedPrompt, true);
  assert.equal(restored.createdAt, original.createdAt);
  assert.deepEqual(restored.images, original.images);
  assert.deepEqual(restored.toolIds, original.toolIds);
});

test("moving a legacy check-in preserves its unknown publication time", async (t) => {
  const { entry, snapshot, save } = await history(t);
  const legacy = (await snapshot()).entries["2026-12-27"];
  const move = {
    ...entry,
    sourceDate: legacy.date,
    prompt: legacy.prompt,
    promptUsage: "custom",
  };
  assert.ok(await save(move, legacy.revision));
  const moved = (await snapshot()).entries[entry.date];
  assert.equal(moved.createdAt, null);
  assert.ok(moved.updatedAt);
  assert.equal(moved.prompt, legacy.prompt);
  assert.equal(moved.assignedPrompt, entry.expectedAssignment);
  assert.equal(moved.followedPrompt, false);
});

test("privacy migration drops existing filenames from both public reads and preserves gallery IDs", async t => {
  const {db,migrate,save,entry,snapshot}=await history(t);
  assert.ok(await save(entry));
  assert.equal((await snapshot()).entries[entry.date].images[0].name,"Art.png");
  await db.exec("reset role");
  await migrate("202612300010_journal_view");
  await migrate("202701010011_link_previews");
  await migrate("202701020012_upload_privacy");
  await db.exec("set role anon");
  const view=(await db.query("select public.journal_view('day',1,$1,null) v",[entry.date])).rows[0].v;
  const {id,format}=entry.images[0];
  for(const data of [view,await snapshot()]) assert.deepEqual(data.entries[entry.date].images,[{id,format}]);
  await assert.rejects(db.query("select name from public.entry_images"),/does not exist/);
});
