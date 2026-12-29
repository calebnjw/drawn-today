import { useId, useRef, useState } from "react";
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
const arrow = "h-10 w-8 rounded-lg wide:w-10";
const slide = "h-12 w-11 rounded-lg";
const navigationIcon = { size: "1.5em", "aria-hidden": true };

export default function Calendar({
  date,
  data: { today, entries, assignments },
  select,
}: Props) {
  const monday = shift(date, -((new Date(date).getUTCDay() + 6) % 7));
  // Anchor mobile groups to yesterday / today / tomorrow, including on history navigation.
  const daysAgo = (Date.parse(today) - Date.parse(date)) / 86400000;
  const start = shift(today, -1 - 3 * Math.floor((daysAgo + 1) / 3));
  const [hover, setHover] = useState<string>();
  const tip = useRef<HTMLDivElement>(null);
  const tooltipId = useId();

  function go(key: string) {
    setHover(undefined);
    select(key > today ? today : key);
  }
  function position(x: number, y: number) {
    if (!tip.current) return;
    tip.current.style.left = Math.min(x + 14, window.innerWidth - 288) + "px";
    tip.current.style.top = y + 18 + "px";
  }
  function day(key: string, mobile: boolean) {
    const number = Number(key.slice(-2));
    const submitted = !!entries[key];
    return (
      <Button
        key={key}
        className={`min-w-0 flex-1 rounded-lg text-light-on-surface-variant dark:text-dark-on-surface-variant
          aria-pressed:border-2 aria-pressed:border-light-primary aria-pressed:bg-light-surface-container-low aria-pressed:text-light-primary
          dark:aria-pressed:border-dark-primary dark:aria-pressed:bg-dark-surface-container-high dark:aria-pressed:text-dark-primary
          aria-pressed:enabled:hover:border-light-primary dark:aria-pressed:enabled:hover:border-dark-primary
          ${mobile ? "h-12 gap-1.5 max-[360px]:gap-px" : "h-10 gap-px wide:gap-1.5"}`}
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
        {label(key, true)}
        {submitted ? (
          <Badge variant="day">{number}</Badge>
        ) : (
          <span className="counter grid size-6 place-items-center text-light-on-surface dark:text-dark-on-surface">
            {number}
          </span>
        )}
      </Button>
    );
  }
  return (
    <>
      <div
        role="group"
        aria-label="Week navigation"
        className="order-3 hidden w-full items-center gap-1 text-xs sm:flex lg:absolute lg:left-1/2 lg:w-[calc(100%-388px)] lg:-translate-x-1/2 wide:w-[min(820px,calc(100%-420px))] wide:gap-2"
      >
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
          onClick={() => go(shift(date, -1))}
        >
          <RiArrowLeftSLine {...navigationIcon} />
        </Button>
        <div className="flex flex-1 gap-1 wide:mx-2">
          {Array.from({ length: 7 }, (_, i) => day(shift(monday, i), false))}
        </div>
        <Button
          className={arrow}
          aria-label="Next day"
          disabled={date === today}
          onClick={() => go(shift(date, 1))}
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
        <Button
          className="ml-1 h-10 rounded-lg px-3 wide:ml-0"
          disabled={date === today}
          onClick={() => go(today)}
        >
          Today
        </Button>
      </div>
      <div
        role="group"
        aria-label="Three-day navigation"
        className="order-3 flex w-full items-center gap-1.5 text-xs sm:hidden"
      >
        <Button
          className={slide}
          aria-label="Previous three days"
          onClick={() => go(shift(date, -3))}
        >
          <RiArrowLeftSLine {...navigationIcon} />
        </Button>
        {Array.from({ length: 3 }, (_, i) => day(shift(start, i), true))}
        <Button
          className={slide}
          aria-label="Next three days"
          disabled={shift(start, 3) > today}
          onClick={() => go(shift(date, 3))}
        >
          <RiArrowRightSLine {...navigationIcon} />
        </Button>
      </div>
      <div
        id={tooltipId}
        ref={tip}
        role="tooltip"
        hidden={!hover}
        className="pointer-events-none fixed z-10 max-h-[75vh] max-w-[272px] overflow-hidden rounded-lg border border-light-on-surface bg-light-surface-container-lowest px-4 py-3 text-center font-prompt text-base wrap-anywhere text-light-on-surface dark:border-dark-on-surface-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface max-sm:hidden"
      >
        {hover &&
          (entries[hover]?.prompt ??
            assignments[hover] ??
            (hover === today
              ? "Draw your own subject"
              : "No check-in on this day"))}
        {hover && !!entries[hover]?.tools.length && (
          <span className="mt-1 block font-sans text-label-sm text-light-primary dark:text-dark-primary">
            {entries[hover].tools.join(" · ")}
          </span>
        )}
      </div>
    </>
  );
}
