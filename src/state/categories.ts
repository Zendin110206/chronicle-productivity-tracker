"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import {
  addCategory,
  deleteCategory,
  sortCategories,
  updateCategory,
  type Overview,
} from "@/lib/api";
import type { Category, CategoryColor } from "@/lib/categories";
import { inOrder, overviewKey, refreshWhenDone, useChronicle } from "./chronicle";

type Change = {
  /** What the list looks like afterwards. */
  apply: (categories: Category[]) => Category[];
  save: () => Promise<void>;
};

/** Changes to categories. They show at once, and are taken back when they cannot be saved. */
export function useCategoryActions() {
  const { account, categories } = useChronicle();
  const client = useQueryClient();
  const queryKey = overviewKey(account.id);

  const { mutate } = useMutation({
    ...inOrder,
    mutationFn: ({ save }: Change) => save(),
    onMutate: async ({ apply }) => {
      await client.cancelQueries({ queryKey });
      const before = client.getQueryData<Overview>(queryKey);
      client.setQueryData<Overview>(
        queryKey,
        (current) => current && { ...current, categories: apply(current.categories) },
      );
      return { before };
    },
    onError: (error, _change, context) => {
      client.setQueryData(queryKey, context?.before);
      toast("The category was not saved", { type: "error", description: error.message });
    },
    onSettled: () => refreshWhenDone(client, account.id),
  });

  return {
    add: (name: string, color: CategoryColor) => {
      const category = { id: crypto.randomUUID(), name, color };
      mutate({
        apply: (current) => [...current, { ...category, archived: false }],
        save: () => addCategory({ ...category, position: categories.length + 1 }),
      });
    },
    change: (id: string, change: Partial<Pick<Category, "name" | "color" | "archived">>) =>
      mutate({
        apply: (current) =>
          current.map((category) => (category.id === id ? { ...category, ...change } : category)),
        save: () => updateCategory(id, change),
      }),
    remove: (id: string) =>
      mutate({
        apply: (current) => current.filter((category) => category.id !== id),
        save: () => deleteCategory(id),
      }),
    /** Moves a category one place up or down among the ones that are not archived. */
    move: (id: string, step: -1 | 1) => {
      const visible = categories.filter((category) => !category.archived);
      const from = visible.findIndex((category) => category.id === id);
      const other = visible[from + step];
      if (!other) return;
      const next = [...categories];
      const a = next.findIndex((category) => category.id === id);
      const b = next.findIndex((category) => category.id === other.id);
      [next[a], next[b]] = [next[b], next[a]];
      mutate({
        apply: () => next,
        save: () => sortCategories(next.map((category) => category.id)),
      });
    },
  };
}
