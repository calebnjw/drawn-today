import { RiCheckLine } from "@remixicon/react";
import type { ComponentProps, ReactNode } from "react";

export function InputField({
  variant = "default",
  className = "",
  ...props
}: ComponentProps<"input"> & { variant?: "default" | "compact" }) {
  const size = variant === "compact" ? "w-32 flex-none" : "";
  return <input {...props} className={`lw-input ${size} ${className}`} />;
}

export function TextareaField({
  variant = "default",
  className = "",
  ...props
}: ComponentProps<"textarea"> & { variant?: "default" | "floating" }) {
  const field =
    variant === "floating"
      ? "-my-[0.125em] w-full appearance-none border-0 bg-transparent py-[0.125em] caret-current"
      : "lw-input";
  return (
    <textarea
      rows={1}
      {...props}
      className={`${field} field-sizing-content resize-none ${className}`}
    />
  );
}

export function Checkbox({
  children,
  ...props
}: Omit<ComponentProps<"input">, "type" | "className" | "children"> & {
  children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-body-md text-on-surface-muted max-[360px]:text-xs">
      <span className="relative flex shrink-0">
        <input
          {...props}
          type="checkbox"
          className="lw-control peer size-4 cursor-pointer appearance-none border border-on-surface-muted checked:border-signal checked:bg-signal hover:border-signal"
        />
        <RiCheckLine
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute hidden text-on-signal peer-checked:block"
        />
      </span>
      {children}
    </label>
  );
}
