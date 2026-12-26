/*
 * pnpm demo: Chronicle with a year of made-up data, on your own computer only.
 * The database lives in memory, and everything is gone after you stop it.
 */
import { spawn } from "node:child_process";
import { DEMO_ACCOUNT, seedDemo } from "./seed.ts";
import { DemoServer } from "./server.ts";

const databasePort = Number(process.env.DEMO_DATABASE_PORT ?? 54_390);
const appPort = Number(process.env.PORT ?? 3210);
const timeZone =
  process.env.DEMO_TIME_ZONE ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "Asia/Jakarta";

const demo = await DemoServer.start(databasePort);
await seedDemo(demo, { timeZone });
// For tests with more than one person.
if (process.env.DEMO_OPEN_SIGNUPS) await demo.database.openSignups();

console.log(`
  Open     http://localhost:${appPort}
  E-mail   ${DEMO_ACCOUNT.email}
  Password ${DEMO_ACCOUNT.password}
`);

const next = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", process.env.DEMO_MODE ?? "dev", "-p", String(appPort)],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${databasePort}`,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "demo",
    },
  },
);

const stop = () => next.kill();
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
next.on("exit", async (code) => {
  await demo.stop();
  process.exit(code ?? 0);
});
