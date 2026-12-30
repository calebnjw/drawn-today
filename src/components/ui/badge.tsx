import type { ReactNode } from "react";

const shape = {
  editing: "border border-hairline text-label-sm text-lamplight-text",
  count: "lw-mono border border-hairline text-on-surface-muted",
  cover: "lw-mono absolute bottom-2 left-2 bg-primary text-on-primary",
};

export function Badge({
  children,
  variant = "count",
}: {
  children: ReactNode;
  variant?: keyof typeof shape;
}) {
  return (
    <span className={`rounded-control px-2 py-1 ${shape[variant]}`}>
      {children}
    </span>
  );
}
