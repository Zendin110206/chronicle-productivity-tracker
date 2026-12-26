import { randomUUID } from "node:crypto";
import { addDays, weekdayOf, type Day } from "../../src/lib/time/days.ts";
import { dayAt, instantOf } from "../../src/lib/time/zone.ts";
import type { DemoServer } from "./server.ts";

/** Only for the demo on your own computer. This account exists nowhere else. */
export const DEMO_ACCOUNT = { email: "demo@chronicle.test", password: "one-square-a-day" };

const MINUTE = 60_000;

/** The same "random" year on every start. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

const NOTES: Record<string, string[]> = {
  "Japanese Language": [
    "Irodori 5–6",
    "助詞の「に」がまだ難しい",
    "Kanji review",
    "Listening, episode 12",
    "",
  ],
  "University & Academic": ["Signals homework", "Reading for the antenna class", "Lab report", ""],
  "Capstone & Projects": ["Dashboard filters", "Fixed the sensor chart", "Wrote the test plan", ""],
  "Career Development": ["CV and cover letter", "SQL practice", ""],
  "Personal Learning": ["PyTorch, project 4", "Statistics, chapter 3", ""],
  "General Productivity": ["", "", "Inbox and planning"],
};

type Backup = {
  id: string;
  source: "timer" | "manual";
  category_id: string | null;
  note: string;
  started_at: string | null;
  ended_at: string | null;
  entry_date: Day | null;
  fixed_seconds: number | null;
  adjusted: boolean;
  pauses: { started_at: string; ended_at: string }[];
};

/** Fills an account with a year that looks like a real one: a slow start, holidays, and good weeks. */
export async function seedDemo(demo: DemoServer, options: { timeZone: string }): Promise<void> {
  const { id: user } = await demo.createUser(DEMO_ACCOUNT.email, DEMO_ACCOUNT.password, {
    display_name: "Zaenal",
    time_zone: options.timeZone,
  });
  const random = randomFrom(20_261_226);
  const pick = <Item>(items: Item[]) => items[Math.floor(random() * items.length)];
  const now = Date.now();
  const today = dayAt(now, options.timeZone);

  await demo.database.as(user, async ({ query, rpc }) => {
    const { rows: categories } = await query<{ id: string; name: string }>(
      "select id, name from categories order by position",
    );
    const byName = (name: string) => categories.find((category) => category.name === name)!.id;
    const names = [
      "Japanese Language",
      "Japanese Language",
      "Capstone & Projects",
      "Capstone & Projects",
      "University & Academic",
      "Personal Learning",
      "Career Development",
      "General Productivity",
    ];

    const sessions: Backup[] = [];
    const add = (day: Day, startMinute: number, minutes: number) => {
      const name = pick(names);
      const from = instantOf(day, startMinute, options.timeZone) + Math.floor(random() * 60) * 1000;
      const to = from + minutes * MINUTE + Math.floor(random() * 60) * 1000;
      if (to > now) return;
      const pauses: Backup["pauses"] = [];
      if (minutes > 70 && random() < 0.6) {
        const at = from + minutes * MINUTE * (0.35 + random() * 0.3);
        const length = (4 + random() * 14) * MINUTE;
        pauses.push({
          started_at: new Date(at).toISOString(),
          ended_at: new Date(at + length).toISOString(),
        });
      }
      const byHand = random() < 0.06;
      const corrected = !byHand && random() < 0.04;
      sessions.push({
        id: randomUUID(),
        source: byHand ? "manual" : "timer",
        category_id: random() < 0.04 ? null : byName(name),
        note: pick(NOTES[name]),
        started_at: byHand ? null : new Date(from).toISOString(),
        ended_at: byHand ? null : new Date(to).toISOString(),
        entry_date: byHand ? day : null,
        fixed_seconds: byHand || corrected ? minutes * 60 : null,
        adjusted: corrected,
        pauses: byHand ? [] : pauses,
      });
    };

    for (let back = 340; back >= 0; back -= 1) {
      const day = addDays(today, -back);
      const progress = 1 - back / 340;
      const holiday = back > 176 && back < 190;
      const weekend = [0, 6].includes(weekdayOf(day));
      const lately = back < 9;
      if (holiday || (!lately && random() > 0.34 + progress * 0.5 - (weekend ? 0.14 : 0))) continue;
      let minute = 7 * 60 + Math.floor(random() * 150);
      const count = 1 + Math.floor(random() * (1.2 + progress * 2.6));
      for (let index = 0; index < count && minute < 22 * 60; index += 1) {
        const length = 25 + Math.floor(random() * (50 + progress * 75));
        add(day, minute, length);
        minute += length + 35 + Math.floor(random() * 190);
      }
      if (random() < 0.05) add(day, 23 * 60, 95);
    }

    for (let from = 0; from < sessions.length; from += 200) {
      await rpc("restore_backup", {
        p_categories: "[]",
        p_sessions: JSON.stringify(sessions.slice(from, from + 200)),
      });
    }
    await query("update user_settings set daily_goal_minutes = 240");
  });
}
