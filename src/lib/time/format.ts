import { weekdayOf, type Day, type Weekday } from "./days";
import { minutesOfDay } from "./zone";

const pad = (value: number) => String(value).padStart(2, "0");

/** 12258 becomes "03:24:18". Hours simply go on after 99. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${pad(Math.floor(whole / 3600))}:${pad(Math.floor(whole / 60) % 60)}:${pad(whole % 60)}`;
}

/** What is left of a block as "17:26", or "+02:10" when it is over since then. */
export function formatCountdown(left: number): string {
  return `${left < 0 ? "+" : ""}${formatClock(Math.abs(left)).replace(/^00:/, "")}`;
}

/** 12258 becomes "3h 24m". Times below one minute are shown in seconds. */
export function formatDuration(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  if (whole === 0) return "0m";
  if (whole < 60) return `${whole}s`;
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  if (hours === 0) return `${minutes}m`;
  const text = hours.toLocaleString("en-US");
  return minutes === 0 ? `${text}h` : `${text}h ${minutes}m`;
}

/**
 * What is still missing to a goal, rounded up. With both numbers rounded down, three
 * hours and "1h 29m left" would not add up to a goal of four and a half.
 */
export function formatLeft(seconds: number): string {
  return formatDuration(Math.ceil(seconds / 60) * 60);
}

/** "1 session", "2 sessions", or "1,204 sessions". */
export function countOf(amount: number, thing: string): string {
  return `${amount.toLocaleString("en-US")} ${thing}${amount === 1 ? "" : "s"}`;
}

/** The same duration in words, for screen readers. */
export function spokenDuration(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const units: [number, string][] = [
    [Math.floor(whole / 3600), "hour"],
    [Math.floor(whole / 60) % 60, "minute"],
  ];
  if (whole < 60) units.push([whole, "second"]);
  const text = units
    .filter(([amount]) => amount > 0)
    .map(([amount, unit]) => `${amount} ${unit}${amount === 1 ? "" : "s"}`)
    .join(" ");
  return text || "no time";
}

/** Minutes since midnight as "08:30". */
export function formatMinutes(minutes: number): string {
  return `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
}

/** An instant as a clock time in the given zone, for example "08:30". */
export function formatTime(instant: number, timeZone: string): string {
  return formatMinutes(minutesOfDay(instant, timeZone));
}

/**
 * Reads a clock time the way people type it: "8", "830", "8:30", "8.30", "0830",
 * or "8:30 pm". Gives the minutes since midnight, or null when it is not a time.
 */
export function parseTime(text: string): number | null {
  const match = /^\s*(\d{1,2})(?:\s*[:.h]?\s*(\d{2}))?\s*(am|pm)?\s*$/i.exec(text);
  if (!match) return null;
  const minutes = Number(match[2] ?? 0);
  let hours = Number(match[1]);
  const half = match[3]?.toLowerCase();
  if (half) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (half === "pm" ? 12 : 0);
  }
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function weekdayName(weekday: Weekday, style: "long" | "short" = "long"): string {
  return style === "long" ? WEEKDAYS[weekday] : WEEKDAYS[weekday].slice(0, 3);
}

export type DayStyle = "short" | "long" | "date" | "dayMonth" | "month" | "monthYear";

/**
 * Writes a day. The names are our own because browsers do not agree on them:
 * one says "Sat, 26 Dec" and the next one "Sat 26 Dec".
 */
export function formatDay(day: Day, style: DayStyle = "short"): string {
  const weekday = weekdayOf(day);
  const [year, month, date] = day.split("-").map(Number);
  const name = MONTHS[month - 1];
  switch (style) {
    case "short":
      return `${weekdayName(weekday, "short")}, ${date} ${name.slice(0, 3)}`;
    case "long":
      return `${weekdayName(weekday)}, ${date} ${name}`;
    case "date":
      return `${date} ${name.slice(0, 3)} ${year}`;
    case "dayMonth":
      return `${date} ${name.slice(0, 3)}`;
    case "month":
      return name.slice(0, 3);
    case "monthYear":
      return `${name} ${year}`;
  }
}

/** "Nov", or "Nov ’25" when there is more than one November to choose from. */
export function formatMonth(day: Day, severalYears: boolean): string {
  const name = formatDay(day, "month");
  return severalYears ? `${name} ’${day.slice(2, 4)}` : name;
}

/** A day of this year with its weekday, and a day of any other year with that year. */
export function formatPastDay(day: Day, today: Day): string {
  return formatDay(day, day.slice(0, 4) === today.slice(0, 4) ? "short" : "date");
}

/** 0.2331 becomes "+23%". */
export function formatChange(change: number): string {
  const percent = Math.round(change * 100);
  return `${percent > 0 ? "+" : percent < 0 ? "−" : ""}${Math.abs(percent).toLocaleString("en-US")}%`;
}
