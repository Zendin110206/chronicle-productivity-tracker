import { z } from "zod";

/** The preferences of an account, exactly as the database stores them. */
export const settingsSchema = z.object({
  display_name: z.string(),
  time_zone: z.string(),
  week_starts_on: z.union([
    z.literal(0),
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
  ]),
  theme: z.enum(["system", "light", "dark"]),
  daily_goal_minutes: z.number().int().nullable(),
  weekly_goal_minutes: z.number().int().nullable(),
  streak_enabled: z.boolean(),
  streak_minimum_minutes: z.number().int(),
  heatmap_thresholds: z.tuple([z.number().int(), z.number().int(), z.number().int()]),
  long_session_hours: z.number().int().nullable(),
  shortcuts_enabled: z.boolean(),
  last_backup_at: z.string().nullable(),
});

export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  display_name: "",
  time_zone: "Asia/Jakarta",
  week_starts_on: 1,
  theme: "system",
  daily_goal_minutes: null,
  weekly_goal_minutes: null,
  streak_enabled: true,
  streak_minimum_minutes: 15,
  heatmap_thresholds: [60, 120, 240],
  long_session_hours: 6,
  shortcuts_enabled: true,
  last_backup_at: null,
};
