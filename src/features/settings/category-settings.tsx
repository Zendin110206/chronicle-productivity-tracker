"use client";

import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  MoreHorizontal,
  Plus,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { CategoryMark } from "@/components/category-mark";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, useDialog } from "@/components/ui/dialog";
import { cn } from "@/components/ui/cn";
import { Field, Input } from "@/components/ui/field";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { CATEGORY_COLORS, type Category, type CategoryColor } from "@/lib/categories";
import { totalsByDay } from "@/lib/stats/ledger";
import { formatDuration } from "@/lib/time/format";
import { useCategoryActions } from "@/state/categories";
import { useChronicle } from "@/state/chronicle";
import { Section } from "./parts";

export function CategorySettings() {
  const { categories, rows, running } = useChronicle();
  const { change } = useCategoryActions();
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const { remove } = useCategoryActions();
  const active = categories.filter((category) => !category.archived);
  const archived = categories.filter((category) => category.archived);

  const secondsOf = (id: string) =>
    [...totalsByDay(rows, { type: "one", id }).values()].reduce((sum, day) => sum + day.seconds, 0);

  return (
    <Section
      id="categories"
      title="Categories"
      description="Broad areas are enough. Archive the ones you no longer need. Their history stays."
    >
      <div>
        <ul className="divide-y divide-line">
          {active.map((category, index) => (
            <li key={category.id} className="flex items-center gap-3 py-1.5 first:pt-0">
              <button
                type="button"
                onClick={() => setEditing(category)}
                className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md text-start"
              >
                <CategoryMark category={category} className="size-3.5" />
                <span className="truncate font-medium group-hover:underline">{category.name}</span>
                <span className="ms-auto text-sm whitespace-nowrap text-faint">
                  {formatDuration(secondsOf(category.id))}
                </span>
              </button>
              <CategoryMenu
                category={category}
                first={index === 0}
                last={index === active.length - 1}
                used={secondsOf(category.id) > 0 || running?.categoryId === category.id}
                onDelete={() => setDeleting(category)}
              />
            </li>
          ))}
        </ul>
        <Button size="sm" className="mt-3" onClick={() => setEditing("new")}>
          <Plus aria-hidden />
          New category
        </Button>
        {archived.length > 0 && (
          <div className="mt-7">
            <h3 className="text-sm font-medium text-faint">Archived</h3>
            <ul className="mt-1 divide-y divide-line">
              {archived.map((category) => (
                <li key={category.id} className="flex min-h-13 items-center gap-3">
                  <CategoryMark category={category} className="size-3.5 opacity-60" />
                  <span className="min-w-0 truncate text-soft">{category.name}</span>
                  <span className="ms-auto text-sm text-faint">
                    {formatDuration(secondsOf(category.id))}
                  </span>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => change(category.id, { archived: false })}
                  >
                    <ArchiveRestore aria-hidden />
                    Bring back
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {editing && (
        <CategoryDialog
          category={editing === "new" ? null : editing}
          onClosed={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          onClosed={() => setDeleting(null)}
          onConfirm={() => remove(deleting.id)}
          title={`Delete ${deleting.name}?`}
          action="Delete category"
          danger
        >
          <p>There is no time in it, so nothing else changes.</p>
        </ConfirmDialog>
      )}
    </Section>
  );
}

type MenuProps = {
  category: Category;
  first: boolean;
  last: boolean;
  used: boolean;
  onDelete: () => void;
};

function CategoryMenu({ category, first, last, used, onDelete }: MenuProps) {
  const { change, move } = useCategoryActions();
  return (
    <Menu
      trigger={
        <Button variant="quiet" size="icon" aria-label={`Actions for ${category.name}`}>
          <MoreHorizontal aria-hidden />
        </Button>
      }
    >
      <MenuItem icon={ArrowUp} disabled={first} onClick={() => move(category.id, -1)}>
        Move up
      </MenuItem>
      <MenuItem icon={ArrowDown} disabled={last} onClick={() => move(category.id, 1)}>
        Move down
      </MenuItem>
      <MenuSeparator />
      <MenuItem icon={Archive} onClick={() => change(category.id, { archived: true })}>
        Archive
      </MenuItem>
      {!used && (
        <MenuItem icon={Trash2} danger onClick={onDelete}>
          Delete
        </MenuItem>
      )}
    </Menu>
  );
}

type CategoryDialogProps = { category: Category | null; onClosed: () => void };

function CategoryDialog({ category, onClosed }: CategoryDialogProps) {
  const { categories } = useChronicle();
  const dialog = useDialog(onClosed);
  const { add, change } = useCategoryActions();
  const [name, setName] = useState(category?.name ?? "");
  const [submitted, setSubmitted] = useState(false);
  const [color, setColor] = useState<CategoryColor>(
    category?.color ??
      CATEGORY_COLORS.find((option) => categories.every((other) => other.color !== option)) ??
      "green",
  );

  const text = name.trim();
  const twin = categories.find(
    (other) => other.id !== category?.id && other.name.trim().toLowerCase() === text.toLowerCase(),
  );
  const problem = !text
    ? "Give it a name."
    : twin
      ? twin.archived
        ? "An archived category has this name. Bring that one back instead."
        : "There is already a category with this name."
      : null;

  const submit = () => {
    setSubmitted(true);
    if (problem) return;
    if (!category) add(text, color);
    else if (text !== category.name || color !== category.color) {
      change(category.id, { name: text, color });
    }
    dialog.close();
  };

  return (
    <Dialog
      state={dialog}
      title={category ? "Edit category" : "New category"}
      onSubmit={submit}
      footer={
        <Button type="submit" variant="primary" size="lg" className="flex-1">
          {category ? "Save" : "Add category"}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="Name" error={submitted ? problem : null}>
          {(control) => (
            <Input
              {...control}
              value={name}
              maxLength={40}
              autoComplete="off"
              onChange={(event) => setName(event.currentTarget.value)}
            />
          )}
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Colour</legend>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_COLORS.map((option) => (
              <label
                key={option}
                className={cn(
                  "flex size-11 cursor-pointer items-center justify-center rounded-control has-focus-visible:outline-2 has-focus-visible:outline-accent",
                  option === color ? "bg-fill-strong" : "hover:bg-fill",
                )}
              >
                <input
                  type="radio"
                  name="color"
                  value={option}
                  checked={option === color}
                  onChange={() => setColor(option)}
                  className="sr-only"
                  aria-label={option}
                />
                <span
                  aria-hidden
                  className={cn(
                    "size-5 rounded-[5px]",
                    option === color && "ring-2 ring-ink ring-offset-2 ring-offset-fill-strong",
                  )}
                  style={{ background: `var(--category-${option})` }}
                />
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </Dialog>
  );
}
