"use client";
import dynamic from "next/dynamic";
import { useDailyDraft } from "@/components/draft";
import JournalDay from "@/components/journal-day";
import { useJournal } from "@/components/journal-provider";

const Editor = dynamic(() => import("@/components/check-in-form"));

export default function Today() {
  const {
    data: { today, entries, signedIn },
  } = useJournal();

  if (!signedIn || entries[today]) return <JournalDay />;
  return <DailyCheckIn key={today} />;
}

function DailyCheckIn() {
  const {
    data: { today, assignments },
    save,
  } = useJournal();
  const [draft, setDraft] = useDailyDraft(today, assignments[today] ?? null);

  return (
    <main className="page max-sm:pb-4">
      <Editor
        draft={draft}
        onChange={setDraft}
        save={async (form) => {
          await save(form);
          setDraft(undefined);
        }}
      />
    </main>
  );
}
