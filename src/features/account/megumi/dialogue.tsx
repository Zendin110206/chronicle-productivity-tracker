import type { Scene } from "./scenes";

const LETTER_MS = 48;

/**
 * The box at the bottom of every visual novel. The Japanese line is written letter by
 * letter, and the translation waits for it. So there is a moment to understand it alone.
 */
export function Dialogue({ scene }: { scene: Scene }) {
  const letters = Array.from(scene.japanese);
  return (
    <div className="relative z-2 mx-4 -mt-3 md:mx-8">
      <p className="absolute -top-4 left-4 z-1 rounded-lg bg-sakura px-3 py-1 text-sm font-bold text-sakura-ink">
        <span lang="ja">加藤恵</span>
        <span className="sr-only">Megumi Kato</span>
      </p>
      <div
        key={scene.japanese}
        data-mood={scene.mood}
        className="relative min-h-23 rounded-menu bg-surface px-5 pt-5.5 pb-4 text-ink data-[mood=wrong]:motion-safe:animate-shake md:min-h-24 md:px-6"
      >
        <p lang="ja" className="text-lg font-semibold break-words md:text-xl">
          <span className="sr-only">{scene.japanese}</span>
          <span aria-hidden>
            {letters.map((letter, index) => (
              <span
                key={index}
                className="motion-safe:animate-written"
                style={{ animationDelay: `${index * LETTER_MS}ms` }}
              >
                {letter}
              </span>
            ))}
          </span>
        </p>
        <p
          className="mt-0.5 break-words text-soft motion-safe:animate-translated"
          style={{ animationDelay: `${letters.length * LETTER_MS + 260}ms` }}
        >
          {scene.english}
        </p>
        <span
          aria-hidden
          className="absolute right-4 bottom-4 size-2 animate-breathe rounded-[2px] bg-accent"
        />
      </div>
    </div>
  );
}
