import { useState } from "react";
import type { Entry } from "@/journal";
import CheckInDate from "./check-in-date";
import { useEntryForm } from "./check-in-form";
import { createDraft } from "./draft";
import EntryContent from "./entry-content";
import { useJournal } from "./journal-provider";
import ToolPicker from "./tool-picker";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

export default function EditEntry({
  entry,
  close,
}: {
  entry: Entry;
  close: () => void;
}) {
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
  const { images } = draft;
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
      <EntryContent
        entry={entry}
        editor={editor}
        imageControls={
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
        }
      >
        <textarea
          {...editor.subjectProps}
          rows={1}
          placeholder="What did you draw?"
          className="caption field-sizing-content w-full resize-none bg-transparent p-0 shadow-[0_1px_0] shadow-light-outline-variant focus:shadow-light-primary dark:shadow-dark-outline-variant dark:focus:shadow-dark-primary"
        />
        <ToolPicker
          selected={draft.tools}
          savedIds={entry.toolIds}
          onChange={(tools) => editor.update({ tools })}
        />
      </EntryContent>
      {editor.error && <p role="alert">{editor.error}</p>}
    </form>
  );
}
