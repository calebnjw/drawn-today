"use client";
import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import Image from "next/image";
import { redirect } from "next/navigation";
import { useState } from "react";
import { label, imageUrl, type Entry } from "@/journal";
import { useJournal } from "./journal-provider";
import { Button } from "./ui/button";
import { Tags } from "./ui/chip";

function Gallery({ entry }: { entry: Entry }) {
  const [index, setIndex] = useState(0);
  const count = entry.images.length;
  const photo = entry.images[index];
  return (
    <div className="relative w-full max-sm:aspect-4/3 sm:min-h-[min(12rem,25dvh)] sm:flex-1">
      <Image
        src={imageUrl(photo)}
        alt={entry.prompt + " — " + photo.name}
        fill
        sizes="(min-width: 896px) 832px, 100vw"
        loading="eager"
        className="lw-frame object-contain"
      />
      {count > 1 && (
        <>
          <Button
            variant="slide"
            className="absolute top-1/2 left-2 size-9 -translate-y-1/2"
            aria-label="Previous image"
            onClick={() => setIndex((i) => (i + count - 1) % count)}
          >
            <RiArrowLeftSLine size={18} aria-hidden="true" />
          </Button>
          <Button
            variant="slide"
            className="absolute top-1/2 right-2 size-9 -translate-y-1/2"
            aria-label="Next image"
            onClick={() => setIndex((i) => (i + 1) % count)}
          >
            <RiArrowRightSLine size={18} aria-hidden="true" />
          </Button>
          <output className="lw-mono absolute right-2 bottom-2 rounded-control bg-primary px-2 py-1 text-on-primary">
            {index + 1} / {count}
          </output>
        </>
      )}
    </div>
  );
}
export default function JournalDay({ date }: { date: string }) {
  const {
    data: { entries, today, assignments },
  } = useJournal();
  const entry = entries[date];
  if (date > today || (date === today && !entry)) redirect("/");
  return (
    <main className="page items-center justify-center gap-4 py-4 text-center sm:py-[clamp(1rem,20dvh-6rem,4rem)] [@media(height<37.5rem)]:gap-2">
      <time className="lw-mono text-on-surface-muted" dateTime={date}>
        {label(date)}
      </time>
      {entry ? (
        <>
          <figure className="flex w-full flex-col items-center gap-[inherit] sm:flex-1">
            <Gallery key={entry.revision} entry={entry} />
            <figcaption>
              <h1 className="journal-prompt text-[clamp(28px,4vw,36px)]">
                {entry.prompt}
              </h1>
            </figcaption>
          </figure>
          <Tags tools={entry.tools} />
        </>
      ) : assignments[date] ? (
        <>
          <h1 className="journal-prompt">{assignments[date]}</h1>
          <p className="text-on-surface-muted">No check-in on this day</p>
        </>
      ) : (
        <h1 className="lw-display headline">No check-in on this day</h1>
      )}
    </main>
  );
}
