import { Button, Checkbox, TextareaField } from "@calebnjw/index";
import { imageTypes, selectionError } from "@/image-upload";
import Form from "next/form";
import { RiArrowRightLine, RiUploadLine } from "@remixicon/react";
import {
  useActionState,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useJournal } from "./journal-provider";
import { label, type Entry } from "@/journal";
import type { Draft } from "./draft";
import ImageTray from "./image-tray";
import ToolPicker from "./tool-picker";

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
  const formId = useId();
  const [, submit, busy] = useActionState(saveEntry, undefined);
  const saveDisabled = !images.length || busy || changed || occupied;
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  function update(change: Partial<Draft>) {
    setError("");
    onChange({ ...draft, ...change });
  }
  const formProps = {
    id: formId,
    action: submit,
    // Validation and the sign-in dialog both leave the current draft open.
    // Only a successful save should clear its fields.
    onReset: (event: FormEvent<HTMLFormElement>) => event.preventDefault(),
  };
  // Textareas match :focus-visible on pointer focus and autofocus, too.
  // Keep the floating caret alone unless the user navigates by keyboard.
  const [showFocus, setShowFocus] = useState(false);
  const promptEvents = {
    onPointerDownCapture: () => setShowFocus(false),
    onKeyDownCapture(event: KeyboardEvent<HTMLElement>) {
      if (
        event.key === "Tab" ||
        (event.key === " " && event.target instanceof HTMLInputElement)
      )
        setShowFocus(true);
    },
  };
  const subjectStyle = entry
    ? "caption"
    : "col-start-1 row-start-1 px-2 text-center transition-opacity duration-(--duration-enter) ease-(--ease-enter) starting:opacity-0";
  const subjectProps = {
    form: formId,
    variant: "floating" as const,
    autoFocus: true,
    onBlur: () => setShowFocus(true),
    className: `${subjectStyle} ${showFocus ? "" : "outline-hidden"}`,
    "aria-label": "Drawing subject",
    "aria-invalid": Boolean(error && custom && !subject.trim()),
    maxLength: 500,
    value: custom ? subject : assignment,
    onChange: (event: ChangeEvent<HTMLTextAreaElement>) =>
      update({ subject: event.target.value, custom: true }),
  };
  async function saveEntry() {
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
    setError("");
    try {
      await save(data);
    } catch (err) {
      setError((err as Error).message);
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
      <Button compact onClick={() => update({ assignment: latest })}>
        Update draft prompt
      </Button>
    </div>
  ) : null;
  const promptChoice = assignment && (
    <Checkbox
      labelClassName="max-[360px]:text-xs"
      form={formId}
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
        variant="tonal"
        className={entry ? "w-full" : "sm:flex-1"}
        onClick={() => picker.current?.click()}
      >
        <RiUploadLine size={16} aria-hidden="true" />
        Upload Images
      </Button>
    </>
  );
  return {
    formProps,
    draft,
    update,
    saveDisabled,
    busy,
    error,
    assignment,
    dateWarning,
    custom,
    subjectProps,
    promptEvents,
    promptChoice,
    uploadButton,
  };
}

export default function Editor(props: Props) {
  const {
    formProps,
    draft: { date, tools, images },
    update,
    saveDisabled,
    busy,
    error,
    assignment,
    dateWarning,
    custom,
    subjectProps,
    promptEvents,
    promptChoice,
    uploadButton,
  } = useEntryForm(props);
  return (
    <>
      <section
        {...promptEvents}
        className="flex w-full flex-1 flex-col items-center justify-center gap-5 pb-12 sm:gap-6 sm:pb-16"
      >
        {dateWarning}
        <time className="index-mono text-on-surface-muted" dateTime={date}>
          {label(date)}
        </time>
        <div className="journal-prompt grid w-full grid-cols-1 place-items-center">
          <h1
            aria-hidden={custom}
            className="col-start-1 row-start-1 transition-opacity duration-(--duration-enter) ease-(--ease-enter) aria-hidden:pointer-events-none aria-hidden:opacity-0"
          >
            {assignment}
          </h1>
          {custom && <TextareaField {...subjectProps} />}
        </div>
        {promptChoice}
      </section>
      <Form
        {...formProps}
        className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5"
      >
        <ToolPicker selected={tools} onChange={(tools) => update({ tools })} />
        <div className="flex w-full max-w-xl flex-col gap-3">
          {images.length > 0 && (
            <ImageTray
              images={images}
              onChange={(images) => update({ images })}
            />
          )}
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:gap-4">
            {uploadButton}
            <Button
              variant="primary"
              type="submit"
              className="sm:flex-1"
              disabled={saveDisabled}
            >
              {busy ? "Saving…" : "Submit Check-in"}
              <RiArrowRightLine size={16} aria-hidden="true" />
            </Button>
          </div>
          {!images.length && (
            <small className="text-center index-helper">
              Upload at least one image to submit.
            </small>
          )}
          {error && (
            <p className="text-center" role="alert">
              {error}
            </p>
          )}
        </div>
      </Form>
    </>
  );
}
