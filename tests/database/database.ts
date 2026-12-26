import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";

const MIGRATIONS = join(process.cwd(), "supabase/migrations");

/** The parts of a Supabase project that the migrations rely on. */
const SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    raw_user_meta_data jsonb not null default '{}',
    created_at timestamptz not null default now()
  );
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  $$;
  grant usage on schema auth, public to anon, authenticated, service_role;

  create schema realtime;
  grant usage on schema realtime to authenticated;
  create table realtime.messages (
    topic text not null,
    extension text not null,
    payload jsonb,
    event text,
    private boolean
  );
  alter table realtime.messages enable row level security;
  grant select on realtime.messages to authenticated;
  create function realtime.topic() returns text language sql stable as $$
    select nullif(current_setting('realtime.topic', true), '')
  $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true)
  returns void language sql as $$
    insert into realtime.messages (payload, event, topic, private, extension)
    values (payload, event, topic, private, 'broadcast')
  $$;
`;

/** Older projects hand out rights on everything new in the public schema. */
const GENEROUS_DEFAULTS = `
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

/** Running the migrations takes a second. So it happens once, and every test gets a copy. */
const templates = new Map<boolean, Promise<Blob>>();

function prepare(generous: boolean): Promise<Blob> {
  const template = (async () => {
    const database = await PGlite.create();
    await database.exec(SUPABASE);
    if (generous) await database.exec(GENEROUS_DEFAULTS);
    for (const file of readdirSync(MIGRATIONS).sort()) {
      await database.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
    }
    const copy = await database.dumpDataDir("none");
    await database.close();
    return copy;
  })();
  templates.set(generous, template);
  return template;
}

export type Caller = {
  rpc: <Result>(name: string, args?: Record<string, unknown>) => Promise<Result>;
} & Pick<Transaction, "query" | "exec">;

export class TestDatabase {
  readonly admin: PGlite;

  private constructor(admin: PGlite) {
    this.admin = admin;
  }

  /** A fresh database with all migrations, running inside of this process. */
  static async create(options: { generousDefaults?: boolean } = {}): Promise<TestDatabase> {
    const generous = options.generousDefaults ?? true;
    const template = await (templates.get(generous) ?? prepare(generous));
    return new TestDatabase(await PGlite.create({ loadDataDir: template }));
  }

  async signUp(email: string, metadata: Record<string, string> = {}): Promise<string> {
    const result = await this.admin.query<{ id: string }>(
      "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
      [email, metadata],
    );
    return result.rows[0].id;
  }

  /** Lets more than one account sign up, which only the owner can normally allow. */
  async openSignups(): Promise<void> {
    await this.admin.exec("update private.instance set signups_open = true");
  }

  /** Runs queries the way the API does it: with the role and the id of the caller. */
  async as<Result>(user: string | null, run: (caller: Caller) => Promise<Result>): Promise<Result> {
    return this.admin.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        user ? JSON.stringify({ sub: user, role: "authenticated" }) : "",
      ]);
      await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
      return run({
        query: tx.query.bind(tx),
        exec: tx.exec.bind(tx),
        rpc: async <Value>(name: string, args: Record<string, unknown> = {}) => {
          const names = Object.keys(args);
          const list = names.map((key, index) => `${key} => $${index + 1}`).join(", ");
          const result = await tx.query<{ value: Value }>(
            `select public.${name}(${list}) as value`,
            Object.values(args),
          );
          return result.rows[0].value;
        },
      });
    });
  }

  close(): Promise<void> {
    return this.admin.close();
  }
}
