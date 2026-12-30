export const journalTimeZone = "Asia/Singapore";

export type Tool = { id: string; name: string; active: boolean };
export type ToolSelection =
  { id: string; restore?: boolean } | { name: string };
export type ToolAction = "rename" | "retire" | "restore" | "move";
export type Photo = { name: string; id: string; format: "webp" | "avif" };
export type PromptUsage = "followed" | "custom" | "unassigned" | "unknown";
export type Entry = {
  assignedPrompt: string | null;
  customSubject: string | null;
  promptUsage: PromptUsage;
  followedPrompt: boolean | null;
  createdAt: string | null;
  updatedAt: string | null;
  date: string;
  prompt: string;
  tools: string[];
  toolIds: string[];
  images: Photo[];
  revision: string;
};
export type Journal = Record<string, Entry>;
export type Snapshot = {
  catalog: Tool[];
  assignments: Record<string, string | undefined>;
  version: string;
  entries: Journal;
  signedIn: boolean;
  today: string;
};
export function shift(key: string, n: number) {
  const d = new Date(key);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const weekday = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
});
const fullDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  dateStyle: "long",
});
export function label(key: string, short = false) {
  return (short ? weekday : fullDate).format(new Date(key));
}
export function validDate(key: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(key) &&
    Number.isFinite(Date.parse(key)) &&
    shift(key, 0) === key
  );
}

export function imageUrl({ id, format }: Photo) {
  // Existing WebP links use a bare ID.
  return "/api/images/" + id + (format === "avif" ? ".avif" : "");
}
