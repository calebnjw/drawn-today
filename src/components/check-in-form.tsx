import { imageTypes, selectionError } from "@/image-upload";
import { RiUploadLine } from "@remixicon/react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useJournal } from "./journal-provider";
import type { Entry } from "@/journal";
import type { Draft } from "./draft";
import ImageTray from "./image-tray";
import ToolPicker from "./tool-picker";
import { Button } from "./ui/button";
import { Checkbox, TextareaField } from "./ui/fields";

type Props = {
  draft: Draft;
  onChange: (draft: Draft) => void;
  save: (form: FormData) => Promise<void>;
  entry?: Entry;
};
export function useEntryForm({ draft, onChange, save, entry }: Props) {
  const { date, subject, tools, images } = draft;
  const {
    data: { assignments, occupied: submitted },
  } = useJournal();
  const assignment = draft.assignment;
  const latest = assignments[date] ?? null;
  const moving = !!entry && date !== entry.date;
  const occupied = moving && submitted.includes(date);
  const changed = (!entry || moving) && latest !== assignment;
  const custom = draft.custom || !assignment;
  const [busy, setBusy] = useState(false);
  const saveDisabled = !images.length || busy || changed || occupied;
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  function update(change: Partial<Draft>) {
    setError("");
    onChange({ ...draft, ...change });
  }
  const subjectProps = {
    "aria-label": "Drawing subject",
    maxLength: 500,
    value: custom ? subject : assignment,
    onChange: (event: ChangeEvent<HTMLTextAreaElement>) =>
      update({ subject: event.target.value, custom: true }),
  };
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saveDisabled) return;
    const prompt = custom ? subject.trim() : assignment;
    if (!prompt) return setError("Enter a drawing subject.");
    const data = new FormData();
    data.set("date", date);
    if (moving) data.set("sourceDate", entry.date);
    data.set("revision", entry?.revision ?? "");
    data.set("prompt", prompt);
    data.set("expectedAssignment", assignment ?? "");
    data.set(
      "promptUsage",
      draft.unknown
        ? "unknown"
        : !assignment
          ? "unassigned"
          : custom
            ? "custom"
            : "followed",
    );
    tools.forEach((t) =>
      data.append(
        "tools",
        "name" in t ? "new:" + t.name : (t.restore ? "restore:" : "id:") + t.id,
      ),
    );
    images.forEach((p) => data.append("images", p.file ?? p.id));
    setBusy(true);
    setError("");
    try {
      await save(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const dateWarning = occupied ? (
    <p role="alert">That date already has a check-in. Choose another date.</p>
  ) : changed ? (
    <div role="alert" className="flex flex-col items-center gap-2">
      <p>
        {latest
          ? "The prompt changed to “" + latest + "”."
          : "The scheduled prompt was removed."}
      </p>
      <Button
        className="rounded-md px-3 py-2"
        onClick={() => update({ assignment: latest })}
      >
        Update draft prompt
      </Button>
    </div>
  ) : null;
  const promptChoice = assignment && (
    <Checkbox
      checked={custom}
      onChange={(e) => update({ custom: e.target.checked, unknown: false })}
    >
      I drew something different from the prompt
    </Checkbox>
  );
  const uploadButton = (
    <>
      <input
        ref={picker}
        type="file"
        accept={imageTypes.join(",")}
        multiple
        hidden
        onChange={(e) => {
          const selected = Array.from(e.target.files ?? []);
          e.target.value = "";
          const message = selectionError([
            ...images.flatMap((image) => image.file ?? []),
            ...selected,
          ]);
          if (message) return setError(message);
          const files = selected.map((file) => ({
            file,
            name: file.name,
            id: crypto.getRandomValues(new Uint32Array(4)).join("-"),
          }));
          update({ images: [...images, ...files] });
        }}
      />
      <Button
        variant="upload"
        className={!entry ? "sm:flex-1" : "w-full py-2.5"}
        onClick={() => picker.current?.click()}
      >
        <RiUploadLine size={16} aria-hidden="true" />
        Upload Images
      </Button>
    </>
  );
  return {
    draft,
    update,
    submit,
    saveDisabled,
    busy,
    error,
    assignment,
    dateWarning,
    custom,
    subjectProps,
    promptChoice,
    uploadButton,
  };
}

export default function Editor(props: Props) {
  const {
    draft: { tools, images },
    update,
    submit,
    saveDisabled,
    busy,
    error,
    assignment,
    dateWarning,
    custom,
    subjectProps,
    promptChoice,
    uploadButton,
  } = useEntryForm(props);
  // Textareas match :focus-visible even on pointer focus and autofocus.
  // Keep the prompt borderless while typing, but show the ring on keyboard entry.
  const [showFocus, setShowFocus] = useState(false);
  return (
    <form
      className="flex w-full max-w-5xl flex-1 flex-col items-center gap-4 sm:gap-8"
      onSubmit={submit}
    >
      <section
        className="flex w-full flex-1 flex-col items-center justify-center gap-4 py-4 sm:gap-6 sm:py-8"
        onPointerDownCapture={() => setShowFocus(false)}
        onKeyDownCapture={(event) => {
          if (event.key === "Tab" || (event.key === " " && !custom))
            setShowFocus(true);
        }}
      >
        {dateWarning}
        <div className="grid w-full grid-cols-1 place-items-center text-center font-prompt text-4xl leading-tight text-light-on-surface dark:text-dark-on-surface text-balance wrap-anywhere sm:text-6xl lg:text-prompt-display">
          <h1
            aria-hidden={custom}
            className="col-start-1 row-start-1 transition-opacity duration-240 ease-surface-enter aria-hidden:pointer-events-none aria-hidden:opacity-0 motion-reduce:transition-none"
          >
            {assignment}
          </h1>
          {custom && (
            <TextareaField
              variant="prompt"
              {...subjectProps}
              autoFocus
              onBlur={() => setShowFocus(true)}
              className={`col-start-1 row-start-1 transition-opacity duration-240 ease-surface-enter motion-reduce:transition-none starting:opacity-0 ${showFocus ? "" : "outline-hidden"}`}
            />
          )}
        </div>
        {promptChoice}
      </section>
      <div className="flex w-full max-w-2xl flex-col items-center gap-4 pb-1">
        <ToolPicker selected={tools} onChange={(tools) => update({ tools })} />
        <div className="flex w-full max-w-xl flex-col items-center gap-2">
          {images.length > 0 && (
            <ImageTray
              images={images}
              onChange={(images) => update({ images })}
            />
          )}
          <div className="actions">
            {uploadButton}
            <Button
              variant="primary"
              type="submit"
              className="sm:flex-1"
              disabled={saveDisabled}
            >
              {busy ? "Saving…" : "Submit Check-in"}
            </Button>
          </div>
          {!images.length && (
            <small className="text-center helper-text">
              Upload at least one image to submit today&apos;s check-in.
            </small>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
    </form>
  );
}
