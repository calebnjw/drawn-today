import { RiAddLine } from "@remixicon/react";
import { useState } from "react";
import { Chip } from "./ui/chip";
import { InputField } from "./ui/fields";

const defaults = [
  "Graphite Pencil",
  "Watercolor",
  "Pen & Ink",
  "Colored Pencils",
  "Digital",
];

export default function ToolPicker({
  selected,
  onChange,
  wrap,
}: {
  selected: string[];
  onChange: (tools: string[]) => void;
  wrap: boolean;
}) {
  const [options, setOptions] = useState(() =>
    Array.from(new Set([...defaults, ...selected])),
  );
  const [adding, setAdding] = useState(false);
  function commit(value: string) {
    setAdding(false);
    const text = value.trim();
    if (!text) return;
    const existing = options.find(
      (t) => t.toLowerCase() === text.toLowerCase(),
    );
    if (!existing) setOptions([text, ...options]);
    onChange(Array.from(new Set([...selected, existing || text])));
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
      {options.map((tool) => {
        const active = selected.includes(tool);
        return (
          <Chip
            variant="filter"
            key={tool}
            selected={active}
            onClick={() =>
              onChange(
                active
                  ? selected.filter((t) => t !== tool)
                  : [...selected, tool],
              )
            }
          >
            {tool}
          </Chip>
        );
      })}
    </div>
  );
}
