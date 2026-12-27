import { randomUUID } from "node:crypto";
import { addSessions, createAccount, PASSWORD } from "./backend";
import { button, expect, openDevice, serviceWorkerReady, test, timer } from "./test";

test("somebody new creates an account, signs out, and comes back", async ({ page }) => {
  const email = `${randomUUID()}@chronicle.test`;
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
  await button(page, "I'm still normal").click();
  await expect(page.getByText("Let's go with that")).toBeVisible();
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByLabel("Your name").fill("Zaenal");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await button(page, "Create account").click();

  await expect(timer(page)).toBeVisible();
  await button(page, "Zaenal").click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await button(page, "Sign in").click();
  await expect(page.getByRole("alert").filter({ hasText: "wrong" })).toBeVisible();
  await expect(page.getByText("Good grief")).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await button(page, "Sign in").click();
  await expect(page.getByText("Welcome back")).toBeVisible();
  await expect(timer(page)).toBeVisible();
});

test("a page that needs an account asks for it, and opens afterwards", async ({
  page,
  account,
}) => {
  await page.goto("/history");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fhistory$/);
  await page.getByLabel("E-mail").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await button(page, "Sign in").click();
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
});

test("nobody sees the time of somebody else", async ({ browser, app, account }) => {
  await addSessions(account, [{ entry_date: "2026-12-20", fixed_seconds: 7200, note: "private" }]);
  await app.goto("/history");
  await expect(app.getByText("private")).toBeVisible();

  const stranger = await openDevice(browser, await createAccount("Stranger"));
  await stranger.page.goto("/history");
  await expect(
    stranger.page.getByText("Your history starts with your first session"),
  ).toBeVisible();
  await stranger.context.close();
});

test("signing out leaves nothing to read, except what was not sent yet", async ({
  app,
  account,
  context,
}) => {
  await addSessions(account, [{ entry_date: "2026-12-20", fixed_seconds: 7200 }]);
  await app.goto("/");
  await expect(timer(app)).toBeVisible();
  const stored = () =>
    app.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("chronicle:")));
  await expect.poll(stored).toContainEqual(expect.stringMatching(/:figures$/));
  await serviceWorkerReady(app);

  await context.setOffline(true);
  await button(app, "Start").click();
  await button(app, "Tester").click();
  await app.getByRole("menuitem", { name: "Sign out" }).click();
  await button(app, "Sign out anyway").click();
  await expect(app).toHaveURL(/\/sign-in$/);
  // The figures are normally written a second later.
  await app.waitForTimeout(1500);
  const left = await stored();
  expect(left.filter((key) => key.endsWith(":figures"))).toEqual([]);
  expect(left.filter((key) => key.includes(":session:"))).toHaveLength(1);
});
