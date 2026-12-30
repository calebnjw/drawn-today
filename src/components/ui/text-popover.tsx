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
        className={`max-w-[calc(100%-2rem)] rounded-control border border-hairline bg-surface-well p-4 text-on-surface ${className}`}
      >
        {children}
      </div>
    </>
  );
}
