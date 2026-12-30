"use client";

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
  RiSkipLeftLine,
  RiSkipRightLine,
} from "@remixicon/react";
import { label, shift, type Snapshot } from "@/journal";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";

type Props = { date: string; data: Snapshot; select: (key: string) => void };
const arrow = "h-10 w-8 rounded-lg lg:w-10";
const slide = "h-12 w-11 rounded-lg";
const navigationIcon = { size: "1.5em", "aria-hidden": true };

// Keep each mobile label's last date when a new day mounts its own header.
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
        duration: 200,
        easing: getComputedStyle(node)
          .getPropertyValue("--ease-surface-enter")
          .trim(),
      },
    );
    return () => animation.cancel();
  }, [date, remember, slot]);

  return (
    <span
      ref={labelRef}
      className="inline-flex items-center gap-1.5 max-[360px]:gap-px"
    >
      {children}
    </span>
  );
}

export default function Calendar({
  date,
  data: { today, calendar, assignments },
  select,
}: Props) {
  const monday = shift(date, -((new Date(date).getUTCDay() + 6) % 7));
  const previousDay = shift(date, -1);
  const nextDay = shift(date, 1);
  const [hover, setHover] = useState<string>();
  const tip = useRef<HTMLDivElement>(null);
  const tooltipId = useId();

  function go(key: string) {
    setHover(undefined);
    select(key > today ? today : key);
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
    const number = Number(key.slice(-2));
    const submitted = !!calendar[key];
    const content = (
      <>
        {label(key, true)}
        {submitted ? (
          <Badge variant="day">{number}</Badge>
        ) : (
          <span className="counter grid size-6 place-items-center text-light-on-surface dark:text-dark-on-surface">
            {number}
          </span>
        )}
      </>
    );
    return (
      <Button
        key={mobileSlot ?? key}
        className={`min-w-0 flex-1 rounded-lg text-light-on-surface-variant dark:text-dark-on-surface-variant
          aria-pressed:border-2 aria-pressed:border-light-primary aria-pressed:bg-light-surface-container-low aria-pressed:text-light-primary
          dark:aria-pressed:border-dark-primary dark:aria-pressed:bg-dark-surface-container-high dark:aria-pressed:text-dark-primary
          aria-pressed:enabled:hover:border-light-primary dark:aria-pressed:enabled:hover:border-dark-primary
          ${mobile ? "h-12 overflow-hidden" : "h-10 gap-px lg:gap-1.5"}`}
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
          content
        )}
      </Button>
    );
  }
  return (
    <>
      <div
        role="group"
        aria-label="Week navigation"
        className="hidden items-center gap-2 text-xs sm:flex lg:absolute lg:inset-x-28 lg:top-2 lg:mx-auto lg:max-w-[820px]"
      >
        <div className="flex gap-1">
          <Button
            className={arrow}
            aria-label="Previous week"
            onClick={() => go(shift(date, -7))}
          >
            <RiSkipLeftLine {...navigationIcon} />
          </Button>
          <Button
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
            className={arrow}
            aria-label="Next day"
            disabled={date === today}
            onClick={() => go(nextDay)}
          >
            <RiArrowRightSLine {...navigationIcon} />
          </Button>
          <Button
            className={arrow}
            aria-label="Next week"
            disabled={shift(monday, 7) > today}
            onClick={() => go(shift(date, 7))}
          >
            <RiSkipRightLine {...navigationIcon} />
          </Button>
        </div>
        <Button
          className="h-10 rounded-lg px-3"
          disabled={date === today}
          onClick={() => go(today)}
        >
          Today
        </Button>
      </div>
      <div
        role="group"
        aria-label="Three-day navigation"
        className="flex w-full items-center gap-2 text-xs sm:hidden"
      >
        <Button
          className={slide}
          aria-label="Previous day"
          onClick={() => go(previousDay)}
        >
          <RiArrowLeftSLine {...navigationIcon} />
        </Button>
        <div className="flex min-w-0 flex-1 gap-1">
          {[previousDay, date, nextDay].map((key, slot) => day(key, slot))}
        </div>
        <Button
          className={slide}
          aria-label="Next day"
          disabled={date === today}
          onClick={() => go(nextDay)}
        >
          <RiArrowRightSLine {...navigationIcon} />
        </Button>
      </div>
      <div
        id={tooltipId}
        ref={tip}
        role="tooltip"
        hidden={!hover}
        className="pointer-events-none fixed z-10 max-h-[75vh] max-w-[272px] overflow-hidden rounded-lg border border-light-on-surface bg-light-surface-container-lowest px-4 py-3 text-center font-prompt text-2xl wrap-anywhere text-light-on-surface dark:border-dark-on-surface-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface max-sm:hidden"
      >
        {hover &&
          (calendar[hover] ??
            assignments[hover] ??
            (hover === today
              ? "Draw your own subject"
              : "No check-in on this day"))}
      </div>
    </>
  );
}
