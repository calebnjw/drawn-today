import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

// Fetch only on a clean build. Keep the storage credential out of messages,
// generated code and the font URL that Next serves to browsers.
export async function prepareFont(target, source, download = fetch) {
  if (!source || existsSync(target)) return;
  let font;
  try {
    const url = new URL(source);
    if (url.protocol !== "https:") throw new Error();
    const response = await download(url, {
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error();
    font = Buffer.from(await response.arrayBuffer());
  } catch {
    throw new Error(
      "Could not fetch Naturalist. Check NATURALIST_FONT_URL and its expiry.",
    );
  }
  if (
    font.length < 48 ||
    font.toString("ascii", 0, 4) !== "wOF2" ||
    font.readUInt32BE(8) !== font.length
  ) {
    throw new Error("Expected a WOFF2 file from NATURALIST_FONT_URL.");
  }
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, font, { flag: "wx" });
}

if (import.meta.main) {
  await prepareFont(
    "src/app/fonts/Naturalist-Regular.woff2",
    process.env.NATURALIST_FONT_URL,
  );
}
