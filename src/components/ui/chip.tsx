import type { ReactNode } from "react";

type ChipProps = { children: ReactNode } & (
  | { variant: "tag" }
  | { variant: "assist"; onClick: () => void }
  | {
      variant: "filter";
      selected: boolean;
      onClick: () => void;
    }
);

const base =
  "lw-control inline-flex items-center border px-3 py-2 text-label-sm";
const neutral = "border-hairline bg-surface-well text-on-surface";

export function Chip(props: ChipProps) {
  if (props.variant === "tag")
    return (
      <span className={`${base} ${neutral} wrap-anywhere`}>
        {props.children}
      </span>
    );
  const style =
    props.variant === "assist"
      ? "gap-1 border-dashed border-hairline text-on-surface-muted hover:border-signal hover:text-signal"
      : props.selected
        ? "border-signal bg-signal text-on-signal"
        : `${neutral} hover:border-signal`;
  return (
    <button
      type="button"
      className={`${base} ${props.variant === "filter" ? "max-w-full text-left wrap-anywhere" : "shrink-0 whitespace-nowrap"} ${style}`}
      aria-pressed={props.variant === "filter" ? props.selected : undefined}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

export function Tags({ tools }: { tools: string[] }) {
  if (!tools.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {tools.map((tool) => (
        <Chip variant="tag" key={tool}>
          {tool}
        </Chip>
      ))}
    </div>
  );
}
