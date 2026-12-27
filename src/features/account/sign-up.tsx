"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { SetupHelp } from "@/features/shell/setup-help";
import { signUp } from "@/lib/auth";
import { isConfigured } from "@/lib/supabase/client";
import { REPOSITORY_URL } from "@/lib/project";
import { useAccount } from "@/state/account";
import { AccountPage, linkClass } from "./account-page";
import { CLOSED, clipsOf, rememberName, SENT, SIGN_UP } from "./megumi/scenes";
import { useAttention } from "./megumi/use-attention";
import { PasswordInput } from "./password-input";
import { Problem } from "./problem";
import { textOf, useFormAction } from "./use-form-action";
import { useSignupsOpen } from "./use-signups-open";

export function SignUp() {
  const account = useAccount();
  const signupsOpen = useSignupsOpen();
  const [confirm, setConfirm] = useState(false);
  const signedIn = typeof account === "object";
  const { busy, problem, onSubmit } = useFormAction(async (data) => {
    const result = await signUp({
      displayName: textOf(data, "name").trim(),
      email: textOf(data, "email"),
      password: textOf(data, "password"),
    });
    setConfirm(result === "confirm_email");
  });

  const { scene, name, watch, setVisible } = useAttention(SIGN_UP, {
    problem,
    signedIn,
    next: "/",
  });

  const signInLink = (
    <>
      Already have an account?{" "}
      <Link href="/sign-in" className={linkClass}>
        Sign in
      </Link>
    </>
  );

  if (!isConfigured) return <SetupHelp />;
  if (confirm) {
    return (
      <AccountPage
        title="Check your e-mail"
        scene={SENT}
        intro="Open the link in it to finish your account. After that you can sign in."
        footer={signInLink}
      >
        {null}
      </AccountPage>
    );
  }
  if (signupsOpen === false && !signedIn) {
    return (
      <AccountPage
        title="This copy is private"
        scene={CLOSED}
        intro="Its owner has closed sign-ups. Chronicle is open source, so you can run your own copy for free."
        footer={signInLink}
      >
        <a href={REPOSITORY_URL} className={linkClass} rel="noreferrer">
          Get your own copy on GitHub
        </a>
      </AccountPage>
    );
  }
  return (
    <AccountPage
      title="Create your account"
      scene={name && scene === SIGN_UP.hello ? rememberName(name) : scene}
      clips={clipsOf(SIGN_UP)}
      intro="Your account keeps your time private. Nobody else can see or change it."
      footer={signInLink}
    >
      <form onSubmit={onSubmit} {...watch} className="flex flex-col gap-4.5">
        <Field label="Your name">
          {(control) => (
            <Input
              {...control}
              name="name"
              autoComplete="given-name"
              maxLength={60}
              required
              autoFocus
            />
          )}
        </Field>
        <Field label="E-mail">
          {(control) => (
            <Input {...control} name="email" type="email" autoComplete="username" required />
          )}
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          {(control) => (
            <PasswordInput
              {...control}
              name="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              onVisibleChange={setVisible}
            />
          )}
        </Field>
        <Problem>{problem}</Problem>
        <Button type="submit" variant="primary" size="lg" disabled={busy || signedIn}>
          {busy || signedIn ? "Creating your account" : "Create account"}
        </Button>
      </form>
    </AccountPage>
  );
}
