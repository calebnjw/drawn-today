import "@fontsource-variable/ibm-plex-sans";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { cookies, headers } from "next/headers";
import Header from "@/components/header";
import { DraftProvider } from "@/components/draft";
import JournalProvider from "@/components/journal-provider";
import { snapshot, cookie } from "@/server/supabase";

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
  const initial = await snapshot((await cookies()).get(cookie)?.value).catch(
    (error) => {
      console.error("Unable to load journal", error.message);
      return null;
    },
  );
  if (!initial)
    return (
      <main className="m-auto text-center" role="alert">
        <p>Could not load the journal.</p>
        <form method="get">
          <button className="mt-4 underline" type="submit">
            Try again
          </button>
        </form>
      </main>
    );
  return (
    <JournalProvider initial={initial}>
      <Header />
      <DraftProvider>{children}</DraftProvider>
    </JournalProvider>
  );
}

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
          <Sketchbook>{children}</Sketchbook>
        </Suspense>
      </body>
    </html>
  );
}
