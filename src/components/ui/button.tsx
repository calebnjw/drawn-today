import Link from "next/link";
import type { ComponentProps } from "react";

const overlay = "border border-hairline bg-surface text-on-surface";
const action = "gap-2 border";
const styles = {
  primary: `${action} border-primary bg-primary text-on-primary not-disabled:hover:border-signal not-disabled:hover:bg-signal not-disabled:hover:text-on-signal`,
  upload: `${action} border-hairline bg-surface-well text-on-surface enabled:hover:border-signal enabled:hover:text-signal`,
  secondary: `${action} border-hairline bg-surface not-disabled:hover:border-signal not-disabled:hover:text-signal`,
  control: `${overlay} not-disabled:hover:border-signal not-disabled:hover:text-signal`,
  slide: `${overlay} not-disabled:hover:bg-surface-well`,
  remove: `${overlay} hover:border-alert hover:bg-alert hover:text-on-alert`,
  icon: "text-on-surface-muted not-disabled:hover:bg-surface-well not-disabled:hover:text-on-surface",
  theme: "lw-nav-link -my-2 min-h-8 w-12",
  day: "border border-transparent text-on-surface-muted enabled:hover:bg-surface-well enabled:hover:text-on-surface aria-pressed:border-signal aria-pressed:bg-surface-well aria-pressed:text-signal",
  selectedDay: "bg-signal text-on-signal",
  text: "lw-link text-xs text-on-surface",
  link: "lw-link",
};

type Variant = keyof typeof styles;
function classes(variant: Variant, extra: string, compact = false) {
  const size = compact
    ? "h-control-compact px-3 py-0 text-xs"
    : variant === "primary" || variant === "secondary" || variant === "upload"
      ? "px-5 py-3 text-body-md"
      : "";
  return `lw-control inline-flex items-center justify-center disabled:opacity-40 ${styles[variant]} ${size} ${extra}`;
}

export function Button({
  variant = "control",
  type = "button",
  compact = false,
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: Variant; compact?: boolean }) {
  return (
    <button
      {...props}
      type={type}
      className={classes(variant, className, compact)}
    />
  );
}

export function ButtonLink({
  className = "",
  variant = "primary",
  compact = false,
  ...props
}: ComponentProps<typeof Link> & {
  variant?: "primary" | "control" | "icon";
  compact?: boolean;
}) {
  return <Link {...props} className={classes(variant, className, compact)} />;
}

export function ExternalLink({
  className = "",
  inline = false,
  ...props
}: Omit<ComponentProps<"a">, "target" | "rel"> & {
  href: string;
  inline?: boolean;
}) {
  const style = inline ? "lw-link font-medium" : classes("link", "");
  return (
    <a
      {...props}
      target="_blank"
      rel="noopener"
      className={`${style} ${className}`}
    />
  );
}
