import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { prepareFont } from "../scripts/prepare-font.mjs";

function destination(t) {
  const root = mkdtempSync(join(tmpdir(), "drawn-font-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return join(root, "fonts", "Naturalist-Regular.woff2");
}

const source = "https://storage.example.com/font?token=private";

test("a clean clone needs no storage access and a local font takes precedence", async (t) => {
  const target = destination(t);
  const unexpected = () => assert.fail("Unexpected network request");
  await prepareFont(target, undefined, unexpected);
  assert.equal(existsSync(target), false);

  // Only the WOFF2 header fields read by the build script are needed here.
  const bytes = Buffer.alloc(48);
  bytes.write("wOF2");
  bytes.writeUInt32BE(bytes.length, 8);
  await prepareFont(target, source, async (url, options) => {
    assert.equal(url.href, source);
    assert.equal(options.redirect, "error");
    return new Response(bytes);
  });
  await prepareFont(target, source, unexpected);
  assert.deepEqual(readFileSync(target), bytes);
});

test("an invalid or expired font link fails without logging the URL or writing a font", async (t) => {
  const target = destination(t);
  for (const download of [
    () => {
      throw new Error(source);
    },
    () => Response.error(),
    () => new Response(source, { status: 403 }),
    () => new Response("<html>Sign in</html>"),
  ]) {
    await assert.rejects(prepareFont(target, source, download), (error) => {
      assert.match(error.message, /NATURALIST_FONT_URL/);
      assert.doesNotMatch(error.stack, /storage\.example|token=private/);
      return true;
    });
    assert.equal(existsSync(target), false);
  }
});
