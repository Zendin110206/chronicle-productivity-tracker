"use client";

import { useState, type SubmitEvent } from "react";

/** Runs the action of a form once, and keeps what went wrong for the page. */
export function useFormAction(action: (data: FormData) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setProblem(null);
    try {
      await action(data);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return { busy, problem, onSubmit };
}

export const textOf = (data: FormData, name: string) => String(data.get(name) ?? "");
