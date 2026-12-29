import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { headers, cookies } from "next/headers";
import Header from "@/components/header";
import { DraftProvider } from "@/components/draft";
import JournalProvider from "@/components/journal-provider";
import { snapshot, cookie } from "@/server/journal";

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

async function Sketchbook({ children }: { children: ReactNode }) {
  await connection();
  const initial = await snapshot(
    (await cookies()).get(cookie)?.value,
    (await headers()).get("host"),
  );
  return (
    <JournalProvider initial={initial}>
      <Header />
      <DraftProvider>{children}</DraftProvider>
    </JournalProvider>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Suspense
          fallback={
            <p role="status" className="m-auto">
              Loading…
            </p>
          }
        >
          <Sketchbook>{children}</Sketchbook>
        </Suspense>
      </body>
    </html>
  );
}
