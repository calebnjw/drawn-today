import { RiArrowDownSLine } from "@remixicon/react";
import { lazy, Suspense, useState } from "react";

const ToolList = lazy(() => import("./tool-list"));

export default function ManageTools() {
  // Keep rename drafts and pending changes mounted after the first open.
  const [panel, setPanel] = useState<"initial" | "open" | "closed">("initial");
  const expanded = panel === "open";
  return (
    <section className="index-card gap-0" aria-labelledby="manage-tools">
      <h2 id="manage-tools" className="font-medium">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="manage-tools-panel"
          onClick={() => setPanel(expanded ? "closed" : "open")}
          className="group -my-2 flex w-full items-center justify-between gap-2 index-control py-2 text-left hover:text-signal"
        >
          Manage Tools
          <RiArrowDownSLine
            size={16}
            aria-hidden="true"
            className="transition-transform duration-(--duration-enter) ease-(--ease-enter) group-aria-expanded:rotate-180 motion-reduce:transition-none"
          />
        </button>
      </h2>
      <p className="mt-1 index-helper">
        Drag to reorder. Renaming updates past entries. Archived tools stay on
        past entries and disappear from new check-ins.
      </p>
      <div
        id="manage-tools-panel"
        inert={!expanded}
        aria-hidden={!expanded}
        className={`grid transition-[grid-template-rows,opacity] duration-(--duration-enter) ease-(--ease-enter) motion-reduce:transition-none ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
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
