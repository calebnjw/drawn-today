import { imageTypes, selectionError } from "@/image-upload";
import { RiUploadLine } from "@remixicon/react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useJournal } from "./journal-provider";
import type { Draft } from "./draft";
import ImageTray from "./image-tray";
import ToolPicker from "./tool-picker";
import { Button } from "./ui/button";
import { Checkbox, InputField } from "./ui/fields";

type Props = {
  draft: Draft;
  onChange: (draft: Draft) => void;
  save: (form: FormData) => Promise<void>;
  revision?: string;
  cancel?: () => void;
};
export default function Editor({
  draft,
  onChange,
  save,
  revision,
  cancel,
}: Props) {
  const { date, subject, tools, images } = draft;
  const {
    data: { assignments },
  } = useJournal();
  const assignment = assignments[date];
  const custom = draft.custom || !assignment;
  const editing = revision !== undefined;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  function update(change: Partial<Draft>) {
    setError("");
    onChange({ ...draft, ...change });
  }
  const subjectProps = {
    "aria-label": "Drawing subject",
    maxLength: 500,
    value: subject,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      update({ subject: event.target.value, custom: true }),
  };
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!images.length || busy) return;
    const prompt = custom ? subject.trim() : assignment;
    if (!prompt) return setError("Enter a drawing subject.");
    const data = new FormData();
    data.set("date", date);
    data.set("revision", revision ?? "");
    data.set("prompt", prompt);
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
  return (
    <form
      className={`flex w-full flex-col items-center gap-4 ${editing ? "" : "max-w-5xl flex-1 sm:gap-8"}`}
      onSubmit={submit}
    >
      <section
        className={`flex w-full flex-col items-center justify-center gap-4 ${editing ? "" : "flex-1 py-4 sm:gap-6 sm:py-8"}`}
      >
        {editing ? (
          <InputField
            {...subjectProps}
            variant="subject"
            placeholder="What did you draw today?"
          />
        ) : (
          <>
            <div className="grid w-full grid-cols-1 place-items-center text-center font-prompt text-4xl leading-tight text-light-on-surface dark:text-dark-on-surface text-balance wrap-anywhere sm:text-6xl lg:text-[76px]">
              <h1
                aria-hidden={custom}
                className="col-start-1 row-start-1 transition-opacity duration-240 ease-surface-enter aria-hidden:pointer-events-none aria-hidden:opacity-0 motion-reduce:transition-none"
              >
                {assignment}
              </h1>
              {custom && (
                <textarea
                  {...subjectProps}
                  autoFocus
                  rows={1}
                  className="col-start-1 row-start-1 -my-[0.125em] field-sizing-content w-full resize-none appearance-none border-0 bg-transparent px-2 py-[0.125em] text-center caret-current outline-none transition-opacity duration-240 ease-surface-enter motion-reduce:transition-none starting:opacity-0"
                />
              )}
            </div>
            {assignment && (
              <Checkbox
                checked={custom}
                onChange={(e) => update({ custom: e.target.checked })}
              >
                I drew something different from the prompt
              </Checkbox>
            )}
          </>
        )}
      </section>
      <div
        className={`flex w-full flex-col items-center gap-4 pb-1 ${editing ? "" : "max-w-2xl"}`}
      >
        <ToolPicker
          selected={tools}
          onChange={(tools) => update({ tools })}
          wrap={editing}
        />
        <div
          className={`flex w-full flex-col items-center gap-2 ${editing ? "" : "max-w-xl"}`}
        >
          {images.length > 0 && (
            <ImageTray
              images={images}
              onChange={(images) => update({ images })}
            />
          )}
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
          <div className="actions">
            <Button
              variant="upload"
              className="sm:flex-1"
              onClick={() => picker.current?.click()}
            >
              <RiUploadLine size={16} aria-hidden="true" />
              Upload Images
            </Button>
            {editing && (
              <Button
                variant="secondary"
                className="sm:flex-1"
                disabled={busy}
                onClick={cancel}
              >
                Cancel
              </Button>
            )}
            <Button
              variant="primary"
              type="submit"
              className="sm:flex-1"
              disabled={!images.length || busy}
            >
              {busy ? "Saving…" : editing ? "Save" : "Submit Check-in"}
            </Button>
          </div>
          {!images.length && (
            <small className="text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {editing
                ? "Upload at least one image to save."
                : "Upload at least one image to submit today's check-in."}
            </small>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
    </form>
  );
}
