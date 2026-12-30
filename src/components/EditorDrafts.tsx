"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Draft = { base: string; value: object };
type Drafts = Record<string, Draft>;
const DraftContext = createContext<{
  drafts: Drafts;
  setDrafts: React.Dispatch<React.SetStateAction<Drafts>>;
} | null>(null);

export function EditorDrafts({ children }: { children: ReactNode }) {
  const [drafts, setDrafts] = useState<Drafts>({});
  const dirty = Object.keys(drafts).length > 0;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return <DraftContext.Provider value={{ drafts, setDrafts }}>{children}</DraftContext.Provider>;
}

export function usePendingDrafts(projectId: string) {
  const { drafts } = useContext(DraftContext)!;
  return Object.keys(drafts).filter((key) => key.startsWith(projectId + "/")).length;
}

// A draft belongs to one project field group. Track its original value so
// a remote edit cannot silently be overwritten by a mounted editor.
export function useDraft<T extends object>(key: string, saved: T) {
  const { drafts, setDrafts } = useContext(DraftContext)!;
  const draft = drafts[key];
  const base = JSON.stringify(saved);
  const value = draft ? (draft.value as T) : saved;
  const reset = () =>
    setDrafts((previous) => {
      if (previous[key] !== draft) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  const update = (patch: Partial<T>) =>
    setDrafts((previous) => {
      const original = previous[key]?.base ?? base;
      const updated = { ...(previous[key]?.value ?? saved), ...patch };
      const next = { ...previous };
      if (JSON.stringify(updated) === original) delete next[key];
      else next[key] = { base: original, value: updated };
      return next;
    });
  return {
    value,
    update,
    reset,
    dirty: !!draft,
    conflict: !!draft && draft.base !== base && JSON.stringify(value) !== base,
  };
}
