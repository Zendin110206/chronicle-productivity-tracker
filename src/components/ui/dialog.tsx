"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Dialog as Base } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { Button } from "./button";
import { cn } from "./cn";

const backdrop =
  "fixed inset-0 z-40 bg-black/35 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 dark:bg-black/60";

/** A sheet at the bottom of a phone, and a window on a larger screen. */
const popup = cn(
  "fixed z-50 flex max-h-[min(44rem,calc(100dvh-2rem))] w-full flex-col overflow-hidden bg-surface text-ink shadow-pop outline-none",
  "transition-[opacity,translate,scale] duration-200 ease-out",
  "inset-x-0 bottom-0 rounded-t-sheet max-sm:data-ending-style:translate-y-full max-sm:data-starting-style:translate-y-full",
  "sm:inset-auto sm:left-1/2 sm:-translate-x-1/2 sm:rounded-sheet sm:border sm:border-line",
  "sm:data-ending-style:scale-98 sm:data-ending-style:opacity-0 sm:data-starting-style:scale-98 sm:data-starting-style:opacity-0",
);

export type DialogState = { open: boolean; close: () => void; onClosed: () => void };

/**
 * A dialog exists as long as its parent renders it. To close, it first fades out,
 * and tells its parent when that is done.
 */
export function useDialog(onClosed: () => void): DialogState {
  const [open, setOpen] = useState(true);
  return { open, close: () => setOpen(false), onClosed };
}

type Props = {
  state: DialogState;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** The buttons at the bottom. They stay visible while the content scrolls. */
  footer?: ReactNode;
  /** Makes the dialog a form, so that Enter works in every box. */
  onSubmit?: (event: SubmitEvent<HTMLFormElement>) => void;
  className?: string;
};

const FIELDS = ":is(input:not([type=radio], [type=checkbox], [type=file]), textarea)";

export function Dialog(props: Props) {
  const { state, title, description, children, footer, onSubmit, className } = props;
  const frame = useRef<HTMLDivElement>(null);

  /** The first box to type in. On a phone, the keyboard would cover half of the dialog. */
  const firstField = () => {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const field = touch ? null : frame.current?.querySelector<HTMLElement>(FIELDS);
    return field ?? frame.current;
  };

  const content = (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
        {children}
      </div>
      {footer && (
        <div className="flex items-center gap-2.5 border-t border-line px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
          {footer}
        </div>
      )}
    </>
  );

  return (
    <Base.Root
      open={state.open}
      onOpenChange={(open) => !open && state.close()}
      onOpenChangeComplete={(open) => !open && state.onClosed()}
    >
      <Base.Portal>
        <Base.Backdrop data-backdrop className={backdrop} />
        <Base.Popup
          ref={frame}
          initialFocus={firstField}
          // The upper edge stays where it is when the content grows.
          className={cn(
            popup,
            "[--top:max(2rem,10vh)] sm:top-(--top) sm:max-h-[min(44rem,calc(100dvh-var(--top)-1.5rem))] sm:max-w-lg",
            className,
          )}
        >
          <div className="flex items-start gap-4 px-5 pt-5 pb-1 sm:px-6">
            <div className="min-w-0 flex-1">
              <Base.Title className="text-lg font-semibold">{title}</Base.Title>
              {description && (
                <Base.Description className="mt-1 text-sm text-soft">
                  {description}
                </Base.Description>
              )}
            </div>
            <Base.Close
              render={
                <Button variant="quiet" size="icon" aria-label="Close" className="-mt-1 -mr-2" />
              }
            >
              <X aria-hidden />
            </Base.Close>
          </div>
          {onSubmit ? (
            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
                event.preventDefault();
                onSubmit(event);
              }}
            >
              {content}
            </form>
          ) : (
            content
          )}
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  );
}

type ConfirmProps = {
  /** Called when the dialog is gone, whatever was chosen. */
  onClosed: () => void;
  onConfirm: () => void;
  title: string;
  children: ReactNode;
  /** Says what the button does, for example "Delete category". */
  action: string;
  danger?: boolean;
};

export function ConfirmDialog(props: ConfirmProps) {
  const { open, close, onClosed } = useDialog(props.onClosed);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => !next && close()}
      onOpenChangeComplete={(next) => !next && onClosed()}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop data-backdrop className={backdrop} />
        <AlertDialog.Popup
          className={cn(popup, "p-5 sm:top-1/2 sm:max-w-md sm:-translate-y-1/2 sm:p-6")}
        >
          <AlertDialog.Title className="text-lg font-semibold">{props.title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-soft" render={<div />}>
            {props.children}
          </AlertDialog.Description>
          <div className="mt-6 flex flex-col-reverse gap-2.5 pb-[env(safe-area-inset-bottom)] sm:flex-row sm:justify-end">
            <AlertDialog.Close render={<Button />}>Cancel</AlertDialog.Close>
            <Button
              variant={props.danger ? "danger" : "primary"}
              onClick={() => {
                props.onConfirm();
                close();
              }}
            >
              {props.action}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
