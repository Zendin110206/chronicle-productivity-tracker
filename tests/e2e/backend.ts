import { randomUUID } from "node:crypto";

/*
 * Talks to the database behind the app, to prepare accounts and sessions quickly.
 * It is the demo server by default, and a real Supabase stack in the pipeline.
 */
export const SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? "http://localhost:54390";
const KEY = process.env.E2E_SUPABASE_KEY ?? "demo";

/** Everything here only exists on this computer, so the password may be read by anybody. */
export const PASSWORD = "correct-horse-battery";

export type TestAccount = { email: string; authSession: string; token: string };

async function post(path: string, body: unknown, token = KEY): Promise<Response> {
  return fetch(`${SUPABASE_URL}${path}`, {
    method: "POST",
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

export async function createAccount(name = "Tester"): Promise<TestAccount> {
  const email = `${randomUUID()}@chronicle.test`;
  const created = await post("/functions/v1/create-account", {
    email,
    password: PASSWORD,
    displayName: name,
    timeZone: "Asia/Jakarta",
  });
  if (!created.ok) throw new Error(`No account: ${created.status} ${await created.text()}`);
  return signIn(email);
}

export async function signIn(email: string): Promise<TestAccount> {
  const response = await post("/auth/v1/token?grant_type=password", { email, password: PASSWORD });
  if (!response.ok) throw new Error(`No sign-in: ${response.status} ${await response.text()}`);
  const session = await response.json();
  return { email, authSession: JSON.stringify(session), token: session.access_token };
}

export async function callFunction<Result>(
  account: TestAccount,
  name: string,
  args: object = {},
): Promise<Result> {
  const response = await post(`/rest/v1/rpc/${name}`, args, account.token);
  const text = await response.text();
  if (!response.ok) throw new Error(`${name}: ${response.status} ${text}`);
  return (text ? JSON.parse(text) : undefined) as Result;
}

type SeedSession = {
  note?: string;
  category_id?: string | null;
  started_at?: string;
  ended_at?: string;
  entry_date?: string;
  fixed_seconds?: number;
};

export async function addSessions(account: TestAccount, sessions: SeedSession[]): Promise<void> {
  await callFunction(account, "restore_backup", {
    p_categories: [],
    p_sessions: sessions.map((session) => ({
      id: randomUUID(),
      source: session.entry_date ? "manual" : "timer",
      category_id: null,
      note: "",
      started_at: null,
      ended_at: null,
      entry_date: null,
      fixed_seconds: null,
      adjusted: false,
      pauses: [],
      ...session,
    })),
  });
}
