import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import sharp from "sharp";
import { prepare } from "../public/prepare-image.mjs";
import { cleanup } from "../supabase/functions/clean-staging/index.mjs";
import { database } from "./database.mjs";
import { readFileSync } from "node:fs";

for (const format of ["jpeg", "png", "webp"]) {
  test(
    format +
      " removes personal metadata and preserves pixels, orientation and color",
    async () => {
      const input = await sharp("images/logo_calendar_painted_circle.jpg")
        .resize(73, 41, { fit: "fill" })
        .withMetadata({ orientation: 6 })
        .withExifMerge({
          IFD0: { Artist: "PRIVATE" },
          IFD3: { GPSLatitudeRef: "N", GPSLatitude: "1/1 2/1 3/1" },
        })
        .withXmp('<x:xmpmeta xmlns:x="adobe:ns:meta/">PRIVATE</x:xmpmeta>')
        .toFormat(format, { progressive: true })
        .toBuffer();
      const before = await sharp(input).metadata();
      assert.ok(before.exif && before.icc && before.xmp);
      const { blob, orientation } = prepare(
        Uint8Array.from(input).buffer,
        "image/" + format,
      );
      const output = Buffer.from(await blob.arrayBuffer());
      const after = await sharp(output).metadata();
      assert.equal(orientation, 6);
      assert.equal(output.includes("PRIVATE"), false);
      for (const field of ["exif", "xmp", "iptc", "comments"])
        assert.equal(after[field], undefined);
      assert.deepEqual(after.icc, before.icc);
      assert.deepEqual(
        await sharp(input).raw().toBuffer(),
        await sharp(output).raw().toBuffer(),
      );
      assert.throws(() =>
        prepare(Uint8Array.from(input.subarray(0, -5)).buffer, blob.type),
      );
      assert.throws(() => prepare(Uint8Array.from(input).buffer, "image/gif"));
    },
  );
}

test("cleanup consumes a short-lived ticket and limits deletion to expired staging uploads", async (t) => {
  const { db } = await database(t);
  const sql = readFileSync("supabase/cleanup.sql", "utf8");
  await db.exec(
    "create role service_role; alter table storage.objects add created_at timestamptz, add updated_at timestamptz;",
  );
  await db.exec(
    sql.slice(
      sql.indexOf("create table"),
      sql.indexOf("create function drawn.request_cleanup"),
    ),
  );
  const ticket = randomUUID();
  const id = randomUUID();
  const path = "staging/" + id;
  await db.exec(`insert into drawn.cleanup_ticket(token,expires_at) values ('${ticket}',now()-interval '1 minute');
 insert into storage.objects values
 ('drawn-today','${path}',now()-interval '25 hours',null),
 ('drawn-today','staging/${randomUUID()}',now()-interval '25 hours',now()),
 ('drawn-today','staging/${randomUUID()}',now(),null),
 ('other','${path}',now()-interval '25 hours',null),
 ('drawn-today','${id}.avif',now()-interval '25 hours',null),
 ('drawn-today','staging/other',now()-interval '25 hours',null);`);
  const claim = async (key) =>
    (await db.query("select public.claim_expired_uploads($1) as paths", [key]))
      .rows[0].paths;
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    await assert.rejects(claim(ticket), /permission denied/);
    await db.exec("reset role");
  }
  assert.equal(await claim(ticket), null);
  await db.exec(
    "update drawn.cleanup_ticket set expires_at=now()+interval '5 minutes'; set role service_role",
  );
  const deleted = [];
  const invoke = (key) =>
    cleanup(
      new Request("https://example.org", {
        method: "POST",
        headers: { "x-cleanup-ticket": key },
      }),
      "https://example.org",
      "test",
      async (url, opts) => {
        const body = JSON.parse(opts.body);
        if (opts.method === "POST")
          return Response.json(await claim(body.ticket));
        assert.equal(url, "https://example.org/storage/v1/object/drawn-today");
        assert.equal(opts.method, "DELETE");
        deleted.push(...body.prefixes);
        return Response.json([]);
      },
    );
  assert.equal((await invoke("invalid")).status, 401);
  assert.equal((await invoke(randomUUID())).status, 403);
  assert.equal((await invoke(ticket)).status, 200);
  assert.equal((await invoke(ticket)).status, 403);
  assert.deepEqual(deleted, [path]);
});
