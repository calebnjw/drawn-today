import { RiCloseLine } from "@remixicon/react";
import type { ComponentProps } from "react";
import { Button } from "./button";

type DialogProps = Pick<
  ComponentProps<"dialog">,
  "children" | "ref" | "onClose"
> & {
  label: string;
  variant: "panel" | "card";
  closeLabel?: string;
};

export function Dialog({
  label,
  variant,
  closeLabel = "Close",
  children,
  ...props
}: DialogProps) {
  const panel = variant === "panel";
  const frame = panel
    ? "w-[min(22rem,100%-2rem)] border border-hairline bg-surface-well p-4"
    : "w-[min(448px,100%-32px)] bg-transparent";
  const close = (
    <Button
      variant="icon"
      className={panel ? "size-9" : "absolute top-2 right-2 size-7"}
      aria-label={closeLabel}
      onClick={(event) => event.currentTarget.closest("dialog")?.close()}
    >
      <RiCloseLine size={18} aria-hidden="true" />
    </Button>
  );
  return (
    <dialog
      {...props}
      aria-label={label}
      className={`m-auto rounded-control text-on-surface backdrop:bg-on-surface/35 dark:backdrop:bg-surface/75 ${frame}`}
    >
      {panel && (
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-base">{label}</h2>
          {close}
        </div>
      )}
      {children}
      {!panel && close}
    </dialog>
  );
}
