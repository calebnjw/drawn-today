import type { ReactNode } from "react";
import { CalendarHistory } from "@/components/calendar";

export default function CheckInLayout({ children }: { children: ReactNode }) {
  return <CalendarHistory>{children}</CalendarHistory>;
}
