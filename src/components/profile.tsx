"use client";
import {
  RiArrowLeftLine,
  RiArrowRightLine,
  RiEditLine,
  RiLogoutBoxLine,
} from "@remixicon/react";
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

function EntryDate({ date, number }: { date: string; number: number }) {
  const {
    data: { today },
  } = useJournal();
  return (
    <Link
      href={date === today ? "/" : "/journal/" + date}
      prefetch={false}
      className="group flex items-center gap-3 hover:text-signal max-sm:gap-2"
    >
      <span className="lw-mono text-on-surface-muted">
        {String(number).padStart(2, "0")}
      </span>
      <time
        dateTime={date}
        className="lw-mono lw-link group-hover:decoration-signal"
      >
        {label(date)}
      </time>
      <RiArrowRightLine size={16} aria-hidden="true" />
    </Link>
  );
}

const Submission = memo(function Submission({
  entry,
  index,
  page,
  onEdit,
}: {
  entry: Entry;
  index: number;
  page: number;
  onEdit?: (entry: Entry) => void;
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <EntryDate date={entry.date} number={(page - 1) * 20 + index + 1} />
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
      <EntryContent entry={entry} eagerCover={index === 0}>
        <h3 className="caption">{entry.prompt}</h3>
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
      <span className="lw-mono">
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
      <h1 className="lw-display headline">Profile</h1>
      <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
        <ButtonLink href="/">
          <RiArrowLeftLine size={16} aria-hidden="true" />
          Return to Daily Check-in
        </ButtonLink>
        <Button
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
      <div id="submissions" className="mt-4 scroll-mt-6">
        <div className="flex items-center gap-2">
          <h2 className="lw-display text-4xl">Submissions</h2>
          <Badge>{total}</Badge>
        </div>
        <small className="lw-mono text-on-surface-muted">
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
      {!total && (
        <p className="text-body-md text-on-surface-muted">
          No submissions yet.
        </p>
      )}
      {list.map((entry, index) => (
        <article key={entry.date} className="card">
          {editing?.date === entry.date ? (
            <Suspense
              fallback={<Submission entry={entry} page={page} index={index} />}
            >
              <EditEntry entry={editing} close={() => setEditing(undefined)} />
            </Suspense>
          ) : (
            <Submission
              entry={entry}
              page={page}
              index={index}
              onEdit={setEditing}
            />
          )}
        </article>
      ))}
      <Pagination page={page} pages={pages} disabled={!!editing} />
    </>
  );
}
