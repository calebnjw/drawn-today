import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import prompts from "../src/prompts.json" with { type: "json" };

test("the prompt list has 365 distinct, nonempty subjects", () => {
  assert.equal(prompts.length, 365);
  const subjects = prompts.map((prompt) => prompt.trim().toLowerCase());
  assert.ok(subjects.every(Boolean));
  assert.equal(new Set(subjects).size, 365);
});

test(
  "owner-only publishing, concurrent edits and session revocation",
  { timeout: 20000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "drawn-today-"));
    const env = {
      ...process.env,
      JOURNAL_BACKEND: "local",
      JOURNAL_DIR: dir,
      NODE_ENV: "production",
    };
    const email = "test@example.com";
    const password = execFileSync(
      process.execPath,
      ["scripts/owner.mjs", email],
      { env, encoding: "utf8" },
    )
      .trim()
      .split(" ")
      .pop();
    const child = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        "0",
      ],
      { env, stdio: ["ignore", "pipe", "inherit"] },
    );
    t.after(async () => {
      if (child.exitCode === null) {
        const exit = once(child, "exit");
        child.kill();
        await exit;
      }
      rmSync(dir, { recursive: true, force: true });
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
    const get = async () => (await fetch(url)).json();
    const post = (body, cookie = "") =>
      fetch(url, {
        method: "POST",
        headers: { origin, cookie, "x-journal": "1" },
        body,
      });
    const page = async (path, cookie = "") => {
      const response = await fetch(origin + path, { headers: { cookie } });
      assert.equal(response.status, 200);
      return response.text();
    };
    const { today, version } = await get();
    await t.test(
      "the journal wraps the prompt cycle after 365 days",
      async () => {
        // Start three cycles before the anchor to include February 29, 2024.
        const start = Date.parse("2026-12-28") - 3 * 365 * 86400000;
        for (const offset of [0, 21, 62, 63, 364, 365]) {
          const date = new Date(start + offset * 86400000)
            .toISOString()
            .slice(0, 10);
          const html = await page("/journal/" + date);
          assert.ok(html.includes(prompts[offset % 365]), date);
        }
      },
    );
    const refresh = (version, cookie = "") =>
      fetch(url, { headers: { "If-None-Match": '"' + version + '"', cookie } });
    await t.test(
      "initial views render directly at their own URLs",
      async () => {
        const home = await page("/");
        assert.match(home, /href="\/profile"/);
        assert.match(home, /Submit Check-in/);
        assert.match(home, /<img[^>]*srcSet="[^"]*\/_next\/image/i);
        assert.match(await page("/profile"), /Sign in to Sketchbook/);
        const past = await page("/journal/2020-02-29");
        assert.match(past, /February 29, 2020/);
        assert.match(past, /No check-in on this day/);
      },
    );
    assert.equal((await refresh(version)).status, 304);
    const entry = new FormData();
    entry.set("date", today);
    entry.set("prompt", "Blue sky");
    entry.set("revision", "");
    assert.equal((await post(entry)).status, 401);
    const credentials = new URLSearchParams({
      action: "login",
      email,
      password: "wrong",
    });
    assert.equal((await post(credentials)).status, 401);
    credentials.set("password", password);
    const login = await post(credentials);
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie").split(";")[0];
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
    assert.equal((await post(entry, cookie)).status, 400);
    const jpeg = readFileSync("images/logo_calendar_painted_circle.jpg");
    const limit = 32 * 1024 * 1024;
    const upload = (bytes) =>
      entry.set("images", new Blob([bytes], { type: "image/jpeg" }), "sketch.jpg");
    await t.test("rejects non-images even with a JPEG name and MIME type", async () => {
      upload("plain text");
      const response = await post(entry, cookie);
      assert.equal(response.status, 400);
      assert.match((await response.json()).error, /Could not read/);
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
    upload(padded.subarray(0, limit - 1));
    const saved = await post(entry, cookie);
    assert.equal(saved.status, 200);
    const { revision, images } = await saved.json();
    await t.test(
      "published drawings refresh the journal and support responsive image requests",
      async () => {
        const changed = await refresh(version);
        assert.equal(changed.status, 200);
        const current = await changed.json();
        assert.equal(current.entries[today].revision, revision);
        assert.equal((await refresh(current.version)).status, 304);
        const imagePath = "/api/images/" + images[0].id;
        const home = await page("/");
        assert.ok(home.includes(encodeURIComponent(imagePath)));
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
    upload(jpeg);
    assert.equal((await post(entry, cookie)).status, 409);
    entry.set("images", images[0].id);
    entry.set("revision", revision);
    entry.set("prompt", "Open sky");
    assert.equal((await post(entry)).status, 401);
    assert.equal((await post(entry, cookie)).status, 200);
    assert.equal((await get()).entries[today].prompt, "Open sky");
    assert.equal(
      (await post(new URLSearchParams({ action: "logout" }), cookie)).status,
      200,
    );
    assert.equal((await post(entry, cookie)).status, 401);
  },
);
