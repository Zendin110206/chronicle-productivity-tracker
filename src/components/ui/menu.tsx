"use client";

import { Menu as Base } from "@base-ui/react/menu";
import type { ComponentType, ReactElement, ReactNode } from "react";
import { cn } from "./cn";
import { optionClass } from "./option";

type Props = {
  trigger: ReactElement;
  children: ReactNode;
  align?: "start" | "end";
  className?: string;
};

export function Menu({ trigger, children, align = "end", className }: Props) {
  return (
    <Base.Root>
      <Base.Trigger render={trigger} />
      <Base.Portal>
        <Base.Positioner
          className="z-50 outline-none"
          sideOffset={6}
          align={align}
          collisionPadding={12}
        >
          <Base.Popup
            className={cn(
              "max-w-(--available-width) min-w-44 origin-(--transform-origin) rounded-menu border border-line bg-surface p-1 text-ink shadow-pop outline-none",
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

type ItemProps = {
  icon?: ComponentType<{ className?: string }>;
  children: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
};

export function MenuItem({ icon: Icon, children, onClick, danger, disabled }: ItemProps) {
  return (
    <Base.Item
      onClick={onClick}
      disabled={disabled}
      className={cn(
        optionClass,
        "px-2.5 data-disabled:opacity-45",
        danger &&
          "text-danger data-highlighted:bg-danger-soft dark:data-highlighted:bg-danger-soft",
      )}
    >
      {Icon && <Icon className={cn("size-4 shrink-0 optical", !danger && "text-soft")} />}
      {children}
    </Base.Item>
  );
}

export function MenuSeparator() {
  return <Base.Separator className="-mx-1 my-1 h-px bg-line" />;
}
