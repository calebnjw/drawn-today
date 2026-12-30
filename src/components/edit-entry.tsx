import { useState } from "react";
import type { Entry } from "@/journal";
import CheckInDate from "./check-in-date";
import { useEntryForm } from "./check-in-form";
import { createDraft } from "./draft";
import EntryContent from "./entry-content";
import { ImageSummary } from "./image-tray";
import { useJournal } from "./journal-provider";
import ToolPicker from "./tool-picker";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { TextareaField } from "./ui/fields";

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
              <ImageSummary
                profile
                count={images.length}
                onClear={() => editor.update({ images: [] })}
              />
            ) : (
              <small className="text-center text-body-sm">
                Upload at least one image to save.
              </small>
            )}
          </>
        }
      >
        <TextareaField
          variant="caption"
          {...editor.subjectProps}
          placeholder="What did you draw?"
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
