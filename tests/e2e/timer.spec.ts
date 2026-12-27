import { randomUUID } from "node:crypto";
import { addSessions, callFunction } from "./backend";
import {
  button,
  choose,
  clockAgo,
  expect,
  expectSaved,
  openDevice,
  startedAgo,
  test,
  timer,
} from "./test";

test("counts work, and leaves the break out", async ({ app }) => {
  await app.goto("/");
  await choose(app, "Category", "Japanese Language");
  await app.getByLabel("Note").fill("助詞の「に」");
  await button(app, "Start").click();
  await expect(timer(app)).toContainText("Running since");
  await startedAgo(app, 90);
  await expect(app.getByRole("timer")).toHaveAccessibleName(/1 hour (29|30) minutes/);

  await button(app, "Pause").click();
  await expect(timer(app)).toContainText("On a break for");
  const frozen = await app.getByRole("timer").textContent();
  await app.waitForTimeout(2100);
  expect(await app.getByRole("timer").textContent()).toBe(frozen);

  await button(app, "Resume").click();
  await button(app, "Finish").click();
  const row = app.getByRole("listitem").filter({ hasText: "Japanese Language" });
  await expect(row).toContainText("助詞の「に」");
  await expect(row).toContainText(/1h (29|30)m/);
  await expectSaved(app);
});

test("goes on after a reload and after the browser was closed", async ({
  app,
  account,
  browser,
}) => {
  await app.goto("/");
  await button(app, "Start").click();
  await startedAgo(app, 45);
  await expectSaved(app);
  await app.reload();
  await expect(app.getByRole("timer")).toHaveAccessibleName(/4[4-7] minutes/);

  const later = await openDevice(browser, account);
  await later.page.goto("/");
  await expect(later.page.getByRole("timer")).toHaveAccessibleName(/4[4-7] minutes/);
  await later.context.close();
});

test("never makes two sessions out of two presses", async ({ app, account, browser }) => {
  const second = await openDevice(browser, account);
  await Promise.all([app.goto("/"), second.page.goto("/")]);
  await Promise.all([button(app, "Start").click(), button(second.page, "Start").click()]);
  await expectSaved(app);
  await expectSaved(second.page);
  await expect(button(app, "Pause")).toBeVisible();
  await expect(button(second.page, "Pause")).toBeVisible();

  const { running } = await callFunction<{ running: object | null }>(account, "get_overview");
  expect(running).not.toBeNull();
  await button(app, "Finish").click();
  await expectSaved(app);
  const history = await callFunction<{ days: { entries: object[] }[] }>(account, "get_history");
  expect(history.days.flatMap((day) => day.entries)).toHaveLength(1);
  await second.context.close();
});

test("keeps a note that is still being typed", async ({ app }) => {
  await app.goto("/");
  await button(app, "Start").click();
  await app.getByLabel("Note").pressSequentially("Kanji");
  // Nobody leaves the box, and the browser is closed a moment later.
  await app.waitForTimeout(1300);
  await expectSaved(app);
  await app.reload();
  await expect(app.getByLabel("Note")).toHaveValue("Kanji");
  // A tap that does not take the focus out of the box, like on an iPhone.
  await app.getByLabel("Note").press("End");
  await app.getByLabel("Note").pressSequentially(" review");
  await button(app, "Finish").evaluate((element) => (element as HTMLElement).click());
  await expect(app.getByRole("listitem").filter({ hasText: "Kanji review" })).toBeVisible();
});

test("two quick taps on Start leave one timer running", async ({ app }) => {
  await app.goto("/");
  await button(app, "Start").dblclick();
  await expect(timer(app)).toContainText("Running since");
  await app.waitForTimeout(700);
  await expect(button(app, "Pause")).toBeVisible();
});

test("finish can be undone, and the time goes on as if nothing had happened", async ({ app }) => {
  await app.goto("/");
  await button(app, "Start").click();
  await startedAgo(app, 30);
  await button(app, "Finish").click();
  // The panel stays green for a moment, with the result where the stopwatch was.
  await expect(timer(app)).toContainText("Finished at");
  await expect(timer(app)).toHaveAttribute("data-field", "running");
  // Faster than this, the second press counts as half of a double tap.
  await app.waitForTimeout(600);
  await button(app, "Undo").click();
  await expect(button(app, "Pause")).toBeVisible();
  await expect(app.getByRole("timer")).toHaveAccessibleName(/(29|30) minutes/);
  await expect(app.getByText("The running session appears here")).toBeVisible();
});

test("the panel gets quiet again and shows how much it was today", async ({ app }) => {
  test.skip(clockAgo(0) < "01:36", "Until then, a part of the 95 minutes belongs to yesterday.");
  await app.goto("/");
  await button(app, "Start").click();
  await startedAgo(app, 95);
  await button(app, "Finish").click();
  await expect(button(app, "Undo")).toHaveCount(0, { timeout: 12_000 });
  await expect(timer(app)).toHaveAttribute("data-field", "idle");
  await expect(timer(app)).toContainText(/Productive time today: 1 hour 3[45] minutes/);
});

test("undo does not stop the next timer", async ({ app, account }) => {
  await app.goto("/history");
  await expect(app.getByRole("heading", { name: "History" })).toBeVisible();
  await app.getByRole("link", { name: "Today", exact: true }).click();
  await button(app, "Start").click();
  await startedAgo(app, 40);
  await app.getByRole("link", { name: "History", exact: true }).click();
  await expect(app.getByRole("heading", { name: "History" })).toBeVisible();
  await app.keyboard.press("f");
  await expect(app.getByText(/^Finished with (39|40)m$/)).toBeVisible();
  await app.getByRole("link", { name: "Today", exact: true }).click();
  await expect(button(app, "Start")).toBeVisible();
  await app.keyboard.press("Space");
  await expect(button(app, "Pause")).toBeVisible();
  await button(app, "Undo").click();
  await expect(app.getByText("Another timer is already running")).toBeVisible();
  await expectSaved(app);
  const { days } = await callFunction<{ days: { entries: object[] }[] }>(account, "get_history");
  expect(days.flatMap((day) => day.entries)).toHaveLength(1);
});

test("a break that is thrown away comes back as a break", async ({ app }) => {
  await app.goto("/");
  await button(app, "Start").click();
  await startedAgo(app, 30);
  await button(app, "Pause").click();
  await button(app, "More").click();
  await app.getByRole("menuitem", { name: "Delete session" }).click();
  await expect(button(app, "Start")).toBeVisible();
  await button(app, "Undo").click();
  await expectSaved(app);
  await expect(button(app, "Resume")).toBeVisible();
});

test("a new start warns about time that is counted already", async ({ app, account }) => {
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  await addSessions(account, [{ started_at: ago(120), ended_at: ago(60) }]);
  await app.goto("/");
  await button(app, "Start").click();
  await button(app, "More").click();
  await app.getByRole("menuitem", { name: "Change start time" }).click();
  await app.getByLabel("Start", { exact: true }).fill(clockAgo(90));
  await expect(app.getByText("This overlaps with a session without a category")).toBeVisible();
});

test("the clock of the laptop may be wrong", async ({ browser, account }) => {
  const { context, page } = await openDevice(browser, account);
  // This laptop is three hours ahead.
  await page.clock.install({ time: Date.now() + 3 * 3_600_000 });
  await page.goto("/");
  await button(page, "Start").click();
  await expectSaved(page);
  const { running } = await callFunction<{ running: { started_at: string } }>(
    account,
    "get_overview",
  );
  expect(Math.abs(Date.parse(running.started_at) - Date.now())).toBeLessThan(20_000);
  await context.close();
});

test("asks about a timer that was forgotten", async ({ app, account }) => {
  // It was started eleven hours ago, and Chronicle was used for the last time after two.
  const started = Date.now() - 11 * 3_600_000;
  const lastSeen = started + 2 * 3_600_000;
  await callFunction(account, "save_session", {
    p_session: {
      id: randomUUID(),
      source: "timer",
      started_at: new Date(started).toISOString(),
      version: 0,
      pauses: [],
    },
  });
  await app.addInitScript(
    (seen) => window.localStorage.setItem("chronicle:last-active", String(seen)),
    lastSeen,
  );

  await app.goto("/history");
  await expect(app.getByRole("link", { name: /Still going\?/ })).toBeVisible();
  await app.goto("/");
  await expect(app.getByText("Is this still going?")).toBeVisible();
  await button(app, "I stopped earlier").click();
  await expect(app.getByText("You last used Chronicle on")).toBeVisible();
  await expect(app.getByLabel("Time", { exact: true })).toHaveValue(clockAgo(9 * 60));
  await app.getByRole("button", { name: /^Finish with (1h 59m|2h)$/ }).click();
  await expect(button(app, "Start")).toBeVisible();
  await expect(app.getByRole("dialog")).toHaveCount(0);
});

test("a timer that was forgotten for weeks can be ended", async ({ app, account }) => {
  await callFunction(account, "save_session", {
    p_session: {
      id: randomUUID(),
      source: "timer",
      started_at: new Date(Date.now() - 35 * 86_400_000).toISOString(),
      version: 0,
      pauses: [],
    },
  });
  await app.goto("/");
  await button(app, "Finish").click();
  await expect(app.getByRole("dialog", { name: "When did you stop?" })).toBeVisible();
  await app.keyboard.press("Escape");
  await expect(app.getByRole("dialog")).toHaveCount(0);
  await button(app, "More").click();
  await app.getByRole("menuitem", { name: "Delete session" }).click();
  await expectSaved(app);
  await button(app, "Start").click();
  await expectSaved(app);
  await expect(button(app, "Pause")).toBeVisible();
});

test("listens to the keyboard, and shows the time in the title", async ({ app }) => {
  await app.goto("/");
  await expect(timer(app)).toBeVisible();
  await app.keyboard.press("Space");
  await expect(button(app, "Pause")).toBeVisible();
  await expect(app).toHaveTitle(/^00:00:\d\d General Productivity$/);

  // While somebody types, the keys are only letters.
  await app.getByLabel("Note").click();
  await app.keyboard.type("fun for n");
  await app.keyboard.press("Enter");
  await expect(button(app, "Pause")).toBeVisible();

  await app.keyboard.press("Space");
  await expect(button(app, "Resume")).toBeVisible();
  await expect(app).toHaveTitle(/^Break, /);
  await app.keyboard.press("f");
  await expect(button(app, "Start")).toBeVisible();
  await expect(app.getByRole("listitem").filter({ hasText: "fun for n" })).toBeVisible();

  // The next session starts at once, whatever message is on the screen.
  await app.keyboard.press("Space");
  await expect(button(app, "Pause")).toBeVisible();
  await app.keyboard.press("n");
  await expect(app.getByRole("dialog", { name: "Add time" })).toBeVisible();
});

test("the space bar starts what is on the screen, and only there", async ({ app }) => {
  await app.goto("/");
  await app.getByLabel("Note").fill("chapter 7");
  await app.getByLabel("Note").press("Enter");
  await app.keyboard.press("Space");
  await expect(button(app, "Pause")).toBeVisible();
  const category = app.getByRole("combobox", { name: "Category", exact: true });
  await expect(category).toHaveText("General Productivity");
  await expect(app.getByLabel("Note")).toHaveValue("chapter 7");

  // A letter on a closed list is a shortcut, and not a silent change.
  await choose(app, "Category", "Japanese Language");
  await app.keyboard.press("p");
  await expect(category).toHaveText("Japanese Language");

  await app.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(app.getByRole("heading", { name: "Settings" })).toBeVisible();
  await app.keyboard.press("Space");
  await expect.poll(() => app.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(button(app, "Pause")).toBeVisible();
});

test("works in blocks, and starts the breaks by itself", async ({ app }) => {
  await app.goto("/");
  await button(app, "No breaks").click();
  const dialog = app.getByRole("dialog", { name: "How do you want to work?" });
  await dialog.getByRole("button", { name: "With breaks" }).click();
  await dialog.getByRole("button", { name: "40 / 10" }).click();
  await dialog.getByLabel("Work", { exact: true }).fill("30");
  await dialog.getByRole("button", { name: "2h", exact: true }).click();
  await expect(dialog.getByText("4 blocks of work, 2h 30m with the breaks.")).toBeVisible();
  await dialog.getByRole("button", { name: "Use 30 / 10, 2h" }).click();

  await button(app, "Start").click();
  await expect(timer(app)).toContainText("Focus 1 of 4, break at");
  await expect(app.getByRole("timer")).toHaveAccessibleName(/^(29|30) minutes left$/);
  // The block is over at the moment when its half hour is full.
  await startedAgo(app, 30);
  await expect(timer(app)).toContainText("Break until");
  await expect(app.getByRole("timer")).toHaveAccessibleName(/^[89] minutes left$/);
  await button(app, "Resume").click();
  await expect(timer(app)).toContainText("Focus 2 of 4");
  await button(app, "Finish").click();
  await expect(app.getByRole("listitem").filter({ hasText: "General Productivity" })).toContainText(
    "30m",
  );
  await expectSaved(app);
});

test("asks what happened when the bell could not ring", async ({ app }) => {
  await app.addInitScript(() =>
    window.localStorage.setItem(
      "chronicle:rhythm",
      JSON.stringify({ rhythm: { focus: 25, rest: 5, total: null }, goesOn: false, sound: false }),
    ),
  );
  await app.goto("/");
  await button(app, "Start").click();
  await startedAgo(app, 40);
  await expect(app.getByText(/^It was time for a break at/)).toBeVisible();
  await app.getByRole("button", { name: /^Break since/ }).click();
  // That break is over by now as well, and only the first 25 minutes count.
  await expect(timer(app)).toContainText("The break is over");
  await button(app, "Finish").click();
  await expect(app.getByRole("listitem").filter({ hasText: "General Productivity" })).toContainText(
    "25m",
  );
});

test("changes the subject in the middle, and keeps the first part", async ({ app, account }) => {
  await app.goto("/");
  await choose(app, "Category", "Japanese Language");
  await button(app, "Start").click();
  await startedAgo(app, 40);
  await choose(app, "Category", "Career Development");
  await expect(app.getByText("Switch to Career Development?")).toBeVisible();
  await button(app, "From now on").click();

  const first = app.getByRole("listitem").filter({ hasText: "Japanese Language" });
  await expect(first).toContainText(/40m/);
  await expect(button(app, "Pause")).toBeVisible();
  await expect(app.getByRole("timer")).toHaveAccessibleName(/^(no time|\d+ seconds?)$/);
  await expect(app.getByRole("combobox", { name: "Category", exact: true })).toHaveText(
    "Career Development",
  );
  await expectSaved(app);
  const { running } = await callFunction<{ running: object | null }>(account, "get_overview");
  expect(running).not.toBeNull();

  await button(app, "Undo").click();
  await expect(first).toHaveCount(0);
  await expect(app.getByRole("timer")).toHaveAccessibleName(/^4[01] minutes$/);
});
