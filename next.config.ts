import type { NextConfig } from "next";
import { HTML_LIMITED_BOT_UA_RE } from "next/dist/shared/lib/router/utils/html-bots";
import { existsSync } from "node:fs";

const nextConfig: NextConfig = {
  devIndicators: false,
  // TelegramBot is absent from Next's default list. Keep cards in <head>.
  htmlLimitedBots: new RegExp(HTML_LIMITED_BOT_UA_RE.source + "|TelegramBot", "i"),
  images: {
    localPatterns: [
      { pathname: "/_next/static/media/**", search: "" },
      { pathname: "/api/images/*", search: "" },
    ],
    formats: ["image/avif", "image/webp"],
    // Each drawing has a unique URL. Purge its variants when unpublished.
    minimumCacheTTL: 4 * 60 * 60,
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
          },
        ],
      },
    ];
  },
  turbopack: {
    // Only compile the local font loader when the licensed file is present.
    resolveAlias: existsSync("src/app/fonts/Naturalist-Regular.woff2")
      ? { "@/app/handwriting": "./src/app/naturalist.ts" }
      : {},
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
