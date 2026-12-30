"use client";
import { ThemeToggle } from "@calebnjw/index";
import { RiUserSmileLine } from "@remixicon/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import logo from "../../images/logo_calendar_painted_circle.jpg";

export default function Header() {
  const profile = usePathname() === "/profile";
  return (
    <header className="index-header">
      <div className="shell-width flex items-center justify-between">
        <Link href="/" className="journal-brand inline-flex items-center gap-2">
          <span className="index-frame journal-logo size-7 shrink-0">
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
          <ThemeToggle className="-my-2 w-12" />
          <span className="h-4 w-px bg-hairline" aria-hidden="true" />
          <Link
            href="/profile"
            aria-current={profile ? "page" : undefined}
            className="index-nav-link flex items-center gap-2"
          >
            <RiUserSmileLine size={14} aria-hidden="true" />
            Profile
          </Link>
        </nav>
      </div>
    </header>
  );
}
