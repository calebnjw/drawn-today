"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { imageUploadError } from "@/image-upload";
import type { Entry, Snapshot } from "@/journal";

type JournalActions = {
  data: Snapshot;
  save: (form: FormData) => Promise<void>;
  signIn: (form: FormData) => Promise<void>;
  signOut: () => Promise<void>;
};
const JournalContext = createContext<JournalActions | null>(null);

export function useJournal() {
  const context = useContext(JournalContext);
  if (!context) throw new Error("Missing JournalProvider");
  return context;
}

async function post<T>(body: FormData): Promise<T> {
  const response = await fetch("/api/journal", {
    method: "POST",
    headers: { "x-journal": "1" },
    body,
  });
  if (!response.ok)
    throw new Error(
      (await response.json().catch(() => null))?.error ??
        "Could not save. Please try again.",
    );
  return response.json();
}

// Keep original image bytes out of the Vercel function request body. The
// server downloads the private staging objects and converts them to WebP.
async function saveCloud(form: FormData) {
  const images = form.getAll("images");
  const total = images.reduce(
    (sum, file) => sum + (typeof file === "string" ? 0 : file.size),
    0,
  );
  if (total > 64 * 1024 * 1024)
    throw new Error("Choose less than 64 MB of images.");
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
      const message = imageUploadError(file);
      if (message) throw new Error(message);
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
    return await post<Entry>(submission);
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

  async function save(form: FormData) {
    const saved = await (data.cloud ? saveCloud(form) : post<Entry>(form));
    setData((old) => ({
      ...old,
      entries: { ...old.entries, [saved.date]: saved },
    }));
  }
  async function signIn(form: FormData) {
    form.set("action", "login");
    await post(form);
    setData((old) => ({
      ...old,
      configured: true,
      signedIn: true,
      canCreate: true,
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
      canCreate: false,
      version: "",
    }));
  }
  return (
    <JournalContext value={{ data, save, signIn, signOut }}>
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
