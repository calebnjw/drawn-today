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
    <figure className="relative min-h-[min(12rem,25dvh)] w-full max-w-5xl flex-1 overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-low dark:border-dark-outline-variant dark:bg-dark-surface-container-low max-sm:max-h-[75cqw]">
      <Image
        src={imageUrl(photo)}
        alt={entry.prompt + " — " + photo.name}
        fill
        sizes="(min-width: 1120px) 1024px, 100vw"
        loading="eager"
        className="object-contain"
      />
      {count > 1 && (
        <>
          <Button
            variant="slide"
            className="absolute top-1/2 left-2 size-9 -translate-y-1/2"
            aria-label="Previous image"
            onClick={() => setIndex((i) => (i + count - 1) % count)}
          >
            <RiArrowLeftSLine size={20} aria-hidden="true" />
          </Button>
          <Button
            variant="slide"
            className="absolute top-1/2 right-2 size-9 -translate-y-1/2"
            aria-label="Next image"
            onClick={() => setIndex((i) => (i + 1) % count)}
          >
            <RiArrowRightSLine size={20} aria-hidden="true" />
          </Button>
          <output className="counter absolute right-2 bottom-2 rounded-md bg-light-inverse-surface px-2 py-1 text-light-inverse-on-surface dark:bg-dark-inverse-surface dark:text-dark-inverse-on-surface">
            {index + 1} / {count}
          </output>
        </>
      )}
    </figure>
  );
}
export default function JournalDay({ date }: { date: string }) {
  const {
    data: { entries, today, assignments },
  } = useJournal();
  const entry = entries[date];
  if (date > today || (date === today && !entry)) redirect("/");
  return (
    <main
      className={`flex w-full flex-1 flex-col items-center gap-4 px-4 py-6 text-center sm:px-6 lg:p-12 ${entry ? "[@media(height<32rem)]:gap-2 [@media(height<32rem)]:py-2" : ""}`}
    >
      <h1 className="text-headline-md tabular-nums">{label(date)}</h1>
      <section className="@container flex w-full flex-1 flex-col items-center justify-center gap-[inherit]">
        {entry ? (
          <>
            <Gallery key={entry.revision} entry={entry} />
            <p className="caption max-w-xl">{entry.prompt}</p>
            <Tags tools={entry.tools} center />
          </>
        ) : (
          <>
            {assignments[date] && (
              <p className="max-w-2xl font-prompt text-prompt-mobile text-balance wrap-anywhere sm:text-prompt-lg">
                {assignments[date]}
              </p>
            )}
            <span className="rounded-full border border-light-outline-variant bg-light-surface-container-low dark:border-dark-outline-variant dark:bg-dark-surface-container-low px-4 py-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No check-in on this day
            </span>
          </>
        )}
      </section>
    </main>
  );
}
