import { Button } from "@calebnjw/index";
import { cache, type ReactNode } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { cookie } from "@/server/session";
import { snapshot } from "@/server/supabase";
import type { JournalView } from "@/journal";
import Form from "next/form";
import Calendar from "./calendar";
import JournalProvider from "./journal-provider";

// The page and its link metadata share a single request-scoped read.
export const loadSketchbook = cache(async (key?: string | number) => {
  await connection();
  return snapshot(
    (await cookies()).get(cookie)?.value,
    typeof key === "number" ? { page: key } : { date: key },
  ).catch((error) => {
    console.error("Unable to load journal", error.message);
    return null;
  });
});

export default async function Sketchbook({
  children,
  view = {},
}: {
  children: ReactNode;
  view?: JournalView;
}) {
  const initial = await loadSketchbook("page" in view ? view.page : view.date);
  if (!initial)
    return (
      <main className="m-auto text-center" role="alert">
        <p>Could not load the journal.</p>
        <Form action="">
          <Button variant="text" className="mt-4" type="submit">
            Try again
          </Button>
        </Form>
      </main>
    );
  return (
    <JournalProvider initial={initial} view={view} key={JSON.stringify(view)}>
      {!("page" in view) && <Calendar selected={view.date} />}
      {children}
    </JournalProvider>
  );
}
