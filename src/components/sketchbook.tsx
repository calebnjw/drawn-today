import { Button } from "@calebnjw/index";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { cookie } from "@/server/session";
import { snapshot } from "@/server/supabase";
import type { JournalView } from "@/journal";
import Form from "next/form";
import Calendar from "./calendar";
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
