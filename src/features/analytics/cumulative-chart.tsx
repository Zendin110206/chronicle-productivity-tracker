"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { timeTicks } from "@/lib/stats/axis";
import type { DayTotal } from "@/lib/stats/ledger";
import { daysBetween, eachDay, type Day } from "@/lib/time/days";
import { formatDay, formatDuration, formatMonth } from "@/lib/time/format";
import { axisLabel } from "./time-bars";

type Point = { day: Day; total: number };

const TICK = { fill: "var(--faint)", fontSize: 12.5 };

type Props = { totals: Map<Day, DayTotal>; from: Day; to: Day; title: string };

/** All hours on top of each other since the first day. It only ever goes up. */
export function CumulativeChart({ totals, from, to, title }: Props) {
  const points: Point[] = [];
  let total = 0;
  for (const day of eachDay(from, to)) {
    total += totals.get(day)?.seconds ?? 0;
    points.push({ day, total });
  }
  const ticks = timeTicks(total);
  const byMonth = daysBetween(from, to) > 75;
  const severalYears = from.slice(0, 4) !== to.slice(0, 4);
  const labels = byMonth
    ? points.map((point) => point.day).filter((day) => day.endsWith("-01"))
    : undefined;

  return (
    <div role="img" aria-label={title}>
      <ResponsiveContainer width="100%" height={250}>
        <AreaChart data={points} margin={{ top: 10, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis
            dataKey="day"
            ticks={labels}
            tick={TICK}
            tickLine={false}
            tickMargin={8}
            axisLine={{ stroke: "var(--line-strong)" }}
            interval="equidistantPreserveStart"
            minTickGap={24}
            tickFormatter={(day: Day) =>
              byMonth ? formatMonth(day, severalYears) : formatDay(day, "dayMonth")
            }
          />
          <YAxis
            width={52}
            ticks={ticks}
            domain={[0, ticks.at(-1) ?? 0]}
            tick={TICK}
            tickFormatter={axisLabel}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ stroke: "var(--soft)", strokeWidth: 1 }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const point = active ? (payload?.[0]?.payload as Point | undefined) : undefined;
              return point ? (
                <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-pop">
                  <p className="text-base font-semibold">{formatDuration(point.total)}</p>
                  <p className="text-soft">by {formatDay(point.day, "date")}</p>
                </div>
              ) : null;
            }}
          />
          <Area
            type="linear"
            dataKey="total"
            stroke="var(--level-3)"
            strokeWidth={2}
            strokeLinejoin="round"
            fill="var(--level-3)"
            fillOpacity={0.11}
            isAnimationActive={false}
            activeDot={{ r: 4.5, fill: "var(--level-3)", stroke: "var(--page)", strokeWidth: 2 }}
          />
          {points.length > 1 && (
            <ReferenceDot
              x={to}
              y={total}
              r={4.5}
              fill="var(--level-3)"
              stroke="var(--page)"
              strokeWidth={2}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
