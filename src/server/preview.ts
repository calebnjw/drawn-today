import "server-only";
import sharp from "sharp";
import type { Photo } from "@/journal";
import type { drawings } from "./supabase";

export async function uploadPreview(
  storage: ReturnType<typeof drawings>,
  cover: Photo,
  source?: Buffer,
) {
  const path = cover.id + ".jpg";
  if (!source) {
    // Reuse the JPEG on caption edits and moves. Older entries and newly
    // promoted gallery images may only have an AVIF or WebP.
    if ((await storage.exists(path)).data) return;
    const { data } = await storage.download(cover.id + "." + cover.format);
    if (!data) throw new Error("Missing cover drawing.");
    source = Buffer.from(await data.arrayBuffer());
  }

  // Decode and fit once, even when a detailed drawing needs a lower quality.
  const { data, info } = await sharp(source)
    .timeout({ seconds: 15 })
    .autoOrient()
    .resize(1200, 630, { fit: "contain", background: "white" })
    .flatten({ background: "white" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (const quality of [85, 70, 50, 30, 15, 5]) {
    const jpeg = await sharp(data, { raw: info })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();
    if (jpeg.length >= 100_000) continue;
    const { error } = await storage.upload(path, jpeg, {
      contentType: "image/jpeg",
    });
    if (error) throw error;
    return path;
  }
  throw new Error("Preview exceeds size limit.");
}
