import type { ReactNode } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { cookie } from "@/server/session";
import { snapshot } from "@/server/supabase";
import type { JournalView } from "@/journal";
import Header from "./header";
import JournalProvider from "./journal-provider";

export default async function Sketchbook({
  children,
  view = {},
}: {
  children: ReactNode;
  view?: JournalView;
}) {
  await connection();
  const initial = await snapshot(
    (await cookies()).get(cookie)?.value,
    view,
  ).catch((error) => {
    console.error("Unable to load journal", error.message);
    return null;
  });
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
    <JournalProvider initial={initial} view={view} key={JSON.stringify(view)}>
      <Header />
      {children}
    </JournalProvider>
  );
}
