"use client";
import { RiEditLine } from "@remixicon/react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { imageUrl, label, type Entry } from "@/journal";
import { useJournal } from "./journal-provider";
import ManageTools from "./manage-tools";
import Login from "./login";
import Editor from "./check-in-form";
import { createDraft } from "./draft";
import { Badge } from "./ui/badge";
import { Button, ButtonLink } from "./ui/button";
import { Tags } from "./ui/chip";

function EditEntry({ entry, close }: { entry: Entry; close: () => void }) {
  const { save } = useJournal();
  const [draft, setDraft] = useState(() => createDraft(entry.date, entry));
  return (
    <Editor
      draft={draft}
      onChange={setDraft}
      revision={entry.revision}
      cancel={close}
      save={async (form) => {
        await save(form);
        close();
      }}
    />
  );
}

function EntrySummary({ entry }: { entry: Entry }) {
  return (
    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-6">
      <div className="grid grid-cols-2 gap-2">
        {entry.images.map((photo) => (
          <div
            key={photo.id}
            className="relative aspect-4/3 overflow-hidden rounded-lg border border-light-outline-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"
          >
            <Image
              src={imageUrl(photo.id)}
              alt={photo.name}
              fill
              className="object-cover"
              sizes="(max-width: 767px) 45vw, 190px"
            />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-4">
        <h2 className="caption">{entry.prompt}</h2>
        <Tags tools={entry.tools} />
      </div>
    </div>
  );
}

export default function Profile() {
  const {
    data: { entries, signedIn, today },
    signOut,
  } = useJournal();
  const [editing, setEditing] = useState<Entry>();
  const [error, setError] = useState("");
  if (!signedIn) return <Login />;
  const list = Object.values(entries).sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  return (
    <>
      <div className="actions">
        <ButtonLink className="sm:flex-1" href="/">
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
          Edit prompts, tools, or uploaded images for past submissions.
        </small>
      </div>
      {list.map((entry) => (
        <article key={entry.date} className="card">
          <div className="flex items-center justify-between gap-2">
            <Link
              href={entry.date === today ? "/" : "/journal/" + entry.date}
              prefetch={false}
              className="hover:text-light-primary hover:underline dark:hover:text-dark-primary"
            >
              <time dateTime={entry.date} className="counter">
                {label(entry.date)}
              </time>
            </Link>
            {editing?.date === entry.date ? (
              <Badge variant="editing">Editing</Badge>
            ) : (
              <Button
                className="gap-1 rounded-sm px-3 py-1.5 text-xs"
                onClick={() => setEditing(entry)}
              >
                <RiEditLine size={16} aria-hidden="true" />
                Edit
              </Button>
            )}
          </div>
          {editing?.date === entry.date ? (
            <EditEntry entry={editing} close={() => setEditing(undefined)} />
          ) : (
            <EntrySummary entry={entry} />
          )}
        </article>
      ))}
    </>
  );
}
