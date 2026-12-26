import AxeBuilder from "@axe-core/playwright";
import { addSessions } from "./backend";
import { button, expect, test, timer } from "./test";

for (const theme of ["light", "dark"] as const) {
  test(`has no barriers that a machine can find, ${theme}`, async ({ app, account }) => {
    test.slow();
    await app.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await addSessions(account, [
      { entry_date: "2026-12-20", fixed_seconds: 9000, note: "a note" },
      { started_at: "2026-12-21T01:00:00Z", ended_at: "2026-12-21T03:00:00Z" },
    ]);
    const check = async (where: string) => {
      const { violations } = await new AxeBuilder({ page: app })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const found = violations.map(
        ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(" ")).slice(0, 3)}`,
      );
      expect(found, where).toEqual([]);
    };

    await app.goto("/");
    await expect(timer(app)).toBeVisible();
    await check("today, nothing running");
    await button(app, "Start").click();
    await app.waitForTimeout(600);
    await check("today, running");
    await button(app, "Pause").click();
    await app.waitForTimeout(600);
    await check("today, on a break");
    await button(app, "Add time").first().click();
    await expect(app.getByRole("dialog")).toBeVisible();
    await app.waitForTimeout(400);
    await check("dialog");
    for (const [path, heading] of [
      ["/history", "History"],
      ["/analytics", "Analytics"],
      ["/settings", "Settings"],
    ]) {
      await app.goto(path);
      await expect(app.getByRole("heading", { name: heading, exact: true })).toBeVisible();
      await app.waitForTimeout(500);
      await check(path);
    }
  });
}

test("the pages before signing in have no barriers either", async ({ page }) => {
  for (const path of ["/sign-in", "/sign-up", "/forgot-password"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(1800);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map(({ id }) => id),
      path,
    ).toEqual([]);
  }
});
