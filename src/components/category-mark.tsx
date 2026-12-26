import { cn } from "@/components/ui/cn";
import type { Category } from "@/lib/categories";

type Props = { category: Category | null | undefined; className?: string };

/** The small square in the colour of a category. It never stands alone, always next to the name. */
export function CategoryMark({ category, className }: Props) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-2.5 shrink-0 optical rounded-cell",
        // A green mark would disappear on the green field.
        "in-data-[field=running]:ring-1 in-data-[field=running]:ring-field-ink/55",
        className,
      )}
      style={{ background: `var(--category-${category?.color ?? "none"})` }}
    />
  );
}
