"use client";

import { Toast as Base } from "@base-ui/react/toast";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

const manager = Base.createToastManager();

type Options = {
  description?: string;
  action?: { label: string; onClick: () => void };
  /** Errors stay twice as long and are read out at once. */
  type?: "info" | "error";
};

/** Shows a short message. It can be called from anywhere, also outside of React. */
export function toast(title: string, options: Options = {}): void {
  const { action, description, type = "info" } = options;
  const id = manager.add({
    title,
    description,
    type,
    priority: type === "error" ? "high" : "low",
    timeout: type === "error" || action ? 10_000 : 5_000,
    actionProps: action
      ? {
          children: action.label,
          onClick: () => {
            action.onClick();
            manager.close(id);
          },
        }
      : undefined,
  });
}

function List() {
  const { toasts } = Base.useToastManager();
  return toasts.map((item) => (
    <Base.Root
      key={item.id}
      toast={item}
      className={cn(
        "absolute inset-x-0 bottom-0 z-[calc(100-var(--toast-index))] h-(--toast-frontmost-height) rounded-menu border border-line bg-surface text-ink shadow-pop data-expanded:h-auto",
        "translate-x-(--toast-swipe-movement-x) translate-y-[calc(var(--toast-swipe-movement-y)-var(--toast-index)*0.6rem)] scale-[calc(1-var(--toast-index)*0.04)] transition-[translate,scale,opacity] duration-250 ease-out",
        "data-expanded:translate-y-[calc(var(--toast-swipe-movement-y)-var(--toast-offset-y)-var(--toast-index)*0.6rem)] data-expanded:scale-100",
        "data-ending-style:translate-y-[150%] data-ending-style:opacity-0 data-limited:opacity-0 data-starting-style:translate-y-[150%]",
      )}
    >
      {/* While they lie on top of each other, only the text of the first one shows. */}
      <Base.Content className="flex items-center gap-3 overflow-hidden py-2.5 ps-4 pe-2.5 transition-opacity data-behind:opacity-0 data-expanded:opacity-100">
        <div className="min-w-0 flex-1 py-1">
          <Base.Title
            className={cn("text-sm font-semibold", item.type === "error" && "text-danger")}
          />
          <Base.Description className="mt-0.5 text-sm text-soft" />
        </div>
        <Base.Action className="h-9 shrink-0 rounded-lg px-3 text-sm font-semibold text-accent hover:bg-fill pointer-coarse:h-11" />
        <Base.Close
          aria-label="Dismiss"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-faint hover:bg-fill hover:text-ink pointer-coarse:size-11"
        >
          <X aria-hidden className="size-4" />
        </Base.Close>
      </Base.Content>
    </Base.Root>
  ));
}

export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <Base.Provider toastManager={manager}>
      {children}
      <Base.Portal>
        <Base.Viewport
          data-toasts
          className="fixed inset-x-4 bottom-[calc(5.25rem+var(--dock,0rem)+env(safe-area-inset-bottom))] z-60 mx-auto max-w-md sm:right-6 sm:left-auto sm:w-96 md:bottom-6"
        >
          <List />
        </Base.Viewport>
      </Base.Portal>
    </Base.Provider>
  );
}
