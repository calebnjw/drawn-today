"use client";
import { RiArrowLeftLine, RiEditLine, RiLogoutBoxLine } from "@remixicon/react";
import Link from "next/link";
import { useState } from "react";
import { journalTimeZone, label, type Entry } from "@/journal";
import { useJournal } from "./journal-provider";
import ManageTools from "./manage-tools";
import Login from "./login";
import CheckInDate from "./check-in-date";
import { useEntryForm } from "./check-in-form";
import { ImageGrid } from "./image-tray";
import ToolPicker from "./tool-picker";
import { createDraft } from "./draft";
import { Badge } from "./ui/badge";
import { Button, ButtonLink } from "./ui/button";
import { Tags } from "./ui/chip";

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

function EditEntry({ entry, close }: { entry: Entry; close: () => void }) {
  const {
    save,
    data: { assignments },
  } = useJournal();
  const [draft, setDraft] = useState(() => createDraft(entry.date, entry));
  const editor = useEntryForm({
    draft,
    onChange: setDraft,
    entry,
    save: async (form) => {
      await save(form);
      close();
    },
  });
  return (
    <form className="flex flex-col gap-4" onSubmit={editor.submit}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckInDate
            date={draft.date}
            original={entry.date}
            disabled={editor.busy}
            onChange={(date) => {
              const original = date === entry.date;
              const assignment = original
                ? entry.assignedPrompt
                : (assignments[date] ?? null);
              editor.update({
                date,
                assignment,
                // Carry the visible caption forward, including a chosen daily prompt.
                subject: original ? draft.subject : editor.subjectProps.value,
                custom:
                  !original ||
                  entry.promptUsage !== "followed" ||
                  draft.subject !== entry.prompt,
                unknown: original && entry.promptUsage === "unknown",
              });
            }}
          />
          <span className="max-[459px]:sr-only">
            <Badge variant="editing">Editing</Badge>
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2 max-[410px]:[&>button]:px-2">
          <Button
            variant="secondary"
            compact
            disabled={editor.busy}
            onClick={close}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            compact
            disabled={editor.saveDisabled}
          >
            {editor.busy ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
      {editor.dateWarning}
      <EntryContent entry={entry} editor={editor} />
      {editor.error && <p role="alert">{editor.error}</p>}
    </form>
  );
}

const savedTime = new Intl.DateTimeFormat("en-SG", {
  timeZone: journalTimeZone,
  dateStyle: "medium",
  timeStyle: "short",
});
function SaveTime({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <span>
      {label}{" "}
      <time dateTime={value}>{savedTime.format(new Date(value))} SGT</time>
    </span>
  );
}

function EntryContent({
  entry,
  editor,
}: {
  entry: Entry;
  editor?: ReturnType<typeof useEntryForm>;
}) {
  const images = editor?.draft.images ?? entry.images;
  const assignment = editor ? editor.assignment : entry.assignedPrompt;
  const custom = editor ? editor.custom : entry.promptUsage === "custom";
  const unknown = editor
    ? editor.draft.unknown
    : entry.promptUsage === "unknown";
  return (
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-6">
      <div className="flex flex-col gap-2">
        {images.length > 0 && (
          <ImageGrid
            profile
            images={images}
            onChange={
              editor ? (images) => editor.update({ images }) : undefined
            }
          />
        )}
        {editor && (
          <>
            {editor.uploadButton}
            {images.length ? (
              <div className="flex items-center justify-between text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span>
                  {images.length} {images.length === 1 ? "image" : "images"}
                </span>
                <Button
                  variant="text"
                  onClick={() => editor.update({ images: [] })}
                >
                  Clear all
                </Button>
              </div>
            ) : (
              <small className="text-center text-body-sm">
                Upload at least one image to save.
              </small>
            )}
          </>
        )}
      </div>
      <div className="flex flex-col gap-4">
        {editor ? (
          <>
            <textarea
              {...editor.subjectProps}
              rows={1}
              placeholder="What did you draw?"
              className="caption field-sizing-content w-full resize-none bg-transparent p-0 shadow-[0_1px_0] shadow-light-outline-variant focus:shadow-light-primary dark:shadow-dark-outline-variant dark:focus:shadow-dark-primary"
            />
            <ToolPicker
              selected={editor.draft.tools}
              savedIds={entry.toolIds}
              onChange={(tools) => editor.update({ tools })}
            />
          </>
        ) : (
          <>
            <h2 className="caption">{entry.prompt}</h2>
            <Tags tools={entry.tools} />
          </>
        )}
        <div className="flex flex-col gap-1 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {editor?.promptChoice}
          {custom && assignment && (
            <p className="wrap-anywhere">
              {editor && editor.draft.date !== entry.date
                ? "Daily prompt · "
                : "Original prompt · "}
              {assignment}
            </p>
          )}
          {!editor && entry.promptUsage === "followed" && (
            <p>Followed the prompt</p>
          )}
          {unknown && <p>Prompt history unavailable</p>}
          {!unknown && !assignment && <p>No prompt assigned</p>}
          <SaveTime label="Published" value={entry.createdAt} />
          {entry.updatedAt !== entry.createdAt && (
            <SaveTime label="Edited" value={entry.updatedAt} />
          )}
        </div>
      </div>
    </div>
  );
}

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
            <EditEntry entry={editing} close={() => setEditing(undefined)} />
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <EntryDate date={entry.date} />
                <Button
                  compact
                  className="gap-1"
                  onClick={() => setEditing(entry)}
                >
                  <RiEditLine size={16} aria-hidden="true" />
                  Edit
                </Button>
              </div>
              <EntryContent entry={entry} />
            </>
          )}
        </article>
      ))}
    </>
  );
}
