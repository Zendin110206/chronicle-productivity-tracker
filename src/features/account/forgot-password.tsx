"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { requestPasswordReset } from "@/lib/auth";
import { AccountPage, linkClass } from "./account-page";
import { FORGOT, SENT } from "./megumi/scenes";
import { Problem } from "./problem";
import { textOf, useFormAction } from "./use-form-action";

export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const { busy, problem, onSubmit } = useFormAction(async (data) => {
    await requestPasswordReset(textOf(data, "email"));
    setSent(true);
  });

  return (
    <AccountPage
      title={sent ? "Check your e-mail" : "Forgot your password?"}
      scene={sent ? SENT : FORGOT}
      intro={
        sent
          ? "If there is an account with this address, a link to choose a new password is on its way."
          : "Enter your e-mail and Chronicle will send you a link to choose a new password. Your time stays as it is."
      }
      footer={
        <Link href="/sign-in" className={linkClass}>
          Back to sign in
        </Link>
      }
    >
      {!sent && (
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
          <Problem>{problem}</Problem>
          <Button type="submit" variant="primary" size="lg" disabled={busy}>
            {busy ? "Sending" : "Send the link"}
          </Button>
        </form>
      )}
    </AccountPage>
  );
}
