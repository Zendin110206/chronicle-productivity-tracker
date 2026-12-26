import { z } from "zod";

/** The colours a category can have. The values for both themes are in globals.css. */
export const CATEGORY_COLORS = [
  "green",
  "red",
  "blue",
  "amber",
  "violet",
  "teal",
  "orange",
  "pink",
] as const;

export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export const categorySchema = z.object({
  id: z.guid(),
  name: z.string(),
  color: z.enum(CATEGORY_COLORS).catch("green"),
  archived: z.boolean(),
});

export type Category = z.infer<typeof categorySchema>;

export const NO_CATEGORY = "No category";

export function categoryName(categories: Category[], id: string | null): string {
  return categories.find((category) => category.id === id)?.name ?? NO_CATEGORY;
}
