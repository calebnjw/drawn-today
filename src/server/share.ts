import type { Metadata } from "next";
import { headers } from "next/headers";
import { label, type Entry } from "@/journal";

export async function shareMetadata(entry?: Entry): Promise<Metadata> {
  const request = await headers();
  const protocol = request.get("x-forwarded-proto") === "http" ? "http" : "https";
  const origin = new URL(protocol + "://" + request.get("host"));
  const siteName = "Drawn Today";
  const title = entry ? label(entry.date) + " · " + siteName : siteName;
  const description = entry?.prompt ?? "A daily drawing prompt and sketchbook journal.";
  const image = entry
    ? "/api/previews/" + entry.images[0].id + ".jpg"
    : "/share.jpg";
  const images = [{
    url: new URL(image, origin),
    width: 1200,
    height: 630,
    type: "image/jpeg",
    alt: entry?.prompt ?? "Drawn Today calendar logo and wordmark",
  }];
  return {
    description,
    openGraph: {
      type: "website",
      siteName,
      title,
      description,
      url: new URL(entry ? "/journal/" + entry.date : "/", origin),
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
