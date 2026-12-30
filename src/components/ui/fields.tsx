import type { ComponentProps, ReactNode } from "react";

type FieldProps = ComponentProps<"input"> & {
  variant?: "default" | "compact";
};
const fields = {
  default: "w-full rounded-sm px-4 py-2.5",
  compact: "w-32 flex-none rounded-md px-2 py-1 text-label-sm",
};

export function InputField({
  variant = "default",
  className = "",
  ...props
}: FieldProps) {
  return (
    <input {...props} className={`field ${fields[variant]} ${className}`} />
  );
}

const textareas = {
  prompt:
    "-my-[0.125em] appearance-none border-0 px-2 py-[0.125em] text-center caret-current",
  caption:
    "caption p-0 shadow-[0_1px_0] shadow-light-outline-variant focus:shadow-light-primary dark:shadow-dark-outline-variant dark:focus:shadow-dark-primary",
};

export function TextareaField({
  variant,
  className = "",
  ...props
}: ComponentProps<"textarea"> & { variant: keyof typeof textareas }) {
  return (
    <textarea
      rows={1}
      {...props}
      className={`field-sizing-content w-full resize-none bg-transparent ${textareas[variant]} ${className}`}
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
    <label className="flex cursor-pointer items-center gap-2 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-[360px]:text-xs sm:text-body-md">
      <input
        {...props}
        type="checkbox"
        className="size-4 shrink-0 accent-light-primary dark:accent-dark-primary"
      />
      {children}
    </label>
  );
}
