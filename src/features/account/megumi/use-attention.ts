"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FocusEvent } from "react";
import { NO_CONNECTION } from "@/lib/auth";
import { textOf } from "../use-form-action";
import type { Scene } from "./scenes";

/** Long enough for her to turn around and to say hello. */
const WELCOME_MS = 2400;

type Scenes = Record<"hello" | "password" | "visible" | "wrong" | "offline" | "done", Scene>;

type Situation = {
  problem: string | null;
  signedIn: boolean;
  /** The page that opens for everybody who is signed in. */
  next: string;
};

/** Follows what somebody does in a form, and picks the scene for it. */
export function useAttention(scenes: Scenes, { problem, signedIn, next }: Situation) {
  const router = useRouter();
  const [field, setField] = useState("");
  const [name, setName] = useState("");
  const [visible, setVisible] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  /** After a problem, she stays disappointed until the next letter. */
  const [forgiven, setForgiven] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    // Only who has just come in is welcomed. Everybody else was here already.
    const timer = window.setTimeout(() => router.replace(next), submitted ? WELCOME_MS : 0);
    return () => window.clearTimeout(timer);
  }, [signedIn, submitted, router, next]);

  const pick = (): Scene => {
    if (signedIn && submitted) return scenes.done;
    if (problem && !forgiven) return problem === NO_CONNECTION ? scenes.offline : scenes.wrong;
    if (visible) return scenes.visible;
    return field === "password" ? scenes.password : scenes.hello;
  };

  return {
    scene: pick(),
    /** The name in the form, as soon as somebody goes on to the next field. */
    name: field === "email" ? name : "",
    setVisible,
    watch: {
      onFocus: (event: FocusEvent<HTMLFormElement>) => {
        // The way to a button is no reason to look up.
        if (!(event.target instanceof HTMLInputElement)) return;
        setField(event.target.name);
        setName(textOf(new FormData(event.currentTarget), "name").trim());
      },
      onInput: () => setForgiven(true),
      onSubmitCapture: () => {
        setForgiven(false);
        setSubmitted(true);
      },
    },
  };
}
