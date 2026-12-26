import { readFile } from "node:fs/promises";
import { addSessions, createAccount } from "./backend";
import { button, choose, expect, expectSaved, openDevice, test, timer } from "./test";

test("categories can be made, renamed, moved, and archived", async ({ app }) => {
  await app.goto("/settings");
  await button(app, "New category").click();
  await app.getByLabel("Name", { exact: true }).fill("japanese language");
  await button(app, "Add category").click();
  await expect(app.getByRole("alert")).toHaveText("There is already a category with this name.");
  await app.getByLabel("Name", { exact: true }).fill("Piano");
  await app.getByRole("radio", { name: "pink" }).check({ force: true });
  await button(app, "Add category").click();

  await button(app, "Actions for Piano").click();
  await app.getByRole("menuitem", { name: "Move up" }).click();
  const names = app.locator("#categories li").filter({ hasText: /Piano|Personal/ });
  await expect(names).toHaveText([/^Piano/, /^Personal Learning/]);

  await app.getByRole("button", { name: /^Piano/ }).click();
  await app.getByLabel("Name", { exact: true }).fill("Guitar");
  await button(app, "Save").click();
  await button(app, "Actions for Guitar").click();
  await app.getByRole("menuitem", { name: "Archive" }).click();
  await expect(button(app, "Bring back")).toBeVisible();

  await expectSaved(app);
  await app.reload();
  await expect(app.locator("#categories li").filter({ hasText: "Guitar" })).toContainText(
    "Bring back",
  );
  await app.goto("/");
  await app.getByRole("combobox", { name: "Category", exact: true }).click();
  await expect(app.getByRole("option", { name: "Personal Learning" })).toBeVisible();
  await expect(app.getByRole("option", { name: "Guitar" })).toHaveCount(0);
});

test("goals, limits, and the theme stay after a reload", async ({ app, account }) => {
  await addSessions(account, [{ entry_date: "2026-12-20", fixed_seconds: 5400 }]);
  await app.goto("/settings");
  await app.getByRole("switch", { name: "Daily goal" }).click();
  await app.getByLabel("Hours").fill("5");
  await app.getByLabel("Minutes").fill("30");
  await app.getByRole("heading", { name: "Settings" }).click();
  await choose(app, "Green from", "45m");
  await choose(app, "Strong green from", "1h 30m");
  await button(app, "Dark").click();
  await expectSaved(app);

  await app.goto("/");
  await expect(timer(app)).toContainText("5h 30m left to your goal of 5h 30m");
  await expect(app.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(app.locator('[data-day="2026-12-20"]')).toHaveAttribute("data-level", "3");
});

test("a backup moves everything to another account", async ({ app, account, browser }) => {
  await addSessions(account, [
    { started_at: "2026-12-20T01:00:00Z", ended_at: "2026-12-20T03:00:00Z", note: "助詞の「に」" },
    { entry_date: "2026-12-21", fixed_seconds: 1800, note: "=1+1" },
  ]);
  await app.goto("/settings");
  await expect(app.getByText("You have never made one.")).toBeVisible();
  const [backup] = await Promise.all([
    app.waitForEvent("download"),
    button(app, "Download backup").click(),
  ]);
  await expect(app.getByText("The last one is from today.")).toBeVisible();

  const [csv] = await Promise.all([
    app.waitForEvent("download"),
    button(app, "Download CSV").click(),
  ]);
  const text = await readFile(await csv.path(), "utf8");
  expect(text.split("\r\n").slice(1, 3)).toEqual([
    "2026-12-20,08:00,2026-12-20,10:00,No category,02:00:00,2.00,00:00:00,Tracked,助詞の「に」",
    "2026-12-21,,,,No category,00:30:00,0.50,,Manual,'=1+1",
  ]);

  const other = await openDevice(browser, await createAccount("Other"));
  await other.page.goto("/settings");
  const restore = async () => {
    await other.page.getByLabel("Backup file").setInputFiles(await backup.path());
    const dialog = other.page.getByRole("dialog", { name: "Restore this backup?" });
    await expect(dialog).toContainText("2h 30m");
    await dialog.getByRole("button", { name: "Restore", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  };
  await restore();
  await expect(other.page.getByText("2 sessions restored")).toBeVisible();
  await restore();
  await expect(other.page.getByText("0 sessions restored")).toBeVisible();
  await other.page.goto("/history");
  await expect(other.page.getByText("助詞の「に」")).toBeVisible();
  await expectSaved(other.page);
  await other.context.close();
});

test("refuses a file that is not a backup", async ({ app }) => {
  await app.goto("/settings");
  await app.getByLabel("Backup file").setInputFiles({
    name: "photo.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"hello": "world"}'),
  });
  await expect(app.getByText("This file does not come from Chronicle.").first()).toBeVisible();
});
