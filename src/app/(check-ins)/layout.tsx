import type { ReactNode } from "react";
import JournalFooter from "@/components/journal-footer";

export default function CheckInLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <JournalFooter />
    </>
  );
}
