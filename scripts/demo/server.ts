/*
 * A small stand-in for a Supabase project. It runs the real migrations in an
 * in-memory PostgreSQL and answers the few requests that Chronicle makes, so the
 * app can be tried and tested without Docker and without any account. Everything
 * is gone when it stops. Never use it for real data.
 */
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { TestDatabase, type Caller } from "../../tests/database/database.ts";

type User = { id: string; email: string; password: string; metadata: Record<string, string> };
type Answer = { status: number; body?: unknown };

const secret = randomBytes(32);
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const sign = (text: string) => createHmac("sha256", secret).update(text).digest("base64url");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*, authorization",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

export class DemoServer {
  private readonly users = new Map<string, User>();
  private readonly refreshTokens = new Map<string, string>();
  private readonly server = createServer(
    (request, response) => void this.handle(request, response),
  );

  readonly database: TestDatabase;

  private constructor(database: TestDatabase) {
    this.database = database;
    // The app also listens for changes over a socket. Accept it and stay silent:
    // Chronicle then looks for changes by itself once a minute.
    this.server.on("upgrade", (request, socket) => {
      const key = `${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`;
      const accept = createHash("sha1").update(key).digest("base64");
      socket.on("error", () => socket.destroy());
      socket.write(
        `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
      );
    });
  }

  static async start(port: number): Promise<DemoServer> {
    const demo = new DemoServer(await TestDatabase.create());
    await new Promise<void>((resolve) => demo.server.listen(port, "127.0.0.1", resolve));
    return demo;
  }

  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
    await this.database.close();
  }

  async createUser(
    email: string,
    password: string,
    metadata: Record<string, string>,
  ): Promise<User> {
    const id = await this.database.signUp(email, metadata);
    const user = { id, email, password: hash(password), metadata };
    this.users.set(email, user);
    return user;
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (request.method === "OPTIONS") {
      response.writeHead(204, CORS).end();
      return;
    }
    const url = new URL(request.url ?? "/", "http://localhost");
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const text = Buffer.concat(chunks).toString();
    const body = text ? JSON.parse(text) : {};
    let answer: Answer;
    try {
      answer = await this.route(request, url, body);
    } catch (error) {
      answer = { status: 500, body: { message: (error as Error).message } };
    }
    response.writeHead(answer.status, { ...CORS, "Content-Type": "application/json" });
    response.end(answer.body === undefined ? undefined : JSON.stringify(answer.body));
  }

  private async route(request: IncomingMessage, url: URL, body: Record<string, unknown>) {
    const [area, , ...path] = url.pathname.split("/").filter(Boolean);
    if (area === "functions" && path[0] === "create-account") return this.createAccount(body);
    if (area === "auth") return this.auth(request, url, path.join("/"), body);
    if (area === "rest") return this.rest(request, url, path, body);
    return { status: 404, body: { message: "Not part of the demo" } };
  }

  // Accounts --------------------------------------------------------------------

  private async createAccount(body: Record<string, unknown>): Promise<Answer> {
    const email = String(body.email).trim().toLowerCase();
    const open = await this.database.as(null, ({ rpc }) => rpc<boolean>("signups_open"));
    if (!open) {
      return { status: 403, body: { code: "signups_closed", message: "Sign-ups are closed." } };
    }
    if (this.users.has(email)) {
      return {
        status: 409,
        body: { code: "email_exists", message: "There is already an account with this e-mail." },
      };
    }
    await this.createUser(email, String(body.password), {
      display_name: String(body.displayName ?? ""),
      time_zone: String(body.timeZone ?? ""),
    });
    return { status: 201, body: { created: true } };
  }

  private async auth(
    request: IncomingMessage,
    url: URL,
    path: string,
    body: Record<string, unknown>,
  ): Promise<Answer> {
    if (path === "token" && url.searchParams.get("grant_type") === "password") {
      const user = this.users.get(String(body.email).toLowerCase());
      if (!user || user.password !== hash(String(body.password))) {
        return {
          status: 400,
          body: { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" },
        };
      }
      return { status: 200, body: this.session(user) };
    }
    if (path === "token") {
      const user = this.users.get(this.refreshTokens.get(String(body.refresh_token)) ?? "");
      if (user) return { status: 200, body: this.session(user) };
      return {
        status: 400,
        body: { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" },
      };
    }
    if (path === "recover") return { status: 200, body: {} };
    if (path === "logout") return { status: 204 };
    const user = this.userOf(request);
    if (path !== "user" || !user) return { status: 401, body: { msg: "Not signed in" } };
    if (request.method === "PUT" && body.password) user.password = hash(String(body.password));
    return { status: 200, body: publicUser(user) };
  }

  private session(user: User) {
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const payload = {
      sub: user.id,
      email: user.email,
      role: "authenticated",
      aud: "authenticated",
      exp: expiresAt,
      session_id: randomUUID(),
    };
    const unsigned = `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url(payload)}`;
    const refreshToken = randomBytes(12).toString("hex");
    this.refreshTokens.set(refreshToken, user.email);
    return {
      access_token: `${unsigned}.${sign(unsigned)}`,
      token_type: "bearer",
      expires_in: 3600,
      expires_at: expiresAt,
      refresh_token: refreshToken,
      user: publicUser(user),
    };
  }

  private userOf(request: IncomingMessage): User | undefined {
    const token = request.headers.authorization?.replace(/^Bearer /, "") ?? "";
    const [header, payload, signature] = token.split(".");
    if (!payload || sign(`${header}.${payload}`) !== signature) return undefined;
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as { email: string };
    return this.users.get(claims.email);
  }

  // Data ------------------------------------------------------------------------

  private async rest(
    request: IncomingMessage,
    url: URL,
    path: string[],
    body: Record<string, unknown>,
  ): Promise<Answer> {
    const user = this.userOf(request)?.id ?? null;
    try {
      return await this.database.as(user, (caller) =>
        path[0] === "rpc"
          ? this.callFunction(caller, path[1], body)
          : this.changeTable(caller, request.method ?? "", path[0], url.searchParams, body),
      );
    } catch (error) {
      const { code, message } = error as { code?: string; message: string };
      const status = code === "42501" ? (user ? 403 : 401) : code === "23505" ? 409 : 400;
      return { status, body: { code, message, details: null, hint: null } };
    }
  }

  private async callFunction(caller: Caller, name: string, body: object): Promise<Answer> {
    const known = await caller.query<{ names: string[] | null; types: string[]; returns: string }>(
      `select proargnames as names, prorettype::regtype::text as returns,
         array(select format_type(t, null) from unnest(proargtypes) t) as types
       from pg_proc where pronamespace = 'public'::regnamespace and proname = $1`,
      [name],
    );
    const found = known.rows[0];
    if (!found) return { status: 404, body: { code: "PGRST202", message: `No function ${name}` } };
    const given = Object.keys(body);
    const list = given.map((key) => `"${key}" => a."${key}"`).join(", ");
    const types = given.map((key) => `"${key}" ${found.types[found.names?.indexOf(key) ?? -1]}`);
    const from = given.length > 0 ? `from json_to_record($1) as a (${types.join(", ")})` : "";
    const { rows } = await caller.query<{ value: unknown }>(
      `select public."${name}"(${list}) as value ${from}`,
      given.length > 0 ? [JSON.stringify(body)] : [],
    );
    return found.returns === "void" ? { status: 204 } : { status: 200, body: rows[0].value };
  }

  private async changeTable(
    caller: Caller,
    method: string,
    table: string,
    filters: URLSearchParams,
    body: Record<string, unknown>,
  ): Promise<Answer> {
    if (!["user_settings", "categories"].includes(table)) return { status: 404 };
    const columns = Object.keys(body)
      .map((key) => `"${key.replaceAll('"', "")}"`)
      .join(", ");
    const values = [...filters].filter(([, value]) => value.startsWith("eq."));
    const where = values.map(
      ([key], index) => `"${key.replaceAll('"', "")}"::text = $${index + 2}`,
    );
    const row = `(select ${columns} from json_populate_record(null::public.${table}, $1))`;
    const wanted = values.map(([, value]) => value.slice(3));

    if (method === "POST") {
      await caller.query(`insert into public.${table} (${columns}) ${row}`, [JSON.stringify(body)]);
      return { status: 201 };
    }
    if (method === "PATCH") {
      await caller.query(
        `update public.${table} set (${columns}) = ${row} where ${where.join(" and ")}`,
        [JSON.stringify(body), ...wanted],
      );
      return { status: 204 };
    }
    if (method === "DELETE") {
      await caller.query(
        `delete from public.${table} where $1::text is null and ${where.join(" and ")}`,
        [null, ...wanted],
      );
      return { status: 204 };
    }
    return { status: 405 };
  }
}

function publicUser(user: User) {
  return {
    id: user.id,
    aud: "authenticated",
    role: "authenticated",
    email: user.email,
    user_metadata: user.metadata,
    app_metadata: { provider: "email" },
    created_at: new Date(0).toISOString(),
  };
}
