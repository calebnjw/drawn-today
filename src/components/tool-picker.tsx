import { Chip, InputField } from "@calebnjw/index";
import { RiAddLine } from "@remixicon/react";
import { useState } from "react";

import type { ToolSelection } from "@/journal";
import { useJournal } from "./journal-provider";

export default function ToolPicker({
  selected,
  onChange,
  savedIds,
}: {
  selected: ToolSelection[];
  onChange: (tools: ToolSelection[]) => void;
  savedIds?: string[];
}) {
  const {
    data: { catalog },
  } = useJournal();
  const [adding, setAdding] = useState(false);
  const selectedIds = new Map(
    selected.flatMap((t) => ("id" in t ? [[t.id, t] as const] : [])),
  );
  const options = [
    ...selected.flatMap((t) =>
      "name" in t ? [{ label: t.name, value: t }] : [],
    ),
    ...catalog
      .filter((t) => t.active || selectedIds.has(t.id))
      .map((t) => ({
        label: t.name,
        value: selectedIds.get(t.id) ?? { id: t.id },
      })),
  ];
  // Keep the saved chips in their original positions while toggling tools.
  if (savedIds) {
    const positions = new Map(savedIds.map((id, i) => [id, i]));
    const position = (tool: ToolSelection) =>
      "id" in tool
        ? (positions.get(tool.id) ?? savedIds.length)
        : savedIds.length;
    options.sort((a, b) => position(a.value) - position(b.value));
  }
  function commit(value: string) {
    setAdding(false);
    const name = value.trim();
    if (!name) return;
    const match = catalog.find(
      (t) => t.name.toLowerCase() === name.toLowerCase(),
    );
    if (match) {
      if (!selectedIds.has(match.id))
        onChange([...selected, { id: match.id, restore: !match.active }]);
    } else if (
      !selected.some(
        (t) => "name" in t && t.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      onChange([...selected, { name }]);
    }
  }
  const addTool = adding ? (
    <InputField
      autoFocus
      className="w-32 flex-none"
      maxLength={80}
      aria-label="New tool"
      placeholder="Tool name…"
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape") {
          e.currentTarget.value = "";
          setAdding(false);
        }
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  ) : (
    <Chip variant="assist" onClick={() => setAdding(true)}>
      <RiAddLine size={16} aria-hidden="true" />
      Add tool
    </Chip>
  );
  // Extend the scroll area by 4px on each side for the keyboard focus outline.
  return (
    <div
      role="group"
      aria-label="Tools and mediums"
      className="-m-1 flex max-w-[calc(100%+0.5rem)] scroll-px-1 items-center gap-2 overflow-x-auto overscroll-x-contain p-1"
    >
      {addTool}
      {options.map(({ label, value: tool }) => {
        const active = selected.includes(tool);
        return (
          <Chip
            variant="filter"
            className="max-w-none shrink-0 whitespace-nowrap"
            key={"id" in tool ? tool.id : "new:" + tool.name}
            selected={active}
            onClick={() =>
              onChange(
                active
                  ? selected.filter((t) => t !== tool)
                  : [...selected, tool],
              )
            }
          >
            {label}
          </Chip>
        );
      })}
    </div>
  );
}
