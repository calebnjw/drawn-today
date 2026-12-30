"use client";
import { RiCloseLine } from "@remixicon/react";
import { useState } from "react";
import dynamic from "next/dynamic";
import Editor from "@/components/check-in-form";
import { useDailyDraft } from "@/components/draft";
import HomeFooter from "@/components/home-footer";
import JournalDay from "@/components/journal-day";
import { useJournal } from "@/components/journal-provider";
import { Button } from "@/components/ui/button";

const Login = dynamic(() => import("@/components/login"));

export default function Today() {
  return (
    <>
      <TodayContent />
      <HomeFooter />
    </>
  );
}

function TodayContent() {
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
        <dialog
          className="m-auto w-[min(448px,100%-32px)] rounded-lg bg-transparent text-light-on-surface backdrop:bg-light-on-surface/35 dark:text-dark-on-surface dark:backdrop:bg-dark-surface-container-lowest/75"
          aria-label="Sign in to submit"
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={() => setPending(undefined)}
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
          <Button
            variant="icon"
            className="absolute top-2 right-2 size-7"
            aria-label="Cancel"
            onClick={() => setPending(undefined)}
          >
            <RiCloseLine size={18} aria-hidden="true" />
          </Button>
        </dialog>
      )}
    </main>
  );
}
