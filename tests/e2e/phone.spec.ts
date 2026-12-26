import { addSessions } from "./backend";
import { button, expect, test, timer } from "./test";

test("everything fits on a phone and can be reached with a thumb", async ({ app, account }) => {
  await addSessions(account, [
    { entry_date: "2026-12-20", fixed_seconds: 9000, note: "x".repeat(200) },
  ]);
  for (const path of ["/", "/history", "/analytics", "/settings"]) {
    await app.goto(path);
    await expect(app.getByRole("navigation", { name: "Pages" })).toBeVisible();
    const overflow = await app.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("the running timer follows to the other pages", async ({ app }) => {
  await app.goto("/");
  await button(app, "Start").click();
  await expect(timer(app)).toContainText("Running since");
  await app.getByRole("link", { name: "History", exact: true }).click();
  await expect(app.getByRole("heading", { name: "History" })).toBeVisible();
  await button(app, "Pause").click();
  await app.getByRole("link", { name: /On a break/ }).click();
  await expect(button(app, "Resume")).toBeVisible();
});
