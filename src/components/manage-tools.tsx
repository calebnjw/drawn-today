import { RiArrowUpLine, RiArrowDownLine, RiEditLine } from "@remixicon/react";
import { useState } from "react";
import type { ToolAction } from "@/journal";
import { useJournal } from "./journal-provider";
import { Button } from "./ui/button";
import { InputField } from "./ui/fields";

export default function ManageTools() {
  const {
    data: { catalog },
    changeTool,
  } = useJournal();
  const [editing, setEditing] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function change(id: string, operation: ToolAction, name?: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await changeTool(id, operation, name);
      setEditing("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="manage-tools">
      <div>
        <h2 id="manage-tools" className="text-headline-md">
          Manage Tools
        </h2>
        <p className="mt-1 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Renaming updates past entries. Retired tools stay on past entries and
          disappear from new check-ins.
        </p>
      </div>
      <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
        {catalog.map(({ id, name, active }, i) => (
          <li key={id} className="flex min-h-12 items-center gap-1 py-1">
            {editing === id ? (
              <form
                className="flex w-full items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const value = String(
                    new FormData(e.currentTarget).get("name"),
                  ).trim();
                  if (!value) return setError("Enter a tool name.");
                  void change(id, "rename", value);
                }}
              >
                <InputField
                  name="name"
                  className="min-w-0"
                  aria-label={"Rename " + name}
                  autoFocus
                  required
                  maxLength={80}
                  defaultValue={name}
                />
                <Button
                  type="submit"
                  className="rounded-sm px-3 py-2"
                  disabled={busy}
                >
                  Save
                </Button>
                <Button
                  variant="text"
                  className="p-2"
                  disabled={busy}
                  onClick={() => {
                    setEditing("");
                    setError("");
                  }}
                >
                  Cancel
                </Button>
              </form>
            ) : (
              <>
                <div className="min-w-0 flex-1 wrap-anywhere">
                  {name}
                  {!active && (
                    <span className="ml-2 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Retired
                    </span>
                  )}
                </div>
                <Button
                  variant="icon"
                  className="size-10 shrink-0 disabled:opacity-30"
                  disabled={busy || !!editing || i === 0}
                  aria-label={"Move " + name + " up"}
                  onClick={() => change(id, "up")}
                >
                  <RiArrowUpLine size={17} aria-hidden="true" />
                </Button>
                <Button
                  variant="icon"
                  className="size-10 shrink-0 disabled:opacity-30"
                  disabled={busy || !!editing || i === catalog.length - 1}
                  aria-label={"Move " + name + " down"}
                  onClick={() => change(id, "down")}
                >
                  <RiArrowDownLine size={17} aria-hidden="true" />
                </Button>
                <Button
                  variant="icon"
                  className="size-10 shrink-0 disabled:opacity-30"
                  disabled={busy || !!editing}
                  aria-label={"Rename " + name}
                  onClick={() => {
                    setEditing(id);
                    setError("");
                  }}
                >
                  <RiEditLine size={17} aria-hidden="true" />
                </Button>
                <Button
                  variant="text"
                  className="h-10 w-14 shrink-0 disabled:opacity-40"
                  disabled={busy || !!editing}
                  aria-label={(active ? "Retire " : "Restore ") + name}
                  onClick={() => change(id, active ? "retire" : "restore")}
                >
                  {active ? "Retire" : "Restore"}
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
