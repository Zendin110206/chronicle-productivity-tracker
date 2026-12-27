"use client";

import { useState, type ReactNode } from "react";
import { Logo } from "@/components/logo";
import { Excuse } from "./megumi/excuse";
import { DOUBT, type Clip, type Scene } from "./megumi/scenes";
import { Stage } from "./megumi/stage";

export const linkClass =
  "font-semibold text-accent hover:underline pointer-coarse:-my-3 pointer-coarse:inline-block pointer-coarse:py-3";

type Props = {
  title: string;
  intro?: ReactNode;
  /** What Megumi does and says at this moment. */
  scene: Scene;
  clips?: Clip[];
  children: ReactNode;
  footer?: ReactNode;
};

/** The frame of the pages for people who are not signed in. */
export function AccountPage({ title, intro, scene, clips = [], children, footer }: Props) {
  /** The scene in which somebody has asked. With the next one, she is back at the form. */
  const [doubted, setDoubted] = useState<Scene | null>(null);
  const doubts = doubted === scene;

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <Stage scene={doubts ? DOUBT : scene} clips={[...clips, scene.clip, DOUBT.clip]} />
      <main className="flex flex-col px-6 pb-8 sm:px-10 md:pt-7">
        <Logo className="max-md:hidden" />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col py-7 md:justify-center md:py-10">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {intro && <div className="mt-2 text-soft">{intro}</div>}
          <div className="mt-6 md:mt-7">{children}</div>
          {footer && <div className="mt-6 text-soft">{footer}</div>}
        </div>
        <Excuse onDoubt={() => setDoubted(doubts ? null : scene)} />
      </main>
    </div>
  );
}
