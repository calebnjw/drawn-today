import type { ComponentProps, ReactNode } from "react";

type FieldProps = ComponentProps<"input"> & {
  variant?: "default" | "subject" | "compact";
};
const fields = {
  default: "w-full rounded-sm px-4 py-2.5",
  subject: "w-full rounded-sm p-4 text-lg",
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

export function Checkbox({
  children,
  ...props
}: Omit<ComponentProps<"input">, "type" | "className" | "children"> & {
  children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-[360px]:text-xs sm:text-body-md">
      <input
        {...props}
        type="checkbox"
        className="size-4 shrink-0 accent-light-primary dark:accent-dark-primary"
      />
      {children}
    </label>
  );
}
