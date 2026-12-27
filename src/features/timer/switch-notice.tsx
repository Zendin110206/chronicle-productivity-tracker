"use client";

import { categoryName } from "@/lib/categories";
import { productiveSeconds, type Session } from "@/lib/sessions/session";
import { formatDuration } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";
import { FieldNotice } from "./field-notice";

/** Another category was chosen while the timer runs. `at` is the moment when that happened. */
export type SwitchQuestion = { sessionId: string; categoryId: string | null; at: number };

/** Below this, somebody only corrects what they have just started. */
export const ASK_AFTER_SECONDS = 60;

type Props = {
  question: SwitchQuestion;
  session: Session;
  onDone: () => void;
  className?: string;
};

/**
 * Forty minutes of Japanese must not turn into something else, only because the next
 * subject begins. So Chronicle asks what the new category is meant for.
 */
export function SwitchNotice({ question, session, onDone, className }: Props) {
  const { categories, draft, switchCategory, changeRunning } = useChronicle();
  const { categoryId, at } = question;
  const choose = (apply: () => void) => () => {
    draft.setCategoryId(categoryId);
    apply();
    onDone();
  };
  return (
    <FieldNotice
      title={`Switch to ${categoryName(categories, categoryId)}?`}
      className={className}
      actions={[
        { label: "From now on", onClick: choose(() => switchCategory(categoryId, at)) },
        { label: "The whole session", onClick: choose(() => changeRunning({ categoryId })) },
        { label: "Cancel", onClick: onDone },
      ]}
    >
      The {formatDuration(productiveSeconds(session, at))} so far can stay in{" "}
      {categoryName(categories, session.categoryId)}, and the timer goes on without a gap. Or the
      whole session changes.
    </FieldNotice>
  );
}
