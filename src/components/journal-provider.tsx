"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { selectionError } from "@/image-upload";
import type { ToolAction, Snapshot } from "@/journal";

type JournalActions = {
  data: Snapshot;
  save: (form: FormData) => Promise<void>;
  changeTool: (
    id: string,
    operation: ToolAction,
    value?: string,
  ) => Promise<void>;
  signIn: (form: FormData) => Promise<void>;
  signOut: () => Promise<void>;
};
const JournalContext = createContext<JournalActions | null>(null);

export function useJournal() {
  const context = useContext(JournalContext);
  if (!context) throw new Error("Missing JournalProvider");
  return context;
}

class Conflict extends Error {}

async function post<T>(body: FormData, path = "/api/journal"): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "x-journal": "1" },
    body,
  });
  if (path === "/api/login" && response.status === 429)
    throw new Error("Too many sign-in attempts. Try again in one minute.");
  if (response.status === 409)
    throw new Conflict((await response.json()).error);
  if (!response.ok)
    throw new Error(
      (await response.json().catch(() => null))?.error ??
        "Could not save. Please try again.",
    );
  return response.json();
}

// Keep original image bytes out of the Vercel function request body. The
// server downloads the private staging objects and converts them to AVIF.
async function saveCloud(form: FormData) {
  const images = form.getAll("images");
  const message = selectionError(
    images.filter((item) => typeof item !== "string"),
  );
  if (message) throw new Error(message);
  const cleanup = new FormData();
  cleanup.set("action", "discard");
  const submission = new FormData();
  for (const [key, value] of form)
    if (key !== "images") submission.append(key, value);
  try {
    for (const file of images) {
      if (typeof file === "string") {
        submission.append("images", file);
        continue;
      }
      const request = new FormData();
      request.set("action", "stage");
      const { path, url } = await post<{ path: string; url: string }>(request);
      cleanup.append("paths", path);
      const uploaded = await fetch(url, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });
      if (!uploaded.ok) throw new Error("Could not upload " + file.name + ".");
      submission.append("images", path);
      submission.set(path, file.name);
    }
    return await post<Snapshot>(submission);
  } finally {
    if (cleanup.has("paths")) await post(cleanup).catch(() => {});
  }
}

export default function JournalProvider({
  initial,
  children,
}: {
  initial: Snapshot;
  children: ReactNode;
}) {
  const [data, setData] = useState(initial);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/journal", {
          cache: "no-store",
          signal: controller.signal,
          headers: { "If-None-Match": `"${data.version}"` },
        });
        if (response.status !== 304) {
          if (!response.ok) throw new Error();
          const latest: Snapshot = await response.json();
          // Do not overwrite an edit or sign-in completed while refreshing.
          setData((current) => (current === data ? latest : current));
        }
        setOffline(false);
      } catch {
        if (!controller.signal.aborted) setOffline(true);
      }
    }
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [data]);

  async function update(request: Promise<Snapshot>) {
    try {
      setData(await request);
    } catch (error) {
      if (error instanceof Conflict) {
        const latest = await fetch("/api/journal", { cache: "no-store" }).catch(
          () => null,
        );
        if (latest?.ok) setData(await latest.json());
      }
      throw error;
    }
  }
  function save(form: FormData) {
    return update(saveCloud(form));
  }
  async function changeTool(id: string, operation: ToolAction, value = "") {
    const form = new FormData();
    form.set("action", "tool");
    form.set("id", id);
    form.set("operation", operation);
    form.set(operation === "move" ? "target" : "name", value);
    await update(post<Snapshot>(form));
  }
  async function signIn(form: FormData) {
    await post(form, "/api/login");
    setData((old) => ({
      ...old,
      signedIn: true,
      version: "",
    }));
  }
  async function signOut() {
    const form = new FormData();
    form.set("action", "logout");
    await post(form);
    setData((old) => ({
      ...old,
      signedIn: false,
      version: "",
    }));
  }
  return (
    <JournalContext value={{ data, save, signIn, signOut, changeTool }}>
      {offline && (
        <p
          role="status"
          className="text-center text-light-error dark:text-dark-error"
        >
          Unable to refresh the journal. Retrying automatically.
        </p>
      )}
      {children}
    </JournalContext>
  );
}
