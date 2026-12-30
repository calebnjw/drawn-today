import { RiArrowDownSLine } from "@remixicon/react";
import { lazy, Suspense, useState } from "react";

const ToolList = lazy(() => import("./tool-list"));

export default function ManageTools() {
  // Keep rename drafts and pending changes mounted after the first open.
  const [panel, setPanel] = useState<"initial" | "open" | "closed">("initial");
  const expanded = panel === "open";
  return (
    <section className="card gap-0" aria-labelledby="manage-tools">
      <h2 id="manage-tools" className="text-headline-md">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="manage-tools-panel"
          onClick={() => setPanel(expanded ? "closed" : "open")}
          className="group -my-2 flex w-full items-center justify-between gap-2 rounded-sm py-2 text-left hover:text-light-primary dark:hover:text-dark-primary"
        >
          Manage Tools
          <RiArrowDownSLine
            size={22}
            aria-hidden="true"
            className="transition-transform duration-280 ease-surface-enter group-aria-expanded:rotate-180 motion-reduce:transition-none"
          />
        </button>
      </h2>
      <p className="mt-1 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        Drag to reorder. Renaming updates past entries. Archived tools stay on
        past entries and disappear from new check-ins.
      </p>
      <div
        id="manage-tools-panel"
        inert={!expanded}
        aria-hidden={!expanded}
        className={`grid transition-[grid-template-rows,opacity] duration-280 ease-surface-enter motion-reduce:transition-none ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="min-h-0 overflow-clip [overflow-clip-margin:4px]">
          <div className="pt-4">
            {panel !== "initial" && (
              <Suspense fallback={<p role="status">Loading tools…</p>}>
                <ToolList />
              </Suspense>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
