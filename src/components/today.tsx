"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import Editor from "@/components/check-in-form";
import { useDailyDraft } from "@/components/draft";
import JournalDay from "@/components/journal-day";
import { useJournal } from "@/components/journal-provider";
import { Dialog } from "@/components/ui/dialog";

const Login = dynamic(() => import("@/components/login"));

export default function Today() {
  const {
    data: { today, entries, signedIn, assignments },
    save,
  } = useJournal();
  const [draft, setDraft] = useDailyDraft(today, assignments[today] ?? null);
  const [pending, setPending] = useState<FormData>();
  const [error, setError] = useState("");

  if (entries[today]) return <JournalDay date={today} />;

  async function publish(form: FormData) {
    setError("");
    await save(form);
    setDraft(undefined);
  }

  return (
    <main className="flex w-full flex-1 flex-col items-center px-4 pt-2 pb-6 sm:pt-4 sm:pb-8 lg:px-8">
      <Editor
        key={today}
        draft={draft}
        onChange={setDraft}
        save={async (form) => {
          if (!signedIn) setPending(form);
          else await publish(form);
        }}
      />
      {error && <p role="alert">{error}</p>}
      {pending && (
        <Dialog
          variant="card"
          label="Sign in to submit"
          closeLabel="Cancel"
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onClose={() => setPending(undefined)}
        >
          <Login
            onSuccess={async () => {
              try {
                await publish(pending);
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setPending(undefined);
              }
            }}
          />
        </Dialog>
      )}
    </main>
  );
}
