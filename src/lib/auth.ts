import { FunctionsHttpError, type AuthError } from "@supabase/supabase-js";
import { supabase } from "./supabase/client";

/** A problem that can be shown to the person in front of the screen. */
export class AuthProblem extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

export const NO_CONNECTION =
  "Chronicle cannot reach the server. Check your connection and try again.";

function problemOf(error: AuthError): AuthProblem {
  switch (error.code) {
    case "invalid_credentials":
      return new AuthProblem("The e-mail or the password is wrong.", error.code);
    case "email_not_confirmed":
      return new AuthProblem("Open the link in the e-mail from Chronicle first.", error.code);
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return new AuthProblem("Too many tries. Wait a few minutes and try again.", error.code);
    case "weak_password":
    case "same_password":
      return new AuthProblem(error.message, error.code);
  }
  return new AuthProblem(!error.status || error.status >= 500 ? NO_CONNECTION : error.message);
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw problemOf(error);
}

export type NewAccount = { displayName: string; email: string; password: string };

/**
 * Creates an account and signs in. Usually the create-account function does the
 * work. A copy of Chronicle without that function falls back to the normal
 * sign-up of Supabase, which may ask for a confirmation by e-mail.
 */
export async function signUp(account: NewAccount): Promise<"signed_in" | "confirm_email"> {
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Windows has one zone for both cities, and browsers call it Bangkok.
  const timeZone = device === "Asia/Bangkok" ? "Asia/Jakarta" : device;
  const { error } = await supabase().functions.invoke("create-account", {
    body: { ...account, timeZone },
  });

  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response;
    if (response.status !== 404) {
      const body = await response.json().catch(() => null);
      throw new AuthProblem(body?.message ?? NO_CONNECTION, body?.code);
    }
    const { data, error: signUpError } = await supabase().auth.signUp({
      email: account.email.trim(),
      password: account.password,
      options: {
        data: { display_name: account.displayName, time_zone: timeZone },
        emailRedirectTo: window.location.origin,
      },
    });
    if (signUpError) throw problemOf(signUpError);
    return data.session ? "signed_in" : "confirm_email";
  }
  if (error) throw new AuthProblem(NO_CONNECTION);

  await signIn(account.email, account.password);
  return "signed_in";
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) throw problemOf(error);
}

export async function changePassword(password: string): Promise<void> {
  const { error } = await supabase().auth.updateUser({ password });
  if (error) throw problemOf(error);
}

/**
 * Only paths inside of Chronicle are followed after signing in. Browsers drop tabs and
 * line breaks from an address, so "/<tab>/evil.example" would lead somewhere else.
 */
export function safeNext(next: string | null): string {
  return next && /^\/(?![/\\])[^\t\n\r]*$/.test(next) ? next : "/";
}
