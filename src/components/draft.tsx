"use client";
import {
  createContext,
  useContext,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import type { Entry, Photo, ToolSelection } from "@/journal";

export type StagedImage =
  (Photo & { file?: never }) | (Pick<Photo, "id" | "name"> & { file: File });
export type Draft = {
  date: string;
  custom: boolean;
  subject: string;
  tools: ToolSelection[];
  images: StagedImage[];
};
export function createDraft(date: string, entry?: Entry): Draft {
  return {
    date,
    custom: !!entry,
    subject: entry?.prompt ?? "",
    tools: entry?.toolIds.map((id) => ({ id })) ?? [],
    images: entry?.images ?? [],
  };
}

// Keep files in the shared layout while visiting other days, even after route eviction.
const DraftContext = createContext<
  [Draft | undefined, Dispatch<SetStateAction<Draft | undefined>>] | null
>(null);
export function DraftProvider({ children }: { children: ReactNode }) {
  const state = useState<Draft>();
  return <DraftContext value={state}>{children}</DraftContext>;
}
export function useDailyDraft(date: string) {
  const state = useContext(DraftContext);
  if (!state) throw new Error("Missing DraftProvider");
  const [draft, setDraft] = state;
  return [draft?.date === date ? draft : createDraft(date), setDraft] as const;
}
