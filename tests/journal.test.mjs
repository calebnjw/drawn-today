import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { journalBackend } from "./journal-backend.mjs";
import { once } from "node:events";
import { crc32 } from "node:zlib";

async function startJournal(t, env) {
  const child = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "0"],
    { env, stdio: ["ignore", "pipe", "inherit"] },
  );
  t.after(async () => {
    if (child.exitCode === null) {
      const exit = once(child, "exit");
      child.kill();
      await exit;
    }
  });
  let logs = "";
  for await (const line of child.stdout.iterator({
    destroyOnReturn: false,
  })) {
    logs += line;
    if (logs.includes("Ready in")) break;
  }
  const origin = logs.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(origin, logs);
  const url = origin + "/api/journal";
  const send = (endpoint, body, cookie = "") =>
    fetch(endpoint, {
      method: "POST",
      headers: { origin, cookie, "x-journal": "1" },
      body,
    });
  const post = (body, cookie, query = "") => send(url + query, body, cookie);
  const signIn = (body) => send(origin + "/api/login", body);
  return { origin, url, post, signIn };
}

test("browsers renew independently across page loads, polling and logout", async (t) => {
  const { env, email, password } = await journalBackend(t);
  const { origin, url, signIn, post } = await startJournal(t, env);
  const login = () => signIn(new URLSearchParams({ email, password }));
  const get = (cookie, path = url) => fetch(path, { headers: { cookie } });
  const cookies = (res) => res.headers.getSetCookie();
  const renewal = (res) => {
    const value = cookies(res).find((v) => v.startsWith("drawn-refresh="));
    assert.match(value, /HttpOnly/i);
    assert.match(value, /Max-Age=2592000/i);
    return value.split(";")[0];
  };
  const first = await login();
  const second = await login();
  const both = cookies(first).map((v) => v.split(";")[0]).join("; ");
  assert.equal((await get(both)).headers.get("set-cookie"), null);

  // Omit the expired access cookie as the browser would.
  const page = await get(renewal(first), origin + "/profile");
  assert.match(await page.text(), /Submissions/);
  assert.notEqual(renewal(page), renewal(first));
  const poll = await get(renewal(page));
  assert.equal((await poll.json()).signedIn, true);
  assert.notEqual(renewal(poll), renewal(page));

  const unchanged = await fetch(url, {
    headers: {
      cookie: renewal(poll),
      "If-None-Match": poll.headers.get("etag"),
    },
  });
  assert.equal(unchanged.status, 304);
  const logout = await post(
    new URLSearchParams({ action: "logout" }),
    renewal(unchanged),
  );
  assert.equal(logout.status, 200);
  assert.equal(cookies(logout).length, 2);
  for (const value of cookies(logout)) assert.match(value, /^drawn-(owner|refresh)=;/);
  assert.equal((await (await get(both)).json()).signedIn, false);
  assert.equal((await (await get(renewal(second))).json()).signedIn, true);

  const invalid = await get("drawn-refresh=invalid");
  assert.equal((await invalid.json()).signedIn, false);
  assert.equal(cookies(invalid).length, 2);
  const busy = await get("drawn-refresh=busy");
  assert.equal(busy.status, 503);
  assert.equal(busy.headers.get("set-cookie"), null);
});

test("Profile pages share totals and the calendar loads only nearby captions", async (t) => {
  const { env, email, password, db, files } = await journalBackend(t);
  await db.exec(`
    insert into public.prompts(day, subject)
      select drawn.today() - n, 'Sketch ' || n from generate_series(2,39) n;
    insert into public.entries(day,revision,prompt_usage,prompt_day,custom_subject)
      select drawn.today() - n, gen_random_uuid(),
        case when n < 30 then 'followed' when n < 40 then 'custom' else 'unassigned' end,
        case when n < 40 then drawn.today() - n end,
        case when n >= 30 then 'My sketch ' || n end
      from generate_series(0,44) n;
    insert into public.entry_images(day,id,position)
      select day, gen_random_uuid(), 0 from public.entries;
    insert into storage.objects(bucket_id, name)
      select 'drawn-today', id::text || '.' || format from public.entry_images;
  `);
  const { origin, url, signIn, post } = await startJournal(t, env);
  const login = await signIn(new URLSearchParams({ email, password }));
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const read = async (query, token = cookie) =>
    (await fetch(url + query, { headers: { cookie: token } })).json();
  const dates = Array.from({ length: 45 }, (_, n) =>
    new Date(Date.UTC(2026, 11, 29 - n)).toISOString().slice(0, 10),
  );
  for (const page of [1, 2, 3]) {
    const data = await read("?page=" + page);
    assert.deepEqual(data.profile, {
      page,
      pages: 3,
      total: 45,
      eligible: 40,
      followed: 30,
    });
    assert.deepEqual(data.occupied, dates);
    assert.deepEqual(
      Object.keys(data.entries).sort().reverse(),
      dates.slice((page - 1) * 20, page * 20),
    );
  }
  assert.equal((await read("?page=999")).profile.page, 3);
  const anonymous = await read("?page=1", "");
  assert.equal(anonymous.profile, null);
  assert.deepEqual(anonymous.entries, {});
  assert.deepEqual(anonymous.occupied, []);

  const day = await read("?date=" + dates[30], "");
  assert.deepEqual(Object.keys(day.entries), [dates[30]]);
  assert.equal(day.calendar[dates[31]], "My sketch 31");
  assert.equal(day.assignments[dates[31]], "Sketch 31");
  assert.deepEqual(
    Object.keys(day.calendar).sort().reverse(),
    dates.slice(24, 37),
  );
  assert.deepEqual(
    Object.keys(day.assignments).sort().reverse(),
    dates.slice(24, 37),
  );
  const html = await (
    await fetch(origin + "/profile?page=2", { headers: { cookie } })
  ).text();
  assert.equal(html.match(/<article /g)?.length, 20);
  const cardHeaders = html.match(/<header class="index-card-actions">.*?<\/header>/gs);
  assert.equal(cardHeaders?.length, 20);
  for (const header of cardHeaders) {
    assert.match(header, /<a [^>]*><time [^>]*>.*?<\/time>.*?<\/a>/s);
    assert.match(header, /Edit<\/button>/);
  }
  const actions = html.match(/<div class="actions">(.*?)<\/div>/s)?.[1];
  assert.ok(actions);
  assert.match(actions, /Return to Daily Check-in<\/a>/);
  assert.match(actions, /Sign out<\/button>/);
  // Only the first cover has a requestable URL before viewport observation.
  const thumbnails = html.match(/<img [^>]*%2Fapi%2Fimages%2F[^>]*>/g);
  assert.equal(thumbnails?.length, 1);
  assert.match(thumbnails[0], /loading="eager"/);
  assert.match(thumbnails[0], /w=256&amp;q=75 1x/);
  assert.match(thumbnails[0], /w=384&amp;q=75 2x/);
  assert.match(html, /href="\/profile#submissions"/);
  assert.match(html, /href="\/profile\?page=3#submissions"/);
  assert.match(html, /75% \(30 of 40\)/);

  const entry = day.entries[dates[30]];
  const cover = entry.images[0].id;
  const previewURL = origin + "/api/previews/" + cover + ".jpg";
  assert.deepEqual(
    Buffer.from(await (await fetch(previewURL)).arrayBuffer()),
    readFileSync("public/share.jpg"),
  );
  files.set(cover + ".webp", {
    type: "image/webp",
    bytes: await sharp("images/logo_calendar_painted_circle.jpg").webp().toBuffer(),
  });
  const edit = new URLSearchParams({
    date: entry.date,
    revision: entry.revision,
    images: entry.images[0].id,
    promptUsage: "followed",
  });
  const updated = await post(edit, cookie, "?page=2");
  assert.equal(updated.status, 200);
  assert.equal(files.get(cover + ".jpg")?.type, "image/jpeg");
  const result = await updated.json();
  assert.equal(result.profile.page, 2);
  assert.equal(result.profile.followed, 31);
  assert.equal(result.entries[entry.date].prompt, "Sketch 30");
  assert.equal(Object.keys(result.entries).length, 20);

  edit.set("sourceDate", entry.date);
  edit.set("date", dates[42]);
  edit.set("revision", result.entries[entry.date].revision);
  const conflict = await post(edit, cookie, "?page=2");
  assert.equal(conflict.status, 409);
  assert.match((await conflict.json()).error, /already has a check-in/);
});

for (const legacyTools of [false, true]) {
  test(`new archives go last with ${legacyTools ? "legacy" : "atomic"} tool moves`, async (t) => {
    const { env, email, password } = await journalBackend(t, { legacyTools });
    const { url, post, signIn } = await startJournal(t, env);
    const login = await signIn(new URLSearchParams({ email, password }));
    const cookie = login.headers.get("set-cookie").split(";")[0];
    const catalog = async () => (await (await fetch(url)).json()).catalog;
    const [first, second, ...others] = await catalog();
    const change = (id, operation, target = "") =>
      post(
        new URLSearchParams({ action: "tool", id, operation, target }),
        cookie,
      );
    assert.equal((await change(second.id, "retire")).status, 200);
    assert.equal((await change(first.id, "retire")).status, 200);
    const expected = [
      ...others,
      { ...second, active: false },
      { ...first, active: false },
    ];
    assert.deepEqual(await catalog(), expected);
    assert.equal((await change(others[0].id, "move", first.id)).status, 400);
    assert.deepEqual(await catalog(), expected);
    assert.equal((await change(second.id, "restore")).status, 200);
    assert.deepEqual(await catalog(), [
      ...others,
      second,
      { ...first, active: false },
    ]);
  });
}

test(
  "owner-only publishing, concurrent edits and session revocation",
  { timeout: 20000 },
  async (t) => {
    const { env, email, password, db, files } = await journalBackend(t);
    const cache = mkdtempSync(join(tmpdir(), "journal-cache-"));
    t.after(() => rmSync(cache, { recursive: true, force: true }));
    const purgeLog = join(cache, "purges.jsonl");
    writeFileSync(purgeLog, "");
    const { origin, url, post, signIn } = await startJournal(t, {
      ...env,
      TEST_PURGE_LOG: purgeLog,
      NODE_OPTIONS: `${env.NODE_OPTIONS ?? ""} --import=./tests/vercel-cache.mjs`,
    });
    const get = async (query = "") => (await fetch(url + query)).json();
    const page = async (path, cookie = "") => {
      const response = await fetch(origin + path, { headers: { cookie } });
      assert.equal(response.status, 200);
      return response.text();
    };
    const { today, version } = await get();
    await t.test(
      "security headers and per-response script nonces",
      async () => {
        const nonces = new Set();
        for (const path of [
          "/",
          "/profile",
          "/journal/2026-12-28",
          "/profile",
        ]) {
          const response = await fetch(origin + path);
          const headers = response.headers;
          assert.equal(headers.get("x-frame-options"), "DENY");
          assert.equal(headers.get("x-content-type-options"), "nosniff");
          assert.equal(headers.get("referrer-policy"), "no-referrer");
          assert.match(headers.get("permissions-policy"), /camera=\(\)/);
          const csp = headers.get("content-security-policy");
          assert.match(csp, /frame-ancestors 'none'/);
          assert.doesNotMatch(csp, /script-src [^;]*'unsafe-/);
          assert.ok(
            csp.includes(
              env.SUPABASE_URL +
                "/storage/v1/object/upload/sign/drawn-today/staging/",
            ),
          );
          const nonce = csp.match(/'nonce-([^']+)'/)[1];
          assert.ok(!nonces.has(nonce));
          nonces.add(nonce);
          const scripts = [
            ...(await response.text()).matchAll(/<script\b[^>]*>/g),
          ];
          assert.ok(scripts.length > 1);
          for (const [script] of scripts)
            assert.ok(script.includes(`nonce="${nonce}"`), script);
        }
        assert.match(
          (await fetch(url)).headers.get("content-security-policy"),
          /default-src 'none'/,
        );
      },
    );
    await t.test(
      "only the firewall-protected login route accepts credentials",
      async () => {
        const body = new URLSearchParams({ action: "login", email, password });
        const legacy = await post(body);
        assert.equal(legacy.status, 400);
        assert.equal(legacy.headers.get("set-cookie"), null);
        for (const headers of [
          { origin },
          { origin: "https://example.org", "x-journal": "1" },
        ]) {
          const res = await fetch(origin + "/api/login", {
            method: "POST",
            headers,
            body,
          });
          assert.equal(res.status, 403);
        }
        assert.equal((await signIn(new FormData())).status, 400);
        assert.equal(
          (
            await signIn(
              new URLSearchParams({ email, password: "a".repeat(17000) }),
            )
          ).status,
          413,
        );
      },
    );
    await t.test(
      "missing prompts stay empty and scheduled days show the prompt",
      async () => {
        const current = await page("/");
        assert.match(current, /<h1 class="journal-prompt">Draw a pair<\/h1>/);
        assert.match(current, /<p class="index-helper">No check-in on this day<\/p>/);
        const scheduled = await page("/journal/2026-12-28");
        assert.match(scheduled, /Draw something with wings/);
        assert.match(scheduled, /<p class="index-helper">No check-in on this day<\/p>/);
        const past = await page("/journal/2024-02-29");
        assert.match(past, /No check-in on this day/);
        assert.doesNotMatch(past, /text-prompt-mobile/);
        await db.exec("delete from public.prompts where day='2026-12-29'");
        const gap = await page("/");
        assert.match(gap, /No check-in on this day/);
        assertReadOnly(gap);
        await db.exec(
          "insert into public.prompts values ('2026-12-29','Draw a pair')",
        );
      },
    );
    const refresh = (version, cookie = "") =>
      fetch(url, { headers: { "If-None-Match": '"' + version + '"', cookie } });
    function assertReadOnly(html) {
      assert.doesNotMatch(
        html,
        /type="file"|Upload Images|Submit Check-in|Tools and mediums|Drawing subject|I drew something different/,
      );
    }
    function checkJournalFooter(html) {
      const footer = html.match(/<footer\b.*?<\/footer>/s)?.[0];
      assert.ok(footer);
      assert.match(footer, /<span class="text-body-sm tabular-nums">Singapore,/);
      assert.match(footer, /\bindex-touch-row\b/);
      assert.match(footer, /<button[^>]*\bindex-touch-target\b[^>]*>About<\/button>/);
      const about = footer.match(/<div\b[^>]*popover="auto".*?<\/div>/s)?.[0];
      assert.ok(about);
      assert.doesNotMatch(footer.replace(about, ""), /<a\b/);
      assert.ok(about.includes('href="https://calebnjw.com"'));
      assert.ok(about.includes(">calebnjw.com"));
      assert.ok(about.includes('href="https://github.com/calebnjw/drawn-today"'));
      assert.ok(about.includes(">GitHub"));
      const credits = about.match(/<details\b[^>]*>(.*?)<\/details>/s)?.[1];
      assert.ok(credits);
      assert.match(credits, /<summary\b[^>]*>Credits/);
      const handwriting = existsSync("src/app/fonts/Naturalist-Regular.woff2")
        ? "https://typeheist.co/font/naturalist/"
        : "https://fonts.google.com/specimen/Caveat";
      assert.ok(credits.includes(`href="${handwriting}"`));
      for (const font of ["Instrument+Serif", "Instrument+Sans", "Fragment+Mono"]) {
        assert.ok(credits.includes(`href="https://fonts.google.com/specimen/${font}"`));
      }
      assert.ok(credits.includes("by Rodrigo Fuenzalida and Jordan Egstad"));
      assert.ok(credits.includes("by Wei Huang and URW Design Studio"));
      assert.ok(credits.includes('href="https://remixicon.com/"'));
      assert.ok(credits.includes("Google AI"));
    }
    await t.test(
      "initial views render directly at their own URLs",
      async () => {
        const home = await page("/");
        const nav = home.match(/<nav\b[^>]*index-touch-row[^>]*>.*?<\/nav>/s)?.[0];
        assert.ok(nav);
        assert.match(nav, /<a(?=[^>]*href="\/profile")[^>]*\bindex-nav-link\b/);
        assert.match(nav, /<button[^>]*\bindex-nav-link index-theme-toggle\b/);
        assertReadOnly(home);
        const mobile = home.split('aria-label="Three-day navigation"')[1];
        const navigationIcons = mobile.match(
          /<button[^>]+aria-label="(?:Previous day|Next day|Back to today)"[^>]*>/g,
        );
        assert.equal(navigationIcons?.length, 3);
        for (const button of navigationIcons) {
          assert.match(button, /\bw-touch-target\b/);
          assert.match(button, /\bh-12\b/);
        }
        checkJournalFooter(home);
        assert.match(home, /<html[^>]*class="dark"/);
        assert.match(home, /<header[^>]*index-header/);
        const todayButtons = home.match(
          /<button[^>]*aria-label="Back to today"[^>]*>.*?<\/button>/gs,
        );
        assert.equal(todayButtons?.length, 2);
        for (const button of todayButtons) {
          assert.match(button, /\bindex-button-icon\b/);
          assert.match(button, /disabled[^>]*><svg.*<\/svg><\/button>$/s);
        }
        assert.doesNotMatch(home, /data-submitted="true"/);
        assert.match(home, /<img[^>]*srcSet="[^"]*\/_next\/image/i);
        assert.match(home, /journal-brand[^>]*>.*?Drawn Today<\/a>/s);
        assert.equal(home.match(/href="\/"/g)?.length, 1);
        const profile = await page("/profile");
        assert.match(profile, /Sign in to Sketchbook/);
        checkJournalFooter(profile);
        assert.match(profile, /aria-current="page"[^>]*>.*?Profile<\/a>/s);
        assert.match(profile, /<input[^>]*class="index-input/);
        const past = await page("/journal/2020-02-29");
        checkJournalFooter(past);
        assert.match(past, /February 29, 2020/);
        assert.match(past, /No check-in on this day/);
      },
    );
    assert.equal((await refresh(version)).status, 304);
    const entry = new FormData();
    entry.set("date", today);
    entry.set("prompt", "Blue sky");
    entry.set("promptUsage", "custom");
    entry.set("expectedAssignment", "Draw a pair");
    entry.set("revision", "");
    assert.equal((await post(entry)).status, 401);
    const credentials = new URLSearchParams({
      email,
      password: "wrong",
    });
    assert.equal((await signIn(credentials)).status, 401);
    credentials.set("password", password);
    const login = await signIn(credentials);
    assert.equal(login.status, 200);
    assert.equal(login.headers.get("cache-control"), "no-store");
    assert.match(login.headers.get("set-cookie"), /HttpOnly/i);
    const cookie = login.headers.get("set-cookie").split(";")[0];
    await t.test("only the owner can start a check-in or stage an image", async () => {
      const home = await page("/", cookie);
      assert.match(home, /Submit Check-in/);
      assert.match(home, /type="file"/);
      assert.match(home, /Upload Images/);
      assert.match(home, /I drew something different/);
      assert.match(
        home,
        /aria-label="Tools and mediums"[^>]*\boverflow-x-auto\b[^>]*><button[^>]*>.*?Add tool<\/button>/s,
      );
      await db.exec("delete from public.prompts where day='2026-12-29'");
      const gap = await page("/", cookie);
      assert.match(gap, /aria-label="Drawing subject"/);
      assert.doesNotMatch(gap, /I drew something different/);
      await db.exec(
        "insert into public.prompts values ('2026-12-29','Draw a pair')",
      );

      // Keep the session valid while a different account owns the journal.
      const other = randomUUID();
      const owner = (await db.query("select user_id from drawn.owner")).rows[0];
      await db.query("insert into auth.users values ($1)", [other]);
      await db.query("update drawn.owner set user_id = $1", [other]);
      assertReadOnly(await page("/", cookie));
      const stage = new URLSearchParams({ action: "stage" });
      assert.equal((await post(stage, cookie)).status, 401);
      assert.equal((await post(entry, cookie)).status, 401);
      await db.query("update drawn.owner set user_id = $1", [owner.user_id]);
    });
    await t.test(
      "a new session invalidates the anonymous snapshot",
      async () => {
        const response = await refresh(version, cookie);
        assert.equal(response.status, 200);
        const current = await response.json();
        assert.equal(current.signedIn, true);
        assert.equal((await refresh(current.version, cookie)).status, 304);
        assert.match(await page("/profile", cookie), /Submissions/);
        assert.match(await page("/profile"), /Sign in to Sketchbook/);
      },
    );
    await t.test(
      "only the owner can move a tool to another catalog slot",
      async () => {
        const { catalog } = await get();
        const [first, ...rest] = catalog;
        const move = new URLSearchParams({
          action: "tool",
          operation: "move",
          id: first.id,
          target: rest.at(-1).id,
        });
        assert.equal((await post(move)).status, 401);
        const moved = await post(move, cookie);
        assert.equal(moved.status, 200);
        assert.deepEqual((await moved.json()).catalog, [...rest, first]);
        move.set("target", randomUUID());
        assert.equal((await post(move, cookie)).status, 400);
        assert.deepEqual((await get()).catalog, [...rest, first]);
        move.set("target", rest[0].id);
        assert.equal((await post(move, cookie)).status, 200);
        assert.deepEqual((await get()).catalog, catalog);
      },
    );
    assert.equal((await post(entry, cookie)).status, 400);
    const jpeg = readFileSync("images/logo_calendar_painted_circle.jpg");
    const limit = 32 * 1024 * 1024;
    const upload = (bytes) =>
      entry.set(
        "images",
        new Blob([bytes], { type: "image/jpeg" }),
        "sketch.jpg",
      );
    await t.test(
      "rejects non-images even with a JPEG name and MIME type",
      async () => {
        upload("plain text");
        const response = await post(entry, cookie);
        assert.equal(response.status, 400);
        assert.match((await response.json()).error, /Could not read/);
      },
    );
    await t.test(
      "requires nonempty, supported images with matching content",
      async () => {
        for (const [bytes, type] of [
          ["", "image/jpeg"],
          [jpeg, "text/plain"],
          [jpeg, "image/png"],
          [jpeg.subarray(0, jpeg.length / 2), "image/jpeg"],
          [
            '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"/>',
            "image/svg+xml",
          ],
        ]) {
          entry.set("images", new Blob([bytes], { type }), "drawing.jpg");
          assert.equal((await post(entry, cookie)).status, 400, type);
        }
        upload(jpeg);
        entry.append(
          "images",
          new Blob([""], { type: "image/png" }),
          "empty.png",
        );
        assert.equal((await post(entry, cookie)).status, 400);
        assert.deepEqual((await get()).entries, {});
      },
    );
    await t.test(
      "rejects malformed forms and bounds requests without a declared length",
      async () => {
        const send = (body) =>
          fetch(url, {
            method: "POST",
            duplex: "half",
            headers: {
              origin,
              "x-journal": "1",
              "content-type": "multipart/form-data; boundary=test",
            },
            body,
          });
        assert.equal((await send("invalid")).status, 400);
        const chunked = new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(129 * 1024));
            controller.close();
          },
        });
        assert.equal((await send(chunked)).status, 401);
      },
    );
    await t.test("bounds the number of new files before decoding", async () => {
      const small = new Blob([await sharp(jpeg).resize(8).png().toBuffer()], {
        type: "image/png",
      });
      entry.delete("images");
      for (let i = 0; i < 33; i++) entry.append("images", small, "sketch.png");
      const result = await post(entry, cookie);
      assert.equal(result.status, 400);
      assert.match((await result.json()).error, /32 new images/);
    });
    // Pad a decodable JPEG to exercise both sides of the exclusive limit.
    const padded = Buffer.alloc(limit);
    jpeg.copy(padded);
    await t.test("rejects an image exactly 32 MiB in size", async () => {
      upload(padded);
      const response = await post(entry, cookie);
      assert.equal(response.status, 400);
      assert.match((await response.json()).error, /smaller than 32 MiB/);
    });
    await t.test(
      "rejects combined uploads exceeding 64 MiB before saving",
      async () => {
        upload(padded.subarray(0, limit - 1));
        entry.append("images", entry.get("images"));
        entry.append(
          "images",
          new Blob([jpeg], { type: "image/jpeg" }),
          "extra.jpg",
        );
        assert.equal((await post(entry, cookie)).status, 413);
        assert.deepEqual((await get()).entries, {});
      },
    );
    upload(padded.subarray(0, limit - 1));
    entry.set("tools", "new:Camera");
    entry.set("expectedAssignment", "Previous assignment");
    assert.equal((await post(entry, cookie)).status, 409);
    assert.deepEqual((await get()).entries, {});
    entry.set("expectedAssignment", "Draw a pair");
    const saved = await post(entry, cookie);
    assert.equal(saved.status, 200);
    const { revision, images, toolIds } = (await saved.json()).entries[today];
    assert.equal((await get()).assignments[today], "Draw a pair");
    assert.equal((await get()).entries[today].prompt, "Blue sky");
    const card = async (path) => {
      const response = await fetch(origin + path, {
        headers: { "user-agent": "TelegramBot" },
      });
      return (await response.text()).split("</head>")[0];
    };
    const preview = (photo) => origin + "/api/previews/" + photo.id + ".jpg";
    await t.test("Telegram gets a static home card and the published date's JPEG", async () => {
      const home = await card("/");
      assert.ok(home.includes('property="og:image" content="' + origin + '/share.jpg"'));
      const day = await card("/journal/" + today);
      assert.match(day, /property="og:title" content="December 29, 2026 · Drawn Today"/);
      assert.match(day, /property="og:description" content="Blue sky"/);
      assert.match(day, /name="twitter:card" content="summary_large_image"/);
      const url = preview(images[0]);
      assert.ok(day.includes('property="og:image" content="' + url + '"'));
      assert.ok(day.includes('name="twitter:image" content="' + url + '"'));
      const response = await fetch(url);
      assert.equal(response.headers.get("content-type"), "image/jpeg");
      const bytes = Buffer.from(await response.arrayBuffer());
      assert.notDeepEqual(bytes, readFileSync("public/share.jpg"));
      assert.ok(bytes.length < 100_000);
      const info = await sharp(bytes).metadata();
      assert.deepEqual([info.format, info.width, info.height], ["jpeg", 1200, 630]);
      assert.doesNotMatch(await card("/journal/2026-12-28"), /api\/previews/);
    });
    const profile = await page("/profile", cookie);
    assert.doesNotMatch(profile, /aria-label="Submission pages"/);
    assert.match(profile, /Published<\/dt><dd><time [^>]*>/);
    const profileTags = profile.match(
      /<div class="([^"]+)"><span class="[^"]*index-chip-tag\b/,
    );
    assert.ok(profileTags);
    assert.doesNotMatch(profileTags[1], /justify-center/);
    assert.match(profile, /Original prompt · (<!-- -->)?Draw a pair/);
    assert.match(profile, /0% \(0 of 1\)/);
    await t.test("Profile defers the editor and tool list", async () => {
      assert.match(profile, /Manage Tools/);
      assert.match(profile, />Edit<\/button>/);
      assert.doesNotMatch(profile, /aria-label="Reorder |Change check-in date/);

      // Check only the scripts requested on initial load. The editor and
      // drag-and-drop announcements belong in the on-demand chunks.
      const scripts = [
        ...profile.matchAll(/<script\b[^>]* src="(\/_next\/static\/[^"]+\.js)"/g),
      ];
      assert.ok(scripts.length);
      const initial = await Promise.all(scripts.map(([, path]) => page(path)));
      assert.ok(initial.some((js) => js.includes("Submissions")));
      for (const js of initial)
        assert.doesNotMatch(js, /Change check-in date|Move cancelled/);
    });
    const rename = new URLSearchParams({
      action: "tool",
      id: toolIds[0],
      operation: "rename",
      name: "Film",
    });
    assert.equal((await post(rename)).status, 401);
    const changedTool = await post(rename, cookie);
    assert.equal(changedTool.status, 200);
    assert.deepEqual((await changedTool.json()).entries[today].tools, ["Film"]);
    entry.set("tools", "id:" + toolIds[0]);
    assert.match(await page("/profile", cookie), /Manage Tools/);
    await t.test(
      "published drawings refresh the journal and support responsive image requests",
      async () => {
        const changed = await refresh(version);
        assert.equal(changed.status, 200);
        const current = await changed.json();
        assert.equal(current.entries[today].revision, revision);
        assert.equal((await refresh(current.version)).status, 304);
        assert.equal(images[0].format, "avif");
        const imagePath = "/api/images/" + images[0].id + ".avif";
        const source = await fetch(origin + imagePath);
        assert.equal(source.headers.get("content-type"), "image/avif");
        assert.equal(source.headers.get("cache-control"), "private, no-cache");
        const avif = await fetch(
          origin +
            "/_next/image?url=" +
            encodeURIComponent(imagePath) +
            "&w=256&q=75",
          { headers: { accept: "image/avif,image/webp" } },
        );
        assert.equal(avif.headers.get("content-type"), "image/avif");
        assert.match(avif.headers.get("cache-control"), /max-age=14400\b/);
        const repeat = await fetch(avif.url, {
          headers: { accept: "image/avif,image/webp" },
        });
        assert.equal(repeat.headers.get("x-nextjs-cache"), "HIT");
        const info = await sharp(await avif.arrayBuffer()).metadata();
        assert.equal(info.mediaType, "image/avif");
        assert.ok(info.width <= 256);
        const home = await page("/");
        assert.ok(home.includes(encodeURIComponent(imagePath)));
        const figure = home.match(/<figure\b.*?<\/figure>/s)?.[0];
        assert.ok(figure);
        assert.match(figure, /<img\b[^>]*\bindex-frame\b/);
        assert.match(home, /<span\b[^>]*\bindex-chip-tag\b[^>]*>Film<\/span>/);
        assert.match(
          home,
          /<div class="[^"]*justify-center[^"]*"><span class="[^"]*index-chip-tag\b/,
        );
        assert.match(
          figure,
          /<img\b.*?<figcaption><h1[^>]*>Blue sky<\/h1><\/figcaption>/s,
        );
        // Both the weekly and three-day calendars highlight the saved date.
        const markers = home.match(/<span class="calendar-number" data-submitted="true">29<\/span>/g);
        assert.equal(markers?.length, 2);
        assert.match(home, /<img[^>]*srcSet="[^"]*\/_next\/image/i);
        checkJournalFooter(home);
        checkJournalFooter(await page(`/journal/${today}`));
        const thumbnail = await fetch(
          origin +
            "/_next/image?url=" +
            encodeURIComponent(imagePath) +
            "&w=256&q=75",
          { headers: { accept: "image/webp" } },
        );
        assert.equal(thumbnail.status, 200);
        assert.equal(thumbnail.headers.get("content-type"), "image/webp");
        assert.ok((await thumbnail.arrayBuffer()).byteLength > 0);
        assert.equal((await fetch(origin + "/api/images/unknown")).status, 404);
      },
    );
    await t.test(
      "staged upload and cleanup preserve the published image",
      async () => {
        const stage = await post(
          new URLSearchParams({ action: "stage" }),
          cookie,
        );
        const { path, url } = await stage.json();
        const uploaded = await fetch(url, {
          method: "PUT",
          body: jpeg,
          headers: { "Content-Type": "image/jpeg" },
        });
        assert.equal(uploaded.status, 200);
        const edit = new URLSearchParams({
          date: today,
          prompt: "Blue sky",
          promptUsage: "custom",
          revision,
          images: path,
          ["orientation:" + path]: "6",
          tools: "id:" + toolIds[0],
        });
        edit.append("images", images[0].id);
        const result = await post(edit, cookie);
        assert.equal(result.status, 200);
        const published = (await result.json()).entries[today];
        assert.equal(published.images[1].id, images[0].id);
        assert.equal(published.images[0].name, undefined);
        assert.equal(published.images[0].id, path.split("/")[1]);
        assert.ok((await card("/journal/" + today)).includes(preview(published.images[0])));
        assert.deepEqual(
          Buffer.from(await (await fetch(preview(images[0]))).arrayBuffer()),
          readFileSync("public/share.jpg"),
        );
        assert.equal(
          (
            await post(
              new URLSearchParams({ action: "discard", paths: path }),
              cookie,
            )
          ).status,
          200,
        );
        entry.set("revision", published.revision);
      },
    );
    const removedPath =
      "/api/images/" + (await get()).entries[today].images[0].id + ".avif";
    assert.equal((await fetch(origin + removedPath)).status, 200);
    upload(jpeg);
    const stale = new URLSearchParams({
      date: today,
      revision,
      prompt: "Conflict",
      images: images[0].id,
    });
    assert.equal((await post(stale, cookie)).status, 409);
    entry.set("images", images[0].id);

    assert.equal(readFileSync(purgeLog, "utf8"), "");
    entry.set("prompt", "Open sky");
    assert.equal((await post(entry)).status, 401);
    assert.equal((await post(entry, cookie)).status, 200);
    assert.equal((await fetch(origin + removedPath)).status, 404);
    assert.equal((await get()).entries[today].prompt, "Open sky");
    assert.notDeepEqual(
      Buffer.from(await (await fetch(preview(images[0]))).arrayBuffer()),
      readFileSync("public/share.jpg"),
    );
    assert.deepEqual((await get()).entries[today].tools, ["Film"]);
    await t.test(
      "move an existing gallery without uploading it again",
      async () => {
        const original = (await get()).entries[today];
        const key = original.images[0].id + ".jpg";
        const stored = files.get(key);
        assert.ok(stored);
        const date = "2026-12-28";
        const move = new URLSearchParams({
          sourceDate: today,
          date,
          revision: original.revision,
          images: original.images[0].id,
          tools: "id:" + original.toolIds[0],
          promptUsage: "custom",
          prompt: original.prompt,
          expectedAssignment: "Draw something with wings",
        });
        assert.equal((await post(move)).status, 401);
        const backdated = new URLSearchParams(move);
        backdated.delete("sourceDate");
        backdated.set("revision", "");
        const rejected = await post(backdated, cookie);
        assert.equal(rejected.status, 400);
        assert.match((await rejected.json()).error, /Only today/);
        for (const [field, value, status] of [
          ["date", "2026-12-30", 400],
          ["date", "2026-02-30", 400],
          ["sourceDate", "2026-12-25", 409],
          ["revision", randomUUID(), 409],
          ["expectedAssignment", "Stale", 409],
          ["promptUsage", "unassigned", 400],
          ["images", randomUUID(), 400],
        ]) {
          const invalid = new URLSearchParams(move);
          invalid.set(field, value);
          assert.equal((await post(invalid, cookie)).status, status, field);
        }
        assert.deepEqual((await get()).entries[today], original);
        const response = await post(move, cookie);
        assert.equal(response.status, 200);
        const { entries } = await response.json();
        assert.equal(entries[today], undefined);
        assert.equal(entries[date].createdAt, original.createdAt);
        assert.equal(
          entries[date].assignedPrompt,
          move.get("expectedAssignment"),
        );
        assert.equal(entries[date].prompt, original.prompt);
        assert.deepEqual(entries[date].images, original.images);
        assert.deepEqual(entries[date].toolIds, original.toolIds);
        assert.match(await page("/journal/" + date), /Open sky/);
        assertReadOnly(await page("/"));
        assert.match(await page("/", cookie), /Submit Check-in/);
        assert.equal((await post(move, cookie)).status, 409);

        const gap = new URLSearchParams(move);
        gap.set("sourceDate", date);
        gap.set("date", "2026-12-26");
        gap.set("revision", entries[date].revision);
        gap.set("promptUsage", "unassigned");
        gap.set("expectedAssignment", "");
        assert.equal((await post(gap, cookie)).status, 200);
        const moved = (await get("?date=2026-12-26")).entries["2026-12-26"];
        assert.equal(files.get(key), stored);
        assert.deepEqual([...files.keys()].filter((k) => k.endsWith(".jpg")), [key]);
        assert.equal(moved.assignedPrompt, null);
        assert.equal(moved.prompt, original.prompt);
        assert.equal(moved.followedPrompt, null);
        assert.equal(
          (await fetch(origin + "/api/images/" + moved.images[0].id + ".avif"))
            .status,
          200,
        );
      },
    );
    // Moving a check-in must retain cached images that are still linked.
    assert.deepEqual(JSON.parse(readFileSync(purgeLog, "utf8")), {
      paths: [removedPath],
      options: { revalidationDeadlineSeconds: 0 },
    });
    assert.equal(
      (await post(new URLSearchParams({ action: "logout" }), cookie)).status,
      200,
    );
    assertReadOnly(await page("/", cookie));
    assert.equal(
      (await post(new URLSearchParams({ action: "stage" }), cookie)).status,
      401,
    );
    assert.equal((await post(entry, cookie)).status, 401);
  },
);

test("Supabase staging validates the downloaded object before publishing", async (t) => {
  const today = "2026-12-29";
  const jpeg = readFileSync("images/logo_calendar_painted_circle.jpg");
  const path = "staging/" + randomUUID();
  let type = "image/png";
  let bytes = jpeg;
  let storageRequests = 0;
  let downloads = 0;
  const writes = [];
  const storage = createServer(async (req, res) => {
    const route = req.url.split("?")[0];
    res.setHeader("Content-Type", "application/json");
    if (route.startsWith("/storage/")) storageRequests++;
    if (route === "/rest/v1/rpc/journal_view") {
      res.end(
        JSON.stringify({
          today,
          entries: {},
          assignments: {},
          catalog: [],
          signedIn: req.headers.authorization === "Bearer owner",
        }),
      );
    } else if (route === "/storage/v1/object/drawn-today/" + path) {
      downloads++;
      res.setHeader("Content-Type", type);
      res.end(bytes);
    } else if (
      route.startsWith("/storage/v1/object/drawn-today/") &&
      req.method === "POST"
    ) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      writes.push(Buffer.concat(chunks));
      res.end("{}");
    } else if (route === "/rest/v1/rpc/save_journal_entry") {
      res.end("true");
    } else {
      res.writeHead(404);
      res.end("{}");
    }
  });
  storage.listen(0, "127.0.0.1");
  await once(storage, "listening");
  t.after(() => storage.close());
  const { post } = await startJournal(t, {
    ...process.env,
    NODE_ENV: "production",

    SUPABASE_URL: "http://127.0.0.1:" + storage.address().port,
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  });
  const form = new URLSearchParams({
    date: today,
    prompt: "Drawing",
    promptUsage: "unassigned",
    expectedAssignment: "",
    revision: "",
    images: path,
  });
  const cookie = "drawn-owner=owner";
  await t.test("unauthorized uploads never reach Storage", async () => {
    const stage = new URLSearchParams({ action: "stage" });
    const direct = new FormData();
    for (const [key, value] of form) direct.set(key, value);
    direct.set("images", new Blob([jpeg], { type: "image/jpeg" }), "sketch.jpg");
    for (const visitor of ["", "drawn-owner=visitor"]) {
      for (const body of [stage, form, direct])
        assert.equal((await post(body, visitor)).status, 401);
    }
    assert.equal(storageRequests, 0);
  });
  form.append("images", path);
  assert.equal((await post(form, cookie)).status, 400);
  assert.equal(downloads, 0);
  form.set("images", path);
  assert.equal((await post(form, cookie)).status, 400);
  type = "image/jpeg";
  bytes = Buffer.alloc(32 * 1024 * 1024);
  const oversized = await post(form, cookie);
  assert.equal(oversized.status, 400);
  assert.match((await oversized.json()).error, /32 MiB/);
  await t.test("reports the pixel limit separately from file size", async () => {
    type = "image/png";
    // Change the PNG header and its checksum without allocating a huge raster.
    bytes = await sharp(jpeg).resize(1, 1).png().toBuffer();
    bytes.writeUInt32BE(12_001, 16);
    bytes.writeUInt32BE(10_000, 20);
    bytes.writeUInt32BE(crc32(bytes.subarray(12, 29)), 29);
    const response = await post(form, cookie);
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /120 megapixels/);
  });
  assert.equal(writes.length, 0);
  await t.test("rejects unsupported formats before writing", async () => {
    for (const format of ["gif","avif","tiff"]) {
      bytes = await sharp(jpeg).resize(16).toFormat(format).toBuffer();
      type = "image/" + format;
      assert.equal((await post(form, cookie)).status, 400);
    }
    assert.equal(writes.length, 0);
  });
  await t.test("every supported format publishes as AVIF", async () => {
    for (const format of ["jpeg", "png", "webp"]) {
      bytes = await sharp(jpeg).resize(16, 9, {fit: "fill"})
        .withMetadata({orientation: 6})
        .withExifMerge({IFD0: {Artist: "Private artist"}})
        .toFormat(format).toBuffer();
      type = "image/" + format;
      const saved = await post(form, cookie);
      assert.equal(saved.status, 200, format);
      const output = await sharp(writes.at(-2)).metadata();
      assert.equal(output.mediaType, "image/avif");
      assert.deepEqual([output.width,output.height],[9,16]);
      for(const bytes of writes.slice(-2)) {
        const info = await sharp(bytes).metadata();
        assert.equal(info.exif,undefined);
        assert.equal(info.xmp,undefined);
        assert.equal(info.iptc,undefined);
      }
      assert.equal((await sharp(writes.at(-1)).metadata()).format, "jpeg");
    }
    assert.equal(writes.length, 6);
  });
  await t.test("applies orientation sent separately for stripped uploads", async () => {
    bytes = await sharp(jpeg).resize(16,9,{fit:"fill"}).png().toBuffer();
    type = "image/png";
    const key = "orientation:" + path;
    form.set(key,"9");
    assert.equal((await post(form,cookie)).status,400);
    form.set(key,"6");
    assert.equal((await post(form,cookie)).status,200);
    const {width,height} = await sharp(writes.at(-2)).metadata();
    assert.deepEqual([width,height],[9,16]);
    form.delete(key);
  });
  await t.test("resizes a small PNG with 72 million pixels without cropping", async () => {
    type = "image/png";
    bytes = await sharp({
      create: { width: 6000, height: 12000, channels: 3, background: "white" },
    }).png().toBuffer();
    const response = await post(form, cookie);
    assert.equal(response.status, 200);
    const output = await sharp(writes.at(-2)).metadata();
    assert.equal(output.mediaType, "image/avif");
    assert.equal(output.width, 4000);
    assert.equal(output.height, 8000);
  });
});

test("recovery imports a missing date once and never overwrites a different entry", async (t) => {
  const { env, email, password, db } = await journalBackend(t);
  const dir = mkdtempSync(join(tmpdir(), "drawn-import-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const date = "2026-12-27";
  const id = randomUUID();
  const entry = {
    date,
    revision: randomUUID(),
    prompt: "Recovery",
    tools: ["Watercolor", "Camera"],
    images: [{ id, name: "draw.jpg" }],
  };
  writeFileSync(
    join(dir, id),
    await sharp("images/logo_calendar_painted_circle.jpg")
      .resize(16)
      .webp()
      .toBuffer(),
  );
  const write = () =>
    writeFileSync(join(dir, "entries.json"), JSON.stringify({ [date]: entry }));
  write();
  const restore = () =>
    promisify(execFile)(
      process.execPath,
      ["scripts/import-journal.mjs", "--date", date],
      {
        env: {
          ...env,
          OWNER_EMAIL: email,
          OWNER_PASSWORD: password,
          JOURNAL_DIR: dir,
        },
      },
    );
  await restore();
  await restore();
  entry.prompt = "Different";
  write();
  await assert.rejects(restore(), /No overwrite/);
  const { rows } = await db.query("select public.journal_snapshot() as snap");
  assert.equal(rows[0].snap.assignments[date], undefined);
  assert.equal(rows[0].snap.entries[date].prompt, "Recovery");
  assert.equal(rows[0].snap.entries[date].createdAt, null);
  assert.equal(rows[0].snap.entries[date].promptUsage, "unknown");
  assert.equal(rows[0].snap.catalog.length, 6);
  assert.equal(rows[0].snap.entries[date].images.length, 1);
});
