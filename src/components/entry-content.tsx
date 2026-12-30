import type { ReactNode } from "react";
import type { useEntryForm } from "./check-in-form";
import { ImageGrid } from "./image-tray";
import { journalTimeZone, type Entry } from "@/journal";

const savedTime = new Intl.DateTimeFormat("en-SG", {
  timeZone: journalTimeZone,
  dateStyle: "medium",
  timeStyle: "short",
});
function SaveTime({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <>
      <dt className="font-semibold">{label}</dt>
      <dd>
        <time className="tabular-nums" dateTime={value}>
          {savedTime.format(new Date(value))} SGT
        </time>
      </dd>
    </>
  );
}

export default function EntryContent({
  entry,
  eagerCover,
  editor,
  imageControls,
  children,
}: {
  entry: Entry;
  eagerCover?: boolean;
  editor?: ReturnType<typeof useEntryForm>;
  imageControls?: ReactNode;
  children: ReactNode;
}) {
  const images = editor?.draft.images ?? entry.images;
  const assignment = editor ? editor.assignment : entry.assignedPrompt;
  const custom = editor ? editor.custom : entry.promptUsage === "custom";
  const unknown = editor
    ? editor.draft.unknown
    : entry.promptUsage === "unknown";
  return (
    <div className="grid grid-cols-1 items-start gap-4 p-4 sm:p-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-6">
      {editor?.dateWarning && (
        <div className="md:col-span-2">{editor.dateWarning}</div>
      )}
      <div className="flex flex-col gap-2">
        {images.length > 0 && (
          <ImageGrid
            profile
            eagerCover={eagerCover}
            images={images}
            onChange={
              editor ? (images) => editor.update({ images }) : undefined
            }
          />
        )}
        {imageControls}
      </div>
      <div className="flex flex-col gap-4">
        {children}
        <div className="flex flex-col gap-1 index-helper">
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
          <dl className="grid grid-cols-[max-content_1fr] gap-x-2 gap-y-1 empty:hidden">
            <SaveTime label="Published" value={entry.createdAt} />
            {entry.updatedAt !== entry.createdAt && (
              <SaveTime label="Edited" value={entry.updatedAt} />
            )}
          </dl>
        </div>
      </div>
      {editor?.error && (
        <p role="alert" className="md:col-span-2">
          {editor.error}
        </p>
      )}
    </div>
  );
}
