"use client";

import { useMemo, useState } from "react";
import type { Category } from "@/lib/categories";

/** Category and note for the next session. */
export type Draft = {
  categoryId: string | null;
  note: string;
  setCategoryId: (id: string | null) => void;
  setNote: (note: string) => void;
};

/** The category of the last session is chosen again, as long as it is still in use. */
export function useDraft(account: string, categories: Category[]): Draft {
  const key = `chronicle:${account}:last-category`;
  const [stored, setStored] = useState(() => window.localStorage.getItem(key));
  const [note, setNote] = useState("");

  const usable = categories.filter((category) => !category.archived);
  const categoryId =
    stored === "none"
      ? null
      : (usable.find((category) => category.id === stored)?.id ?? usable[0]?.id ?? null);

  return useMemo(
    () => ({
      categoryId,
      note,
      setNote,
      setCategoryId: (id) => {
        window.localStorage.setItem(key, id ?? "none");
        setStored(id ?? "none");
      },
    }),
    [key, categoryId, note],
  );
}
