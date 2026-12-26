import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

export type BarListItem = {
  key: string;
  name: ReactNode;
  value: string;
  detail?: string;
  /** From 0 to 1, compared with the longest bar. */
  length: number;
  color: string;
  strong?: boolean;
  onClick?: () => void;
};

/** Rows with a name, a bar, and a number. Easier to compare than the slices of a pie. */
export function BarList({ items }: { items: BarListItem[] }) {
  return (
    <ul>
      {items.map((item) => {
        const content = (
          <>
            <span className="col-start-1 flex min-w-0 items-center gap-2.5 font-medium">
              {item.name}
            </span>
            <span className="col-start-2 row-start-1 text-end">
              {item.detail && <span className="me-3 text-sm text-faint">{item.detail}</span>}
              <span className="font-semibold">{item.value}</span>
            </span>
            <span className="col-span-2 mt-1.5 h-1.5 rounded-full bg-fill">
              <span
                className="block h-full min-w-1 rounded-full"
                style={{ width: `${item.length * 100}%`, background: item.color }}
              />
            </span>
          </>
        );
        const layout = "grid w-full grid-cols-[minmax(0,1fr)_auto] py-2 text-start";
        return (
          <li key={item.key} className={cn(item.strong === false && "opacity-60")}>
            {item.onClick ? (
              <button
                type="button"
                onClick={item.onClick}
                className={cn(layout, "group rounded-md")}
              >
                {content}
              </button>
            ) : (
              <div className={layout}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
