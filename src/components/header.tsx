"use client";
import { RiMoonClearLine, RiSunLine, RiUserSmileLine } from "@remixicon/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import logo from "../../images/logo_calendar_painted_circle.jpg";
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
  const profile = usePathname() === "/profile";
  return (
    <header className="lw-header">
      <div className="shell-width flex items-center justify-between">
        <Link href="/" className="journal-brand inline-flex items-center gap-2">
          <span className="lw-frame journal-logo size-7 shrink-0">
            <Image
              src={logo}
              alt=""
              width={64}
              height={64}
              loading="eager"
              className="size-full scale-[1.85]"
            />
          </span>
          Drawn Today
        </Link>
        <nav
          className="flex items-center gap-3 sm:gap-5"
          aria-label="Theme and account"
        >
          <Button variant="theme" onClick={toggleTheme}>
            <span className="flex items-center gap-2 dark:hidden">
              <RiMoonClearLine size={14} aria-hidden="true" />
              <span className="sr-only">Switch to </span>Night
            </span>
            <span className="hidden items-center gap-2 dark:flex">
              <RiSunLine size={14} aria-hidden="true" />
              <span className="sr-only">Switch to </span>Day
            </span>
          </Button>
          <span className="h-4 w-px bg-hairline" aria-hidden="true" />
          <Link
            href="/profile"
            aria-current={profile ? "page" : undefined}
            className="lw-nav-link flex items-center gap-2"
          >
            <RiUserSmileLine size={14} aria-hidden="true" />
            Profile
          </Link>
        </nav>
      </div>
    </header>
  );
}
