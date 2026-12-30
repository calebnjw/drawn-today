import Link from "next/link";
import type { ComponentProps } from "react";

const hairline =
  "border border-light-outline-variant dark:border-dark-outline-variant";
const overlay = `${hairline} rounded-full bg-light-surface-container-lowest/90 text-light-on-surface dark:bg-dark-surface-container-lowest/90 dark:text-dark-on-surface`;

const styles = {
  primary: `gap-2 rounded-sm border p-4 leading-5 disabled:opacity-50
    border-light-primary bg-light-primary text-light-on-primary
    dark:border-dark-primary dark:bg-dark-primary dark:text-dark-on-primary
    not-disabled:hover:border-light-primary-container not-disabled:hover:bg-light-primary-container
    dark:not-disabled:hover:border-dark-primary-container dark:not-disabled:hover:bg-dark-primary-container dark:not-disabled:hover:text-dark-on-primary-container`,
  upload: `gap-2 rounded-sm border p-4 leading-5
    border-light-secondary-container bg-light-secondary-container text-light-on-secondary-container enabled:hover:brightness-95
    dark:border-dark-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container
    dark:enabled:hover:border-dark-secondary dark:enabled:hover:bg-dark-secondary dark:enabled:hover:text-dark-on-secondary dark:enabled:hover:brightness-100`,
  secondary: `${hairline} gap-2 rounded-sm p-4 leading-5
    bg-light-surface-container-lowest enabled:hover:bg-light-surface-container-low
    dark:bg-dark-surface-container-lowest dark:enabled:hover:border-dark-outline dark:enabled:hover:bg-dark-surface-container-high`,
  control: `${hairline} disabled:opacity-40
    bg-light-surface-container-lowest not-disabled:hover:border-light-outline not-disabled:hover:bg-light-surface-container-low disabled:bg-light-surface-container-low
    dark:bg-dark-surface-container-low dark:not-disabled:hover:border-dark-outline dark:not-disabled:hover:bg-dark-surface-container-high dark:disabled:bg-dark-surface-container`,
  slide: `${overlay} hover:bg-light-surface-container-low dark:hover:border-dark-outline dark:hover:bg-dark-surface-container-high`,
  remove: `${overlay} hover:bg-light-error hover:text-light-on-error dark:hover:bg-dark-error dark:hover:text-dark-on-error`,
  icon: `rounded-sm text-light-on-surface-variant not-disabled:hover:bg-light-surface-container-low enabled:hover:text-light-on-surface
    dark:text-dark-on-surface-variant dark:not-disabled:hover:bg-dark-surface-container-high dark:enabled:hover:text-dark-on-surface
    aria-[current=page]:text-light-primary dark:aria-[current=page]:text-dark-primary`,
  selectedDay:
    "rounded-sm bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary",
  text: "text-xs text-light-primary enabled:hover:underline dark:text-dark-primary",
  link: "py-2 underline-offset-4 hover:underline",
};

type Variant = keyof typeof styles;
function classes(variant: Variant, extra: string, compact = false) {
  const size = compact ? "h-control-compact rounded-sm px-3 py-0 text-xs" : "";
  return `inline-flex items-center justify-center font-medium transition-colors motion-reduce:transition-none ${styles[variant]} ${size} ${extra}`;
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
  const style = inline
    ? "font-medium underline underline-offset-2 hover:text-light-primary dark:hover:text-dark-primary"
    : classes("link", "");
  return (
    <a
      {...props}
      target="_blank"
      rel="noopener"
      className={`${style} ${className}`}
    />
  );
}
