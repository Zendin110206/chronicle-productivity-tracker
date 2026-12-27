import { randomUUID } from "node:crypto";
import { addSessions, callFunction } from "./backend";
import { button, choose, expect, expectSaved, test, timer } from "./test";

const row = (page: import("@playwright/test").Page, text: string | RegExp) =>
  page.getByRole("listitem").filter({ hasText: text });

test("adds time that was forgotten, without making up a start", async ({ app }) => {
  await app.goto("/");
  await button(app, "Add time").click();
  const dialog = app.getByRole("dialog", { name: "Add time" });
  await dialog.getByRole("button", { name: "Add time", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Enter how long it was.");

  await dialog.getByLabel("Hours").fill("2");
  await dialog.getByLabel("Minutes").fill("30");
  await choose(app, "Category", "Capstone & Projects");
  await dialog.getByLabel("Note").fill("FTM");
  await dialog.getByRole("button", { name: "Add 2h 30m" }).click();

  await expect(row(app, "FTM")).toContainText("No clock time");
  await expect(row(app, "FTM")).toContainText("2h 30m");
  await expect(row(app, "FTM")).toContainText("Manual");
  await expect(timer(app)).toContainText("2h 30m");
  await expectSaved(app);
});

test("adds a session over midnight and shows it on both days", async ({ app }) => {
  await app.goto("/history");
  await button(app, "Add time").click();
  const dialog = app.getByRole("dialog", { name: "Add time" });
  await dialog.getByRole("button", { name: "Start and end" }).click();
  await dialog.getByRole("button", { name: /^Day/ }).click();
  // Any day that is long over will do. The calendar opens on this month.
  await app.getByRole("button", { name: /previous month/i }).click();
  await app.getByRole("button", { name: / 15th, / }).click();
  await dialog.getByLabel("Start").fill("2300");
  await dialog.getByLabel("End").fill("1.30");
  await expect(dialog.getByText(/^On \w{3}, 16 /)).toBeVisible();
  await dialog.getByRole("button", { name: "Add 2h 30m" }).click();
  await expect(app.getByText("23:00 – 24:00")).toBeVisible();
  await expect(app.getByText("00:00 – 01:30")).toBeVisible();
  await expectSaved(app);
});

test("says three hours when the clock only saw two", async ({ app, account }) => {
  await addSessions(account, [
    { started_at: "2026-12-20T01:00:00Z", ended_at: "2026-12-20T03:00:00Z", note: "Kanji" },
  ]);
  await app.goto("/history");
  await row(app, "Kanji").getByRole("button").click();
  await app.getByRole("menuitem", { name: "Edit" }).click();
  const dialog = app.getByRole("dialog", { name: "Edit session" });
  await dialog.getByRole("button", { name: "Duration", exact: true }).click();
  await expect(dialog.getByText("It ran from 08:00 to 10:00.")).toBeVisible();
  await dialog.getByLabel("Hours").fill("3");
  await dialog.getByLabel("Minutes").fill("0");
  await dialog.getByRole("button", { name: "Save 3h" }).click();

  await expect(row(app, "Kanji")).toContainText("08:00 – 10:00");
  await expect(row(app, "Kanji")).toContainText("3h");
  await expect(row(app, "Kanji")).toContainText("Adjusted");
  await expectSaved(app);
});

test("warns when the same hour would count twice", async ({ app, account }) => {
  await addSessions(account, [
    { started_at: "2026-12-20T01:00:00Z", ended_at: "2026-12-20T03:00:00Z", note: "first" },
    { started_at: "2026-12-20T06:00:00Z", ended_at: "2026-12-20T07:00:00Z", note: "second" },
  ]);
  await app.goto("/history");
  await row(app, "second").getByRole("button").click();
  await app.getByRole("menuitem", { name: "Edit" }).click();
  await app.getByLabel("Start", { exact: true }).fill("0930");
  await app.getByLabel("End", { exact: true }).fill("1100");
  await expect(
    app.getByText("This overlaps with a session without a category, 08:00 to 10:00."),
  ).toBeVisible();
});

test("moves a session to another day together with its break", async ({ app, account }) => {
  await callFunction(account, "restore_backup", {
    p_categories: [],
    p_sessions: [
      {
        id: randomUUID(),
        source: "timer",
        note: "moved",
        started_at: "2026-12-20T03:00:00Z",
        ended_at: "2026-12-20T04:30:00Z",
        pauses: [{ started_at: "2026-12-20T03:20:00Z", ended_at: "2026-12-20T03:50:00Z" }],
      },
    ],
  });
  await app.goto("/history");
  await expect(row(app, "moved")).toContainText("1h");
  await row(app, "moved").getByRole("button").click();
  await app.getByRole("menuitem", { name: "Edit" }).click();
  const dialog = app.getByRole("dialog", { name: "Edit session" });
  await dialog.getByRole("button", { name: /^Day/ }).click();
  await app.getByRole("button", { name: /December 17th, 2026/ }).click();
  await dialog.getByRole("button", { name: "Save 1h", exact: true }).click();
  await expect(app.getByRole("region", { name: "Thursday, 17 December" })).toContainText("moved");
  await expect(row(app, "moved")).toContainText("30m break");
  await expectSaved(app);
});

test("knows what one and a half hours are, also with a comma", async ({ app }) => {
  await app.goto("/");
  await expect(timer(app)).toBeVisible();
  await app.keyboard.press("n");
  const dialog = app.getByRole("dialog", { name: "Add time" });
  // The first box has the focus already, and Enter is enough to add the time.
  await expect(dialog.getByLabel("Hours")).toBeFocused();
  await app.keyboard.type("1,5");
  await expect(dialog.getByRole("button", { name: "Add 1h 30m" })).toBeVisible();
  await app.keyboard.press("Enter");
  await expect(app.getByRole("dialog")).toHaveCount(0);
  await expect(app.getByRole("listitem").filter({ hasText: "No clock time" })).toContainText(
    "1h 30m",
  );
});

test("deletes a session and brings it back, at once or later", async ({ app, account }) => {
  await addSessions(account, [{ entry_date: "2026-12-20", fixed_seconds: 3600, note: "precious" }]);
  await app.goto("/history");
  const remove = async () => {
    await row(app, "precious").getByRole("button").click();
    await app.getByRole("menuitem", { name: "Delete" }).click();
    await expect(row(app, "precious")).toHaveCount(0);
  };
  await remove();
  await button(app, "Undo").click();
  await expect(row(app, "precious")).toBeVisible();

  await remove();
  await expectSaved(app);
  await app.goto("/settings");
  await button(app, "Show 1").click();
  await button(app, "Bring back").click();
  await expectSaved(app);
  await app.goto("/history");
  await expect(row(app, "precious")).toBeVisible();
});

test("finds sessions by word, category, and day", async ({ app, account }) => {
  await addSessions(account, [
    { entry_date: "2026-12-20", fixed_seconds: 3600, note: "Irodori に" },
    { entry_date: "2026-12-21", fixed_seconds: 1800, note: "Signals" },
  ]);
  await app.goto("/history");
  await app.getByRole("searchbox").fill("に");
  await expect(row(app, "Signals")).toHaveCount(0);
  await expect(row(app, "Irodori")).toBeVisible();
  await app.getByRole("searchbox").fill("nothing like this");
  await expect(app.getByText("No sessions match these filters")).toBeVisible();
  await button(app, "Clear filters").first().click();
  await expect(row(app, "Signals")).toBeVisible();

  await app.goto("/history?day=2026-12-20");
  await expect(row(app, "Irodori")).toBeVisible();
  await expect(row(app, "Signals")).toHaveCount(0);
  await app.goto("/history?day=2026-12-15");
  await expect(app.getByText("Nothing on Tuesday, 15 December")).toBeVisible();
});

test("chooses a range of days from the first click", async ({ app, account }) => {
  await addSessions(account, [
    { entry_date: "2026-12-20", fixed_seconds: 3600, note: "inside" },
    { entry_date: "2026-12-10", fixed_seconds: 1800, note: "outside" },
  ]);
  await app.goto("/history");
  const choose = async (label: string, first: string, last: string) => {
    await app.getByRole("button", { name: label, exact: true }).click();
    const calendar = app.getByRole("dialog", { name: "Choose days" });
    for (const day of [first, last]) {
      await calendar.getByRole("button", { name: `December ${day}, 2026` }).click();
    }
    await calendar.getByRole("button", { name: "Show", exact: true }).click();
  };
  await choose("Any day", "8th", "22nd");
  await expect(row(app, "outside")).toBeVisible();
  // A new first day starts again, and does not stretch the old range.
  await choose("8 – 22 Dec 2026", "18th", "21st");
  await expect(app.getByRole("button", { name: "18 – 21 Dec 2026" })).toBeVisible();
  await expect(row(app, "outside")).toHaveCount(0);
  await expect(row(app, "inside")).toBeVisible();
});

test("splits an hour between two subjects", async ({ app, account }) => {
  await addSessions(account, [
    { started_at: "2026-12-20T01:00:00Z", ended_at: "2026-12-20T02:00:00Z", note: "both" },
  ]);
  await app.goto("/history");
  await row(app, "both").getByRole("button").click();
  await app.getByRole("menuitem", { name: "Split in two" }).click();
  const dialog = app.getByRole("dialog", { name: "Split this session" });
  await dialog.getByLabel("Minutes").fill("40");
  await dialog.getByRole("group", { name: "First" }).getByRole("combobox").click();
  await app.getByRole("option", { name: "Japanese Language" }).click();
  // The first list fades out for a moment.
  await expect(app.getByRole("listbox")).toHaveCount(0);
  await dialog.getByRole("group", { name: "Then" }).getByRole("combobox").click();
  await app.getByRole("option", { name: "Career Development" }).click();
  await dialog.getByRole("button", { name: "Split into 40m and 20m" }).click();

  await expect(row(app, "Japanese Language")).toContainText("08:00 – 08:40");
  await expect(row(app, "Career Development")).toContainText("08:40 – 09:00");
  await expect(app.getByRole("region", { name: "Sunday, 20 December" })).toContainText("1h");
  await expectSaved(app);
});
