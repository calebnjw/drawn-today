import { notFound } from "next/navigation";
import Sketchbook from "@/components/sketchbook";
import JournalDay from "@/components/journal-day";
import { validDate } from "@/journal";

export const metadata = { title: "Journal" };

export default async function Page({ params }: PageProps<"/journal/[date]">) {
  const { date } = await params;
  if (!validDate(date)) notFound();
  return (
    <Sketchbook view={{ date }}>
      <JournalDay date={date} />
    </Sketchbook>
  );
}
