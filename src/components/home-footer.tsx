import { journalTimeZone } from "@/journal";
import { ExternalLink } from "./ui/button";
import { Clock } from "./ui/clock";
import { TextPopover } from "./ui/text-popover";

export default function HomeFooter() {
  return (
    <footer className="flex flex-wrap items-center gap-x-2 px-4 pb-2 text-body-sm text-light-on-surface-variant wide:px-8 dark:text-dark-on-surface-variant">
      <span>
        singapore, <Clock timeZone={journalTimeZone} />
      </span>
      <nav aria-label="Project" className="ml-auto flex gap-3 sm:gap-5">
        <TextPopover
          label="about"
          className="inset-auto right-4 bottom-12 wide:right-8"
        >
          Drawn Today is Caleb’s daily sketchbook.
        </TextPopover>
        <ExternalLink href="https://calebnjw.com">calebnjw.com</ExternalLink>
        <ExternalLink href="https://github.com/calebnjw/drawn-today">
          github
        </ExternalLink>
      </nav>
    </footer>
  );
}
