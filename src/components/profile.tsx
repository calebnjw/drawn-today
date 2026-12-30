"use client";
import { RiArrowLeftLine, RiEditLine, RiLogoutBoxLine } from "@remixicon/react";
import Link from "next/link";
import { lazy, memo, Suspense, useState } from "react";
import { label, type Entry } from "@/journal";
import { useJournal } from "./journal-provider";
import ManageTools from "./manage-tools";
import Login from "./login";
import EntryContent from "./entry-content";
import { Badge } from "./ui/badge";
import { Button, ButtonLink } from "./ui/button";
import { Tags } from "./ui/chip";

const EditEntry = lazy(() => import("./edit-entry"));

function EntryDate({ date }: { date: string }) {
  const {
    data: { today },
  } = useJournal();
  return (
    <Link
      href={date === today ? "/" : "/journal/" + date}
      prefetch={false}
      className="hover:text-light-primary hover:underline dark:hover:text-dark-primary"
    >
      <time dateTime={date} className="counter">
        {label(date)}
      </time>
    </Link>
  );
}

const Submission = memo(function Submission({
  entry,
  onEdit,
}: {
  entry: Entry;
  onEdit?: (entry: Entry) => void;
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <EntryDate date={entry.date} />
        <Button
          compact
          className="gap-1"
          disabled={!onEdit}
          onClick={() => onEdit?.(entry)}
        >
          <RiEditLine size={16} aria-hidden="true" />
          {onEdit ? "Edit" : "Loading…"}
        </Button>
      </div>
      <EntryContent entry={entry}>
        <h2 className="caption">{entry.prompt}</h2>
        <Tags tools={entry.tools} />
      </EntryContent>
    </>
  );
});

export default function Profile() {
  const {
    data: { entries, signedIn },
    signOut,
  } = useJournal();
  const [editing, setEditing] = useState<Entry>();
  const [error, setError] = useState("");
  if (!signedIn) return <Login />;
  const list = Object.values(entries).sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const eligible = list.filter((entry) => entry.followedPrompt != null);
  const followed = eligible.filter((entry) => entry.followedPrompt).length;
  return (
    <>
      <div className="actions">
        <ButtonLink className="sm:flex-1" href="/">
          <RiArrowLeftLine size={16} aria-hidden="true" />
          Return to Daily Check-in
        </ButtonLink>
        <Button
          className="sm:flex-1"
          variant="secondary"
          onClick={async () => {
            try {
              await signOut();
              setEditing(undefined);
              setError("");
            } catch {
              setError("Could not sign out. Please try again.");
            }
          }}
        >
          <RiLogoutBoxLine size={16} aria-hidden="true" />
          Sign out
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      <ManageTools />
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-headline-lg">Submissions</h1>
          <Badge>{list.length}</Badge>
        </div>
        <small className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Prompt follow rate ·{" "}
          {eligible.length
            ? Math.round((100 * followed) / eligible.length) +
              "% (" +
              followed +
              " of " +
              eligible.length +
              ")"
            : "No eligible entries"}
        </small>
      </div>
      {list.map((entry) => (
        <article key={entry.date} className="card">
          {editing?.date === entry.date ? (
            <Suspense fallback={<Submission entry={entry} />}>
              <EditEntry entry={editing} close={() => setEditing(undefined)} />
            </Suspense>
          ) : (
            <Submission entry={entry} onEdit={setEditing} />
          )}
        </article>
      ))}
    </>
  );
}
