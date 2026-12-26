import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { SquaresArt, SquaresBand } from "./squares-art";

export const linkClass =
  "font-semibold text-accent hover:underline pointer-coarse:-my-3 pointer-coarse:inline-block pointer-coarse:py-3";

type Props = { title: string; intro?: ReactNode; children: ReactNode; footer?: ReactNode };

/** The frame of the pages for people who are not signed in. */
export function AccountPage({ title, intro, children, footer }: Props) {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <header
        data-field="running"
        className="flex flex-col gap-7 rounded-b-field bg-field px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-6 text-field-ink sm:px-10 md:hidden"
      >
        <Logo />
        <SquaresBand />
      </header>
      <main className="flex flex-col px-6 pb-8 sm:px-10 md:pt-7">
        <Logo className="max-md:hidden" />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col py-9 md:justify-center md:py-10">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {intro && <div className="mt-2 text-soft">{intro}</div>}
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-6 text-soft">{footer}</div>}
        </div>
      </main>
      <aside
        data-field="running"
        className="sticky top-3 m-3 hidden h-[calc(100dvh-1.5rem)] flex-col gap-10 overflow-hidden rounded-field bg-field p-10 text-field-ink md:flex xl:p-14"
      >
        <p className="max-w-md text-2xl font-semibold tracking-tight text-balance">
          One square for every day. The more time you put in, the greener it gets.
        </p>
        <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden">
          <SquaresArt />
        </div>
      </aside>
    </div>
  );
}
