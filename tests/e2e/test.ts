import {
  test as base,
  expect,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { createAccount, type TestAccount } from "./backend";

type Fixtures = {
  account: TestAccount;
  /** A page that is signed in with a fresh account. */
  app: Page;
};

/** Opens a new browser, like a second device, that is signed in already. */
export async function openDevice(
  browser: Browser,
  account: TestAccount,
  options: Parameters<Browser["newContext"]>[0] = {},
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext(options);
  await signInQuietly(context, account);
  const page = await context.newPage();
  return { context, page };
}

async function signInQuietly(context: BrowserContext, account: TestAccount): Promise<void> {
  await context.addInitScript((session) => {
    // Only on the first visit, or it would undo a sign-out.
    if (window.localStorage.getItem("test:ready")) return;
    window.localStorage.setItem("test:ready", "1");
    window.localStorage.setItem("chronicle:auth", session);
  }, account.authSession);
}

export const test = base.extend<Fixtures>({
  account: async ({}, provide) => {
    await provide(await createAccount());
  },
  app: async ({ page, context, account }, provide) => {
    await signInQuietly(context, account);
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    await provide(page);
    expect(problems, "errors in the browser").toEqual([]);
  },
});

export { expect };

export const timer = (page: Page) => page.getByRole("region", { name: "Timer" });
export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Waits until everything has reached the database. */
export const expectSaved = (page: Page) =>
  expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

/** From now on, the pages also open without a connection. */
export const serviceWorkerReady = (page: Page) =>
  page.waitForFunction(() => navigator.serviceWorker.controller !== null);

/** Chooses an option of one of our selects. */
export async function choose(page: Page, label: string, option: string): Promise<void> {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

/** What a clock in Jakarta showed some minutes ago, for example "08:30". */
export const clockAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toLocaleTimeString("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Moves the start of the running session into the past, as if somebody had started earlier. */
export async function startedAgo(page: Page, minutes: number): Promise<void> {
  await button(page, "More").click();
  await page.getByRole("menuitem", { name: "Change start time" }).click();
  await page.getByLabel("Start", { exact: true }).fill(clockAgo(minutes));
  await button(page, "Change start time").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
