import { RiAddLine } from "@remixicon/react";
import { useState } from "react";
import { Chip } from "./ui/chip";
import { InputField } from "./ui/fields";

import type { ToolSelection } from "@/journal";
import { useJournal } from "./journal-provider";

export default function ToolPicker({
  selected,
  onChange,
  wrap,
}: {
  selected: ToolSelection[];
  onChange: (tools: ToolSelection[]) => void;
  wrap: boolean;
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
  return (
    <div
      role="group"
      aria-label="Tools and mediums"
      className={`flex max-w-full items-center gap-1 p-1 ${wrap ? "flex-wrap" : "overflow-x-auto [scrollbar-width:thin]"}`}
    >
      {adding ? (
        <InputField
          autoFocus
          variant="compact"
          maxLength={80}
          aria-label="New tool"
          placeholder="Tool name..."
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
          <RiAddLine size={14} aria-hidden="true" />
          Add tool
        </Chip>
      )}
      {options.map(({ label, value: tool }) => {
        const active = selected.includes(tool);
        return (
          <Chip
            variant="filter"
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
