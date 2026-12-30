import { RiArrowRightUpLine, RiArrowUpSLine } from "@remixicon/react";
import { journalTimeZone } from "@/journal";
import { ExternalLink } from "./ui/button";
import { Clock } from "./ui/clock";
import { TextPopover } from "./ui/text-popover";

function Credits() {
  return (
    <details className="group border-t border-light-outline-variant dark:border-dark-outline-variant">
      <summary className="flex cursor-pointer items-center justify-between pt-2 font-medium [&::-webkit-details-marker]:hidden">
        credits
        <RiArrowUpSLine
          aria-hidden="true"
          size={16}
          className="group-open:rotate-180"
        />
      </summary>
      <ul className="mt-2 space-y-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <li>
          <ExternalLink inline href="https://typeheist.co/font/naturalist/">
            naturalist
          </ExternalLink>{" "}
          by Laura Eddy (Typeheist)
        </li>
        <li>
          <ExternalLink inline href="https://www.ibm.com/plex/">
            ibm plex sans and mono
          </ExternalLink>{" "}
          by IBM
        </li>
        <li>
          <ExternalLink inline href="https://remixicon.com/">
            remix icon
          </ExternalLink>{" "}
          by Remix Design
        </li>
        <li>Calendar logo generated with Google AI.</li>
      </ul>
    </details>
  );
}

export default function JournalFooter() {
  return (
    <footer className="flex items-center justify-between border-t border-light-outline-variant px-4 py-1 text-body-sm text-light-on-surface-variant wide:px-8 dark:border-dark-outline-variant dark:text-dark-on-surface-variant">
      <span>
        singapore, <Clock timeZone={journalTimeZone} />
      </span>
      <TextPopover
        label="about"
        className="inset-auto right-4 bottom-12 max-h-[calc(100dvh-4rem)] overflow-y-auto wide:right-8"
      >
        <p>Drawn Today is Caleb’s daily sketchbook.</p>
        <nav
          aria-label="Project"
          className="flex gap-4 text-light-primary *:gap-0.5 dark:text-dark-primary"
        >
          <ExternalLink href="https://calebnjw.com">
            calebnjw.com <RiArrowRightUpLine size={14} aria-hidden="true" />
          </ExternalLink>
          <ExternalLink href="https://github.com/calebnjw/drawn-today">
            github <RiArrowRightUpLine size={14} aria-hidden="true" />
          </ExternalLink>
        </nav>
        <Credits />
      </TextPopover>
    </footer>
  );
}
