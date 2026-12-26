"use client";

import { Popover as Base } from "@base-ui/react/popover";
import type { ReactElement, ReactNode } from "react";
import { cn } from "./cn";

type Props = {
  /** Says what opened, for people who cannot see it. */
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactElement;
  children: ReactNode;
  align?: "start" | "center" | "end";
  className?: string;
};

export function Popover(props: Props) {
  const { label, open, onOpenChange, trigger, children, align, className } = props;
  return (
    <Base.Root open={open} onOpenChange={onOpenChange}>
      <Base.Trigger render={trigger} />
      <Base.Portal>
        <Base.Positioner
          className="z-50 outline-none"
          sideOffset={6}
          align={align ?? "start"}
          collisionPadding={12}
        >
          <Base.Popup
            aria-label={label}
            className={cn(
              "max-h-(--available-height) origin-(--transform-origin) overflow-y-auto rounded-menu border border-line bg-surface p-2.5 text-ink shadow-pop outline-none",
              "transition-[opacity,scale] duration-120 data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0",
              className,
            )}
          >
            {children}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
