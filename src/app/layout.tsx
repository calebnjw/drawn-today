import "@fontsource-variable/ibm-plex-sans";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";
import { Suspense, type ReactNode } from "react";
import { headers } from "next/headers";
import { DraftProvider } from "@/components/draft";

export const metadata = {
  title: { default: "Drawn Today", template: "%s · Drawn Today" },
  description: "A daily drawing prompt and sketchbook journal.",
};

// Resolve the palette before the first paint, including the Suspense fallback.
const themeScript = `
  (() => {
    const system = matchMedia("(prefers-color-scheme: dark)");
    function syncTheme() {
      let theme;
      try { theme = localStorage.getItem("theme"); } catch {}
      document.documentElement.classList.toggle("dark",
        theme === "dark" || (theme !== "light" && system.matches));
    }
    syncTheme();
    system.addEventListener("change", syncTheme);
    window.addEventListener("storage", (event) => {
      if (event.key === "theme" || event.key === null) syncTheme();
    });
  })();
`;

export default async function Layout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
      </head>
      <body>
        <Suspense
          fallback={
            <p role="status" className="m-auto">
              Loading…
            </p>
          }
        >
          <DraftProvider>{children}</DraftProvider>
        </Suspense>
      </body>
    </html>
  );
}
