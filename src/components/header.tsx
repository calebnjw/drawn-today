"use client";
import { RiMoonClearLine, RiSunLine, RiUserSmileLine } from "@remixicon/react";
import Image from "next/image";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import logo from "../../images/logo_calendar_painted_circle.jpg";
import { validDate } from "@/journal";
import Calendar from "./calendar";
import { useJournal } from "./journal-provider";
import { Button } from "./ui/button";

function toggleTheme() {
  const dark = document.documentElement.classList.toggle("dark");
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {
    // The current page still works when browser storage is unavailable.
  }
}

export default function Header() {
  const { data } = useJournal();
  const profile = usePathname() === "/profile";
  const { date } = useParams<{ date?: string }>();
  const router = useRouter();
  const selected =
    date && validDate(date) && date < data.today ? date : data.today;
  function select(key: string) {
    if (key === selected) return;
    router.push(key === data.today ? "/" : `/journal/${key}`);
  }
  return (
    <div className="relative shrink-0">
      <header className="flex h-14 items-center justify-between gap-2 px-4 wide:px-8">
        <Link
          href="/"
          className="inline-flex shrink-0 items-center gap-2 text-headline-md transition-colors hover:text-light-primary max-[360px]:gap-1 max-[360px]:text-[17px] dark:hover:text-dark-primary"
        >
          <span className="size-8 overflow-hidden dark:rounded-md">
            <Image
              src={logo}
              alt=""
              width={64}
              height={64}
              loading="eager"
              className="size-8 scale-[1.85] mix-blend-multiply brightness-[1.04] contrast-[1.06] dark:mix-blend-normal"
            />
          </span>
          Drawn Today
        </Link>
        <nav
          className="flex items-center gap-2 max-[360px]:gap-0"
          aria-label="Today, theme and account"
        >
          {!profile && (
            <Button
              id="today-jump-btn-mobile"
              className="h-9 rounded-lg px-2 text-xs sm:hidden"
              disabled={selected === data.today}
              onClick={() => select(data.today)}
            >
              Today
            </Button>
          )}
          <Button variant="icon" className="size-9" onClick={toggleTheme}>
            <span className="dark:hidden">
              <RiMoonClearLine size={20} aria-hidden="true" />
              <span className="sr-only">Switch to dark mode</span>
            </span>
            <span className="hidden dark:block">
              <RiSunLine size={20} aria-hidden="true" />
              <span className="sr-only">Switch to light mode</span>
            </span>
          </Button>
          <Link
            href="/profile"
            aria-label="Open Profile"
            aria-current={profile ? "page" : undefined}
            className="grid size-9 place-items-center rounded-sm text-light-on-surface-variant hover:bg-light-surface-container-low aria-[current=page]:text-light-primary dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:aria-[current=page]:text-dark-primary"
          >
            <RiUserSmileLine size={22} aria-hidden="true" />
          </Link>
        </nav>
      </header>
      {!profile && (
        <div className="px-4 pb-1 lg:contents">
          <Calendar date={selected} data={data} select={select} />
        </div>
      )}
    </div>
  );
}
