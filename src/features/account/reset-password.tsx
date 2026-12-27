"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { changePassword } from "@/lib/auth";
import { useAccount } from "@/state/account";
import { AccountPage, linkClass } from "./account-page";
import { EXPIRED, NEW_PASSWORD } from "./megumi/scenes";
import { PasswordInput } from "./password-input";
import { Problem } from "./problem";
import { textOf, useFormAction } from "./use-form-action";

/** The link in the e-mail signs people in and leads here. */
export function ResetPassword() {
  const router = useRouter();
  const account = useAccount();
  const { busy, problem, onSubmit } = useFormAction(async (data) => {
    await changePassword(textOf(data, "password"));
    router.replace("/");
  });

  if (account === "none") {
    return (
      <AccountPage
        title="This link no longer works"
        scene={EXPIRED}
        intro="A link to choose a new password works once, and only for an hour."
        footer={
          <Link href="/forgot-password" className={linkClass}>
            Send a new link
          </Link>
        }
      >
        {null}
      </AccountPage>
    );
  }
  return (
    <AccountPage title="Choose a new password" scene={NEW_PASSWORD}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4.5">
        <Field label="New password" hint="At least 8 characters.">
          {(control) => (
            <PasswordInput
              {...control}
              name="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              autoFocus
            />
          )}
        </Field>
        <Problem>{problem}</Problem>
        <Button type="submit" variant="primary" size="lg" disabled={busy}>
          {busy ? "Saving" : "Save password"}
        </Button>
      </form>
    </AccountPage>
  );
}
