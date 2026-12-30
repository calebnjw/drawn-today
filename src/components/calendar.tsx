"use client";

import { Button } from "@calebnjw/index";
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCalendarEventLine,
  RiSkipLeftLine,
  RiSkipRightLine,
} from "@remixicon/react";
import { useRouter } from "next/navigation";
import { label, shift } from "@/journal";
import { useJournal } from "./journal-provider";

const arrow = "size-9 shrink-0";
const navigationIcon = { size: 18, "aria-hidden": true };
// A weekday, the gap and the 24px date marker need 56px inside the padding.
const dayLabel =
  "inline-flex flex-col items-center @min-[3.5rem]:flex-row @min-[3.5rem]:gap-2";

// Keep each mobile label's last date when a new day mounts its own calendar.
const PreviousDays = createContext<
  (slot: number, date: string) => string | undefined
>(() => undefined);

export function CalendarHistory({ children }: { children: ReactNode }) {
  const days = useRef<string[]>([]);
  const remember = useCallback((slot: number, date: string) => {
    const from = days.current[slot];
    days.current[slot] = date;
    return from;
  }, []);
  return <PreviousDays value={remember}>{children}</PreviousDays>;
}

function MobileDayLabel({
  slot,
  date,
  children,
}: {
  slot: number;
  date: string;
  children: ReactNode;
}) {
  const remember = useContext(PreviousDays);
  const labelRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const from = remember(slot, date);
    const node = labelRef.current;
    if (
      !node?.offsetWidth ||
      !from ||
      from === date ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;

    const animation = node.animate(
      [
        { transform: `translateX(${date > from ? 10 : -10}px)`, opacity: 0.25 },
        { transform: "translateX(0)", opacity: 1 },
      ],
      {
        duration: 180,
        easing: getComputedStyle(node).getPropertyValue("--ease-enter").trim(),
      },
    );
    return () => animation.cancel();
  }, [date, remember, slot]);

  return (
    <span ref={labelRef} className={dayLabel}>
      {children}
    </span>
  );
}

export default function Calendar({ selected }: { selected?: string }) {
  const {
    data: { today, calendar, assignments },
  } = useJournal();
  const date = selected ?? today;
  const router = useRouter();
  const monday = shift(date, -((new Date(date).getUTCDay() + 6) % 7));
  const previousDay = shift(date, -1);
  const nextDay = shift(date, 1);
  const [hover, setHover] = useState<string>();
  const tip = useRef<HTMLDivElement>(null);
  const tooltipId = useId();

  function go(key: string) {
    setHover(undefined);
    if (key !== date) router.push(key >= today ? "/" : `/journal/${key}`);
  }
  function position(x: number, y: number) {
    if (!tip.current) return;
    // eslint-disable-next-line no-restricted-syntax -- Follow pointer and keyboard coordinates.
    const style = tip.current.style;
    style.left = Math.min(x + 14, window.innerWidth - 288) + "px";
    style.top = y + 18 + "px";
  }
  function day(key: string, mobileSlot?: number) {
    const mobile = mobileSlot !== undefined;
    const number = key.slice(-2);
    const submitted = !!calendar[key];
    const content = (
      <>
        <span>{label(key, true)}</span>
        <span
          className="calendar-number"
          data-submitted={submitted || undefined}
        >
          {number}
        </span>
      </>
    );
    return (
      <Button
        key={mobileSlot ?? key}
        variant="plain"
        className="index-mono calendar-day @container min-h-12 min-w-0 flex-1 overflow-hidden px-4 py-1.5 max-[360px]:px-2 sm:max-md:px-2"
        aria-label={label(key) + (submitted ? ", submitted" : "")}
        aria-pressed={key === date}
        aria-describedby={!mobile && hover === key ? tooltipId : undefined}
        disabled={key > today}
        onClick={() => go(key)}
        onMouseEnter={(e) => {
          if (!mobile && key <= today) {
            position(e.clientX, e.clientY);
            setHover(key);
          }
        }}
        onMouseMove={(e) => {
          if (!mobile) position(e.clientX, e.clientY);
        }}
        onFocus={(e) => {
          if (mobile || !e.currentTarget.matches(":focus-visible")) return;
          const { x, bottom } = e.currentTarget.getBoundingClientRect();
          position(x, bottom);
          setHover(key);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setHover(undefined);
        }}
        onMouseLeave={() => setHover(undefined)}
        onBlur={() => setHover(undefined)}
      >
        {mobile ? (
          <MobileDayLabel slot={mobileSlot} date={key}>
            {content}
          </MobileDayLabel>
        ) : (
          <span className={dayLabel}>{content}</span>
        )}
      </Button>
    );
  }
  return (
    <div className="border-b border-hairline">
      <div className="shell-width py-4">
        <div
          role="group"
          aria-label="Week navigation"
          className="hidden items-center gap-2 sm:flex"
        >
          <div className="flex gap-1">
            <Button
              variant="icon"
              className={arrow}
              aria-label="Previous week"
              onClick={() => go(shift(date, -7))}
            >
              <RiSkipLeftLine {...navigationIcon} />
            </Button>
            <Button
              variant="icon"
              className={arrow}
              aria-label="Previous day"
              onClick={() => go(previousDay)}
            >
              <RiArrowLeftSLine {...navigationIcon} />
            </Button>
          </div>
          <div className="flex flex-1 gap-1">
            {Array.from({ length: 7 }, (_, i) => day(shift(monday, i)))}
          </div>
          <div className="flex gap-1">
            <Button
              variant="icon"
              className={arrow}
              aria-label="Next day"
              disabled={date === today}
              onClick={() => go(nextDay)}
            >
              <RiArrowRightSLine {...navigationIcon} />
            </Button>
            <Button
              variant="icon"
              className={arrow}
              aria-label="Next week"
              disabled={shift(monday, 7) > today}
              onClick={() => go(shift(date, 7))}
            >
              <RiSkipRightLine {...navigationIcon} />
            </Button>
          </div>
          <Button
            compact
            className="ml-2 gap-1.5"
            disabled={date === today}
            onClick={() => go(today)}
          >
            <RiCalendarEventLine size={16} aria-hidden="true" />
            Today
          </Button>
        </div>
        <div
          role="group"
          aria-label="Three-day navigation"
          className="flex w-full items-center gap-2 text-xs sm:hidden"
        >
          <Button
            variant="icon"
            className={arrow}
            aria-label="Previous day"
            onClick={() => go(previousDay)}
          >
            <RiArrowLeftSLine {...navigationIcon} />
          </Button>
          <div className="flex min-w-0 flex-1 gap-1">
            {[previousDay, date, nextDay].map((key, slot) => day(key, slot))}
          </div>
          <Button
            variant="icon"
            className={arrow}
            aria-label="Next day"
            disabled={date === today}
            onClick={() => go(nextDay)}
          >
            <RiArrowRightSLine {...navigationIcon} />
          </Button>
          <Button
            className="size-9 shrink-0"
            aria-label="Back to today"
            title="Back to today"
            disabled={date === today}
            onClick={() => go(today)}
          >
            <RiCalendarEventLine {...navigationIcon} />
          </Button>
        </div>
      </div>
      <div
        id={tooltipId}
        ref={tip}
        role="tooltip"
        hidden={!hover}
        className="pointer-events-none fixed z-10 max-h-[75vh] max-w-[272px] index-frame px-4 py-3 text-body-md wrap-anywhere text-on-surface max-sm:hidden"
      >
        {hover &&
          (calendar[hover] ??
            assignments[hover] ??
            (hover === today
              ? "Draw your own subject"
              : "No check-in on this day"))}
      </div>
    </div>
  );
}
