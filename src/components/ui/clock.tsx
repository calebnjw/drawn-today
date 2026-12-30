"use client";
import { useEffect, useState } from "react";

export function Clock({ timeZone }: { timeZone: string }) {
  const [time, setTime] = useState("");

  useEffect(() => {
    const formatter = new Intl.DateTimeFormat("en-SG", {
      timeZone,
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
    });
    let timer: number;

    function update() {
      window.clearTimeout(timer);
      const now = Date.now();
      setTime(formatter.format(now));
      // Update at the next minute boundary, even after a background tab wakes.
      timer = window.setTimeout(update, 60_000 - (now % 60_000));
    }

    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [timeZone]);

  return time ? <time className="tabular-nums">{time}</time> : "--:--";
}
