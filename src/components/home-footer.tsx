import { useEffect, useState } from "react";

const singaporeTime = new Intl.DateTimeFormat("en-SG", {
  timeZone: "Asia/Singapore",
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
});

function SingaporeClock() {
  const [time, setTime] = useState("");

  useEffect(() => {
    let timer: number;
    function update() {
      window.clearTimeout(timer);
      const now = Date.now();
      setTime(singaporeTime.format(now));
      timer = window.setTimeout(update, 60_000 - (now % 60_000));
    }
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return (
    <span className="tabular-nums">
      singapore, {time ? <time>{time}</time> : "--:--"}
    </span>
  );
}

export default function HomeFooter() {
  return (
    <footer className="flex flex-wrap items-center gap-x-2 px-4 pb-2 text-body-sm text-light-on-surface-variant wide:px-8 dark:text-dark-on-surface-variant">
      <SingaporeClock />
      <nav
        aria-label="Project"
        className="ml-auto flex gap-3 underline-offset-4 *:py-2 *:hover:underline sm:gap-5"
      >
        <button type="button" popoverTarget="about">
          About
        </button>
        <a href="https://calebnjw.com" target="_blank" rel="noopener">
          calebnjw.com
        </a>
        <a
          href="https://github.com/calebnjw/drawn-today"
          target="_blank"
          rel="noopener"
        >
          GitHub
        </a>
      </nav>
      <p
        id="about"
        popover="auto"
        className="inset-auto right-4 bottom-12 max-w-[calc(100%-2rem)] rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-4 py-3 text-light-on-surface wide:right-8 dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface"
      >
        Drawn Today is Caleb’s daily sketchbook.
      </p>
    </footer>
  );
}
