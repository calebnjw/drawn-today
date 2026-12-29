import type { ReactNode } from "react";

type ChipProps = { children: ReactNode } & (
  | { variant: "tag" }
  | { variant: "assist"; onClick: () => void }
  | {
      variant: "filter";
      selected: boolean;
      wrap?: boolean;
      onClick: () => void;
    }
);

const base =
  "inline-flex items-center rounded-md border px-2 py-1 text-label-sm";
const neutral =
  "border-light-outline-variant text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface";

export function Chip(props: ChipProps) {
  if (props.variant === "tag")
    return (
      <span
        className={`${base} ${neutral} bg-light-surface-container-low wrap-anywhere`}
      >
        {props.children}
      </span>
    );
  const style =
    props.variant === "assist"
      ? "gap-1 border-dashed border-light-outline bg-light-surface-container-low text-light-primary hover:border-light-primary dark:border-dark-outline dark:bg-dark-surface-container-low dark:text-dark-primary dark:hover:border-dark-primary dark:hover:bg-dark-surface-container-high"
      : props.selected
        ? "border-light-primary bg-light-primary text-light-on-primary hover:bg-light-primary-container dark:border-dark-primary dark:bg-dark-primary dark:text-dark-on-primary dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container"
        : `${neutral} bg-light-surface-container-lowest hover:bg-light-surface-container-low dark:hover:border-dark-outline dark:hover:bg-dark-surface-container-high`;
  return (
    <button
      type="button"
      className={`${base} ${props.variant === "filter" && props.wrap ? "max-w-full text-left wrap-anywhere" : "shrink-0 whitespace-nowrap"} transition-colors ${style}`}
      aria-pressed={props.variant === "filter" ? props.selected : undefined}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

export function Tags({
  tools,
  center = false,
}: {
  tools: string[];
  center?: boolean;
}) {
  if (!tools.length) return null;
  return (
    <div className={`flex flex-wrap gap-2 ${center ? "justify-center" : ""}`}>
      {tools.map((tool) => (
        <Chip variant="tag" key={tool}>
          {tool}
        </Chip>
      ))}
    </div>
  );
}
