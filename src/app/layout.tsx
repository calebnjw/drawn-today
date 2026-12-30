import "./globals.css";
import { themeScript } from "@calebnjw/index";
import { Suspense, type ReactNode } from "react";
import { headers } from "next/headers";
import {
  Fragment_Mono,
  Instrument_Sans,
  Instrument_Serif,
} from "next/font/google";
import { Caveat } from "next/font/google";
import { DraftProvider } from "@/components/draft";
import Header from "@/components/header";
import JournalFooter from "@/components/journal-footer";

const display = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-display",
});
const sans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
});
const mono = Fragment_Mono({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-mono",
});
const naturalist = Caveat({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-annotation",
});

export const metadata = {
  title: { default: "Drawn Today", template: "%s · Drawn Today" },
  description: "A daily drawing prompt and sketchbook journal.",
};

export default async function Layout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
      </head>
      <body
        className={`${display.variable} ${sans.variable} ${mono.variable} ${naturalist.variable}`}
      >
        <div className="night-lamp-spill flex min-h-dvh flex-col">
          <Header />
          <Suspense
            fallback={
              <p role="status" className="m-auto">
                Loading…
              </p>
            }
          >
            <DraftProvider>{children}</DraftProvider>
          </Suspense>
          <JournalFooter />
        </div>
      </body>
    </html>
  );
}
