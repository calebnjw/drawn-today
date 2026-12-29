import prompts from "./prompts.json";

export type Tool = { id: string; name: string; active: boolean };
export type ToolSelection =
  { id: string; restore?: boolean } | { name: string };
export type Photo = { name: string; id: string };
export type Entry = {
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

export function promptFor(key: string, assignments?: Snapshot["assignments"]) {
  if (assignments?.[key]) return assignments[key];
  const index = (Date.parse(key) - Date.parse("2026-12-28")) / 86400000;
  return prompts[((index % prompts.length) + prompts.length) % prompts.length];
}
export function imageUrl(id: string) {
  return "/api/images/" + id;
}
