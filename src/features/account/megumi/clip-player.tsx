"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/components/ui/cn";
import type { Clip } from "./scenes";

type Playback = {
  /** The pause before a clip starts again, in milliseconds. Without it, the last picture stays. */
  again?: number;
  /** The second that tells the most, for everybody who prefers no motion. */
  still: number;
};

const PLAYBACK: Record<Clip, Playback> = {
  // She blinks once in it. Without a pause, she would do that all the time.
  rest: { again: 2400, still: 0 },
  hide: { again: 0, still: 0.5 },
  empty: { still: 0.8 },
  welcome: { still: 1.9 },
  hill: { again: 0, still: 0 },
  smile: { again: 0, still: 0 },
  cafe: { again: 0, still: 0 },
};

/** One clip. All clips of a page lie on top of each other, and only one is visible. */
export function ClipPlayer({ clip, active }: { clip: Clip; active: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const { again, still } = PLAYBACK[clip];

  useEffect(() => {
    const element = video.current;
    if (!element || !active) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      element.currentTime = still;
      return;
    }
    let timer: number | undefined;
    // A phone that saves energy may refuse to play. Then the first picture stays.
    const play = () => void element.play().catch(() => undefined);
    const playAgain = () => {
      timer = window.setTimeout(play, again);
    };
    element.currentTime = 0;
    play();
    if (again) element.addEventListener("ended", playAgain);
    return () => {
      window.clearTimeout(timer);
      element.removeEventListener("ended", playAgain);
      element.pause();
    };
  }, [active, again, still]);

  return (
    <video
      ref={video}
      src={`/megumi/${clip}.webm`}
      poster={`/megumi/${clip}.webp`}
      loop={again === 0}
      muted
      playsInline
      preload="auto"
      disablePictureInPicture
      aria-hidden
      className={cn(
        "absolute inset-0 size-full object-cover transition-opacity",
        // The old picture stays below the new one until that has faded in.
        active ? "z-1 duration-200" : "opacity-0 delay-200 duration-0",
      )}
    />
  );
}
