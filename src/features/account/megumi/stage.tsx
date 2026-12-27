"use client";

import { useEffect } from "react";
import { Logo } from "@/components/logo";
import { SquaresArt } from "../squares-art";
import { ClipPlayer } from "./clip-player";
import { Dialogue } from "./dialogue";
import { Petals } from "./petals";
import type { Clip, Scene } from "./scenes";

type Props = {
  scene: Scene;
  /** What may come next on this page. */
  clips?: Clip[];
};

/**
 * Megumi Kato keeps people company who are not signed in. It is a small visual novel,
 * like the one in her story: a picture, her name, and a line that fits to the moment.
 */
export function Stage({ scene, clips = [] }: Props) {
  const blooms = scene.mood === "bloom";
  const calls = blooms || scene.mood === "doubt";
  useEffect(() => {
    // On a phone, somebody may have scrolled down to a button, and would miss her.
    if (calls) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [calls]);

  return (
    <aside
      data-field="running"
      data-mood={scene.mood}
      className="flex flex-col overflow-hidden rounded-b-field bg-field pb-5 text-field-ink md:sticky md:top-3 md:order-last md:m-3 md:h-[calc(100dvh-1.5rem)] md:rounded-field md:pb-0"
    >
      <Logo className="px-6 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3 sm:px-10 md:hidden" />
      <div className="relative isolate aspect-video max-h-[62dvh] shrink-0 overflow-hidden">
        {[...new Set([scene.clip, ...clips])].sort().map((clip) => (
          <ClipPlayer key={clip} clip={clip} active={clip === scene.clip} />
        ))}
      </div>
      <Dialogue scene={scene} />
      <SquaresArt className="mx-8 mt-6 mb-8 min-h-0 flex-1 max-md:hidden" />
      {blooms && <Petals />}
    </aside>
  );
}
