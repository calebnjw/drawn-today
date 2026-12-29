import type { ReactNode } from "react";

const shape = {
  editing: "rounded-md px-2 py-1 text-label-sm",
  count: "counter rounded-full px-2 py-0.5",
  day: "counter grid size-6 place-items-center rounded-full",
  cover: "counter absolute bottom-2 left-2 rounded-md px-2 py-0.5",
};
export function Badge({
  children,
  variant = "count",
}: {
  children: ReactNode;
  variant?: keyof typeof shape;
}) {
  const tone =
    variant === "editing" || variant === "count"
      ? "dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container"
      : "dark:bg-dark-tertiary dark:text-dark-on-tertiary";
  return (
    <span
      className={`bg-light-tertiary-container text-light-on-tertiary-container ${tone} ${shape[variant]}`}
    >
      {children}
    </span>
  );
}
