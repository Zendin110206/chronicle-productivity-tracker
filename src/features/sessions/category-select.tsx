"use client";

import Link from "next/link";
import { CategoryMark } from "@/components/category-mark";
import { Select, type SelectOption } from "@/components/ui/select";
import { NO_CATEGORY } from "@/lib/categories";
import { useChronicle } from "@/state/chronicle";

type Props = {
  value: string | null;
  onChange: (id: string | null) => void;
  look?: "outline" | "field";
  size?: "sm" | "md" | "lg";
  id?: string;
  className?: string;
};

/** Chooses a category for a session. An archived one only shows up when it is already chosen. */
export function CategorySelect({ value, onChange, look, size = "lg", id, className }: Props) {
  const { categories } = useChronicle();
  const options: SelectOption<string | null>[] = [
    ...categories
      .filter((category) => !category.archived || category.id === value)
      .map((category) => ({
        value: category.id,
        label: category.name,
        mark: <CategoryMark category={category} />,
      })),
    { value: null, label: NO_CATEGORY, mark: <CategoryMark category={null} /> },
  ];
  return (
    <Select
      id={id}
      label="Category"
      value={options.some((option) => option.value === value) ? value : null}
      onChange={onChange}
      options={options}
      look={look}
      size={size}
      className={className}
      footer={
        <Link
          href="/settings#categories"
          className="flex min-h-9 items-center rounded-lg px-2.5 text-sm font-medium text-soft hover:bg-fill hover:text-ink pointer-coarse:min-h-11"
        >
          Edit categories
        </Link>
      }
    />
  );
}
