import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCalendarLine,
  RiCloseLine,
  RiSkipLeftLine,
  RiSkipRightLine,
} from "@remixicon/react";
import { label, shift } from "@/journal";
import { useJournal } from "./journal-provider";
import { Button } from "./ui/button";

const monthLabel = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const compactDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

function monthStart(date: string, offset = 0) {
  const start = new Date(date);
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() + offset);
  return start.toISOString().slice(0, 10);
}

export default function CheckInDate({
  date,
  original,
  disabled,
  onChange,
}: {
  date: string;
  original: string;
  disabled: boolean;
  onChange: (date: string) => void;
}) {
  const {
    data: { today, occupied: dates },
  } = useJournal();
  const submitted = useMemo(() => new Set(dates), [dates]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [cursor, setCursor] = useState(date);
  const activeDay = useRef<HTMLButtonElement>(null);
  const focusDay = useRef(false);
  const month = monthStart(cursor);
  const offset = (new Date(month).getUTCDay() + 6) % 7;
  const count = new Date(shift(monthStart(month, 1), -1)).getUTCDate();

  const days = Array.from({ length: count }, (_, i) => shift(month, i));
  const available = (day: string) =>
    day <= today && (day === original || !submitted.has(day));
  const active = available(cursor) ? cursor : days.find(available);

  // Keep one tab stop in the month. Arrow keys can cross month boundaries.
  useLayoutEffect(() => {
    if (focusDay.current) activeDay.current?.focus();
    focusDay.current = false;
  }, [cursor]);

  function step(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const delta = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    let next = shift(day, delta);
    while (next >= "0001-01-01" && next <= today) {
      if (available(next)) {
        focusDay.current = true;
        setCursor(next);
        return;
      }
      next = shift(next, delta);
    }
  }

  function choose(day: string) {
    if (day !== date) onChange(day);
    dialog.current?.close();
  }

  function navigate(
    delta: number,
    name: string,
    Icon: typeof RiArrowLeftSLine,
  ) {
    const target = monthStart(month, delta);
    return (
      <Button
        variant="icon"
        className="size-9 disabled:opacity-30"
        aria-label={name}
        disabled={target > today || target < "0001-01-01"}
        onClick={() => setCursor(target)}
      >
        <Icon size={18} aria-hidden="true" />
      </Button>
    );
  }

  return (
    <>
      <Button
        compact
        className="gap-1.5 max-[410px]:px-2"
        aria-label={"Change check-in date, " + label(date)}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => {
          dialog.current?.showModal();
          if (cursor === date) activeDay.current?.focus();
          else {
            focusDay.current = true;
            setCursor(date);
          }
        }}
      >
        <RiCalendarLine size={16} aria-hidden="true" />
        <time dateTime={date} className="counter whitespace-nowrap">
          <span className="max-[368px]:hidden">{label(date)}</span>
          <span className="min-[368px]:hidden">
            {compactDate.format(new Date(date))}
          </span>
        </time>
      </Button>
      <dialog
        ref={dialog}
        aria-label="Change check-in date"
        className="m-auto w-[min(22rem,100%-2rem)] rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-4 text-light-on-surface shadow-lg backdrop:bg-light-on-surface/35 dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Change check-in date</h2>
          <Button
            variant="icon"
            className="size-9"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <RiCloseLine size={18} aria-hidden="true" />
          </Button>
        </div>
        <div className="my-2 flex items-center">
          {navigate(-12, "Previous year", RiSkipLeftLine)}
          {navigate(-1, "Previous month", RiArrowLeftSLine)}
          <span aria-live="polite" className="counter flex-1 text-center">
            {monthLabel.format(new Date(month))}
          </span>
          {navigate(1, "Next month", RiArrowRightSLine)}
          {navigate(12, "Next year", RiSkipRightLine)}
        </div>
        <div className="grid grid-cols-7 text-center">
          {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((name) => (
            <span
              key={name}
              aria-hidden="true"
              className="py-2 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              {name}
            </span>
          ))}
          {days.map((day, i) => {
            const occupied = day !== original && submitted.has(day);
            return (
              <Button
                key={day}
                variant="icon"
                className="counter h-10 aria-pressed:bg-light-primary aria-pressed:text-light-on-primary disabled:opacity-35 dark:aria-pressed:bg-dark-primary dark:aria-pressed:text-dark-on-primary"
                style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
                aria-label={
                  label(day) + (occupied ? ", already submitted" : "")
                }
                aria-pressed={date === day}
                aria-current={day === today ? "date" : undefined}
                disabled={!available(day)}
                ref={day === active ? activeDay : undefined}
                tabIndex={day === active ? 0 : -1}
                onKeyDown={(event) => step(event, day)}
                onClick={() => choose(day)}
              >
                {i + 1}
              </Button>
            );
          })}
        </div>
        <p className="mt-3 text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Future dates and days with other check-ins are unavailable.
        </p>
        <div className="mt-3 flex justify-between">
          <Button
            compact
            disabled={date === original}
            onClick={() => choose(original)}
          >
            Original date
          </Button>
          <Button
            compact
            disabled={!available(today)}
            onClick={() => choose(today)}
          >
            Today
          </Button>
        </div>
      </dialog>
    </>
  );
}
