"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { SetupHelp } from "@/features/shell/setup-help";
import { safeNext, signIn } from "@/lib/auth";
import { isConfigured } from "@/lib/supabase/client";
import { useAccount } from "@/state/account";
import { AccountPage, linkClass } from "./account-page";
import { PasswordInput } from "./password-input";
import { Problem } from "./problem";
import { textOf, useFormAction } from "./use-form-action";
import { useSignupsOpen } from "./use-signups-open";

export function SignIn() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const account = useAccount();
  const signupsOpen = useSignupsOpen();
  const signedIn = typeof account === "object";
  const { busy, problem, onSubmit } = useFormAction((data) =>
    signIn(textOf(data, "email"), textOf(data, "password")),
  );

  useEffect(() => {
    if (signedIn) router.replace(next);
  }, [signedIn, router, next]);

  if (!isConfigured) return <SetupHelp />;
  return (
    <AccountPage
      title="Sign in"
      footer={
        signupsOpen && (
          <>
            New here?{" "}
            <Link href="/sign-up" className={linkClass}>
              Create an account
            </Link>
          </>
        )
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4.5">
        <Field label="E-mail">
          {(control) => (
            <Input
              {...control}
              name="email"
              type="email"
              autoComplete="username"
              required
              autoFocus
            />
          )}
        </Field>
        <div className="relative">
          <Field label="Password">
            {(control) => (
              <PasswordInput
                {...control}
                name="password"
                autoComplete="current-password"
                required
              />
            )}
          </Field>
          <Link
            href="/forgot-password"
            className="absolute top-0 right-0 text-sm font-medium text-accent hover:underline pointer-coarse:-my-3 pointer-coarse:py-3"
          >
            Forgot your password?
          </Link>
        </div>
        <Problem>{problem}</Problem>
        <Button type="submit" variant="primary" size="lg" disabled={busy || signedIn}>
          {busy || signedIn ? "Signing in" : "Sign in"}
        </Button>
      </form>
    </AccountPage>
  );
}
