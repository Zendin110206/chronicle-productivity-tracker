import { addSessions, callFunction } from "./backend";
import { choose, expect, test } from "./test";

test("every period adds up", async ({ app, account }) => {
  const { categories } = await callFunction<{ categories: { id: string; name: string }[] }>(
    account,
    "get_overview",
  );
  const japanese = categories.find((category) => category.name === "Japanese Language")!.id;
  const day = (back: number) =>
    new Date(Date.now() - back * 86_400_000).toLocaleDateString("en-CA", {
      timeZone: "Asia/Jakarta",
    });
  await addSessions(account, [
    { entry_date: day(0), fixed_seconds: 3600, category_id: japanese },
    { entry_date: day(1), fixed_seconds: 7200 },
    { entry_date: day(6), fixed_seconds: 1800, category_id: japanese },
    { entry_date: day(7), fixed_seconds: 1800 },
    { entry_date: day(40), fixed_seconds: 5400, category_id: japanese },
  ]);

  await app.goto("/analytics");
  const total = app.getByRole("region", { name: "Total" });
  await choose(app, "Period", "Today");
  await expect(total).toContainText("1h");
  await choose(app, "Period", "Last 7 days");
  await expect(total).toContainText("3h 30m");
  // The seven days before only have the half hour of a week ago.
  await expect(total).toContainText("+600% compared with 30m");
  await choose(app, "Period", "All time");
  await expect(total).toContainText("5h 30m");
  await expect(app.getByText("40 of 41")).toHaveCount(0);
  await expect(app.getByText("5 of 41")).toBeVisible();

  await choose(app, "Filter by category", "Japanese Language");
  await expect(total).toContainText("3h");
  await expect(app.getByText("for Japanese Language, since")).toBeVisible();
});

test("a square of the year opens its day", async ({ app, account }) => {
  await addSessions(account, [{ entry_date: "2026-12-20", fixed_seconds: 9000, note: "that day" }]);
  await app.goto("/");
  const square = app.locator('[data-day="2026-12-20"]');
  await expect(square).toHaveAttribute("data-level", "3");
  await square.hover();
  await expect(app.getByRole("tooltip")).toHaveText("2h 30mSun, 20 Dec");
  await square.click();
  await expect(app).toHaveURL(/\/history\?day=2026-12-20$/);
  await expect(app.getByText("that day")).toBeVisible();
});
