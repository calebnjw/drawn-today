import { notFound } from "next/navigation";
import Sketchbook, { loadSketchbook } from "@/components/sketchbook";
import JournalDay from "@/components/journal-day";
import { validDate } from "@/journal";
import { shareMetadata } from "@/server/share";

export async function generateMetadata({ params }: PageProps<"/journal/[date]">) {
  const { date } = await params;
  if (!validDate(date)) notFound();
  const journal = await loadSketchbook(date);
  const entry = journal?.entries[date];
  return {
    title: "Journal",
    ...(entry ? await shareMetadata(entry) : {}),
  };
}

export default async function Page({ params }: PageProps<"/journal/[date]">) {
  const { date } = await params;
  if (!validDate(date)) notFound();
  return (
    <Sketchbook view={{ date }}>
      <JournalDay date={date} />
    </Sketchbook>
  );
}
