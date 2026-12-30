import { useId, type ReactNode } from "react";
import { Button } from "./button";

export function TextPopover({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <>
      <Button variant="link" popoverTarget={id}>
        {label}
      </Button>
      <div
        id={id}
        popover="auto"
        className={`max-w-[calc(100%-2rem)] rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-4 py-3 text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface ${className}`}
      >
        {children}
      </div>
    </>
  );
}
