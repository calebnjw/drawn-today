import type { ReactNode } from "react";
import { CalendarHistory } from "@/components/calendar";
import JournalFooter from "@/components/journal-footer";

export default function CheckInLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <CalendarHistory>{children}</CalendarHistory>
      <JournalFooter />
    </>
  );
}
