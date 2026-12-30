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
  first,
  onEdit,
}: {
  entry: Entry;
  first: boolean;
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
      <EntryContent entry={entry} eagerCover={first}>
        <h2 className="caption">{entry.prompt}</h2>
        <Tags tools={entry.tools} />
      </EntryContent>
    </>
  );
});

function Pagination({
  page,
  pages,
  disabled,
}: {
  page: number;
  pages: number;
  disabled: boolean;
}) {
  if (pages <= 1) return null;
  function link(target: number, label: string) {
    if (disabled || target < 1 || target > pages)
      return (
        <Button disabled compact>
          {label}
        </Button>
      );
    return (
      <ButtonLink
        variant="control"
        compact
        prefetch={false}
        href={
          target === 1
            ? "/profile#submissions"
            : "/profile?page=" + target + "#submissions"
        }
      >
        {label}
      </ButtonLink>
    );
  }
  return (
    <nav
      aria-label="Submission pages"
      className="flex items-center justify-between gap-2"
    >
      {link(page - 1, "Previous")}
      <span className="counter">
        Page {page} of {pages}
      </span>
      {link(page + 1, "Next")}
    </nav>
  );
}

export default function Profile() {
  const {
    data: { entries, signedIn, profile },
    signOut,
  } = useJournal();
  const [editing, setEditing] = useState<Entry>();
  const [error, setError] = useState("");
  if (!signedIn || !profile) return <Login />;
  const list = Object.values(entries).sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const { eligible, followed, page, pages, total } = profile;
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
      <div id="submissions" className="scroll-mt-6">
        <div className="flex items-center gap-2">
          <h1 className="text-headline-lg">Submissions</h1>
          <Badge>{total}</Badge>
        </div>
        <small className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Prompt follow rate ·{" "}
          {eligible
            ? Math.round((100 * followed) / eligible) +
              "% (" +
              followed +
              " of " +
              eligible +
              ")"
            : "No eligible entries"}
        </small>
      </div>
      <Pagination page={page} pages={pages} disabled={!!editing} />
      {list.map((entry, index) => (
        <article key={entry.date} className="card">
          {editing?.date === entry.date ? (
            <Suspense
              fallback={<Submission entry={entry} first={index === 0} />}
            >
              <EditEntry entry={editing} close={() => setEditing(undefined)} />
            </Suspense>
          ) : (
            <Submission entry={entry} first={index === 0} onEdit={setEditing} />
          )}
        </article>
      ))}
      <Pagination page={page} pages={pages} disabled={!!editing} />
    </>
  );
}
