import { Logo } from "@/components/logo";

/** Shown to somebody who runs their own copy and has not connected a database yet. */
export function SetupHelp() {
  return (
    <main className="mx-auto max-w-xl px-5 py-16">
      <Logo />
      <h1 className="mt-10 text-2xl font-semibold">Connect a database first</h1>
      <p className="mt-3 text-soft">
        Chronicle keeps your time in a Supabase project of your own, and it does not know yet where
        that is. Copy <code className="font-semibold text-ink">.env.example</code> to{" "}
        <code className="font-semibold text-ink">.env.local</code>, fill in these two values, and
        start it again.
      </p>
      <pre className="mt-5 overflow-x-auto rounded-control bg-fill p-4 text-sm">
        {"NEXT_PUBLIC_SUPABASE_URL=\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="}
      </pre>
      <p className="mt-5 text-soft">The readme explains every step. It takes about ten minutes.</p>
    </main>
  );
}
