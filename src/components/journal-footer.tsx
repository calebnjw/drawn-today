import { ExternalLink, TextPopover } from "@calebnjw/index";
import { RiArrowRightUpLine, RiArrowUpSLine } from "@remixicon/react";
import { handwritingCredit } from "@/app/handwriting";
import { journalTimeZone } from "@/journal";
import { Clock } from "./ui/clock";

function Credits() {
  return (
    <details className="group border-t border-hairline">
      <summary className="flex items-center justify-between pt-3 font-medium [&::-webkit-details-marker]:hidden">
        Credits
        <RiArrowUpSLine
          aria-hidden="true"
          size={16}
          className="group-open:rotate-180"
        />
      </summary>
      <ul className="mt-2 space-y-2 text-on-surface-muted">
        <li className="text-pretty">
          <ExternalLink
            inline
            href="https://fonts.google.com/specimen/Instrument+Serif"
          >
            Instrument Serif
          </ExternalLink>{" "}
          and{" "}
          <ExternalLink
            inline
            href="https://fonts.google.com/specimen/Instrument+Sans"
          >
            Instrument Sans
          </ExternalLink>{" "}
          <span className="block text-balance">
            by Rodrigo Fuenzalida and Jordan Egstad
          </span>
        </li>
        <li className="text-balance">
          <ExternalLink
            inline
            href="https://fonts.google.com/specimen/Fragment+Mono"
          >
            Fragment Mono
          </ExternalLink>{" "}
          by Wei Huang and URW Design Studio
        </li>
        <li>
          <ExternalLink inline href={handwritingCredit.href}>
            {handwritingCredit.name}
          </ExternalLink>{" "}
          by {handwritingCredit.author}
        </li>
        <li>
          <ExternalLink inline href="https://remixicon.com/">
            Remix Icon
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
    <footer className="index-footer text-on-surface-muted">
      <div className="shell-width index-touch-row justify-between [&>button]:justify-end">
        <span className="text-body-sm tabular-nums">
          Singapore, <Clock timeZone={journalTimeZone} />
        </span>
        <TextPopover
          label="About"
          className="about-popover inset-auto right-4 min-[1200px]:right-8 bottom-14 max-h-[calc(100dvh-5rem)] w-80 space-y-3 overflow-y-auto text-body-md"
        >
          <p>Drawn Today is Caleb’s daily sketchbook.</p>
          <nav aria-label="Project" className="flex gap-4 text-body-sm *:gap-1">
            <ExternalLink href="https://calebnjw.com">
              calebnjw.com <RiArrowRightUpLine size={16} aria-hidden="true" />
            </ExternalLink>
            <ExternalLink href="https://github.com/calebnjw/drawn-today">
              GitHub <RiArrowRightUpLine size={16} aria-hidden="true" />
            </ExternalLink>
          </nav>
          <Credits />
        </TextPopover>
      </div>
    </footer>
  );
}
