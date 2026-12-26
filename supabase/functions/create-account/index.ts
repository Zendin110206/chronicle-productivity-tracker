// Creates an account that can be used right away.
//
// A new Supabase project only lets people in after they clicked a link in an
// e-mail, and its built-in mail service only writes to members of the project.
// For a private app this is a lot of trouble for nothing. This function makes the
// account directly, with the secret key that never leaves Supabase.
//
// Anybody can call it, so the database decides: sign-ups are only open for the
// first account, and later only when the owner opens them in the settings.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

function answer(status: number, body: Record<string, unknown>): Response {
  return Response.json(body, { status, headers: corsHeaders });
}

function secretKey(): string {
  const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
  // Older projects only have the service role key.
  return keys ? JSON.parse(keys).default : Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return answer(405, { message: "Use POST." });

  const input = await request.json().catch(() => null);
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input?.password === "string" ? input.password : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return answer(400, { code: "bad_email", message: "This is not an e-mail address." });
  }
  if (password.length < 8 || password.length > 72) {
    return answer(400, {
      code: "bad_password",
      message: "The password needs 8 to 72 characters.",
    });
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const open = await admin.rpc("signups_open");
  if (open.error) {
    console.error("signups_open failed", open.error);
    return answer(500, { message: "The account could not be created. Try again in a moment." });
  }
  if (!open.data) {
    return answer(403, { code: "signups_closed", message: "Sign-ups are closed." });
  }

  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      display_name: typeof input.displayName === "string" ? input.displayName.slice(0, 60) : "",
      time_zone: typeof input.timeZone === "string" ? input.timeZone.slice(0, 60) : "",
    },
  });
  if (!error) return answer(201, { created: true });

  if (error.code === "email_exists") {
    return answer(409, {
      code: "email_exists",
      message: "There is already an account with this e-mail.",
    });
  }
  if (error.code === "weak_password") {
    return answer(400, { code: "bad_password", message: error.message });
  }
  console.error("createUser failed", error);
  return answer(500, { message: "The account could not be created. Try again in a moment." });
});
