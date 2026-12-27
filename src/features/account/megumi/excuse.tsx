/** Somebody has to explain what an anime girl does on the sign-in page of a time tracker. */
export function Excuse({ onDoubt }: { onDoubt: () => void }) {
  return (
    <div className="mx-auto w-full max-w-sm text-sm text-soft">
      <p className="mb-1.5 w-fit rounded-md bg-accent-soft px-2 py-0.5 text-xs font-bold text-accent">
        A note from the developer
      </p>
      <p>
        Yes, I&apos;m cringing too. But believe me,{" "}
        <button
          type="button"
          onClick={onDoubt}
          className="font-medium text-ink underline decoration-faint decoration-dotted underline-offset-4 hover:decoration-solid"
        >
          I&apos;m still normal
        </button>
        , okay? I was just having too much fun, I guess.
      </p>
    </div>
  );
}
