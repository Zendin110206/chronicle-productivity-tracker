import { devices } from "@playwright/test";
import { callFunction } from "./backend";
import {
  button,
  expect,
  expectSaved,
  openDevice,
  serviceWorkerReady,
  startedAgo,
  test,
  timer,
} from "./test";

/** What happens when somebody looks at a screen again after a while. */
const lookAt = async (page: import("@playwright/test").Page) => {
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
    window.dispatchEvent(new Event("focus"));
  });
};

test("a session starts on the laptop and ends on the phone", async ({ app, account, browser }) => {
  await app.goto("/");
  await button(app, "Start").click();
  await startedAgo(app, 60);
  await expectSaved(app);

  const phone = await openDevice(browser, account, devices["Pixel 7"]);
  await phone.page.goto("/");
  await expect(phone.page.getByRole("timer")).toHaveAccessibleName(/(59 minutes|1 hour)/);
  await button(phone.page, "Finish").click();
  await expectSaved(phone.page);

  await lookAt(app);
  await expect(button(app, "Start")).toBeVisible();
  await expect(app.getByRole("list").getByText(/^(59m|1h)$/)).toBeVisible();
  await phone.context.close();
});

test("a change shows up on the other device by itself", async ({ app, account, browser }) => {
  test.skip(!process.env.E2E_SUPABASE_URL, "The stand-in for Supabase sends no messages.");
  const phone = await openDevice(browser, account, devices["Pixel 7"]);
  await Promise.all([app.goto("/"), phone.page.goto("/")]);
  await expect(button(phone.page, "Start")).toBeVisible();
  // Both of them have to be in the private channel first.
  await app.waitForTimeout(3000);
  await button(app, "Start").click();
  // Without the message, the phone would only ask again after a minute.
  await expect(button(phone.page, "Pause")).toBeVisible({ timeout: 15_000 });
  await phone.context.close();
});

test("nothing is lost without a connection", async ({ app, account, context }) => {
  await app.goto("/");
  await button(app, "Start").click();
  await startedAgo(app, 50);
  await expectSaved(app);

  await context.setOffline(true);
  await button(app, "Finish").click();
  const status = app.getByRole("status").filter({ hasText: "On this device" });
  await expect(status).toBeVisible();
  await expect(app.getByRole("list").getByText(/^(49m|50m)$/)).toBeVisible();

  // A second session, completely offline.
  await button(app, "Start").click();
  await startedAgo(app, 10);
  await button(app, "Finish").click();
  await expect(timer(app)).toContainText(/(59m|1h)/);

  await context.setOffline(false);
  await expectSaved(app);
  const { days } = await callFunction<{ days: { entries: object[] }[] }>(account, "get_history");
  expect(days.flatMap((day) => day.entries)).toHaveLength(2);
});

test("opens without a connection, with the figures of the last visit", async ({ app, context }) => {
  await app.goto("/");
  await button(app, "Start").click();
  await startedAgo(app, 25);
  await expectSaved(app);
  // One visit is enough, because the service worker stores everything right away.
  await serviceWorkerReady(app);
  // The figures are written to the device a moment after they arrive.
  await app.waitForTimeout(1500);

  await context.setOffline(true);
  await app.reload();
  await expect(app.getByRole("timer")).toHaveAccessibleName(/2[4-7] minutes/);
  await button(app, "Pause").click();
  await expect(app.getByRole("status").filter({ hasText: "On this device" })).toBeVisible();
  await context.setOffline(false);
  await expectSaved(app);
});
