"use client";

import { ChevronRight } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { timeTicks } from "@/lib/stats/axis";
import { formatDuration } from "@/lib/time/format";

export type TimeBar = {
  key: string;
  /** Below the bar. */
  label: string;
  /** In the tooltip and in the table. */
  name: string;
  /** In seconds. Null for days that have not come yet. */
  value: number | null;
  /** The same part of the period before, when there is one to compare with. */
  previous?: { name: string; value: number };
  /** True while this part is still going on. */
  open?: boolean;
};

type Props = {
  bars: TimeBar[];
  /** What the chart shows, for screen readers. */
  title: string;
  /** What the two bars of each day stand for, when they are compared. */
  names?: { now: string; before: string };
  goalSeconds?: number | null;
  height?: number;
};

const TICK = { fill: "var(--faint)", fontSize: 12.5 };

export const axisLabel = (seconds: number) => (seconds === 0 ? "0" : formatDuration(seconds));

export function TimeBars({ bars, title, names, goalSeconds = null, height = 260 }: Props) {
  const compares = names !== undefined;
  const highest = Math.max(
    goalSeconds ?? 0,
    ...bars.map((bar) => Math.max(bar.value ?? 0, bar.previous?.value ?? 0)),
  );
  const ticks = timeTicks(highest);

  return (
    <figure className="m-0">
      {names && (
        <figcaption className="mb-3 flex gap-5 text-sm text-soft">
          <Key color="var(--level-3)">{names.now}</Key>
          <Key color="var(--fill-strong)" outline>
            {names.before}
          </Key>
        </figcaption>
      )}
      <div role="img" aria-label={title}>
        <ResponsiveContainer width="100%" height={height}>
          <BarChart
            data={bars}
            barGap={3}
            barCategoryGap={compares ? "24%" : "30%"}
            margin={{ top: 10, right: 2, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="label"
              tick={TICK}
              tickLine={false}
              tickMargin={8}
              axisLine={{ stroke: "var(--line-strong)" }}
              interval="equidistantPreserveStart"
              minTickGap={10}
            />
            <YAxis
              width={46}
              ticks={ticks}
              domain={[0, ticks.at(-1) ?? 0]}
              tick={TICK}
              tickFormatter={axisLabel}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              offset={22}
              cursor={{ fill: "var(--fill)", stroke: "none" }}
              isAnimationActive={false}
              content={({ active, payload }) =>
                active && payload?.[0] ? <BarTooltip bar={payload[0].payload as TimeBar} /> : null
              }
            />
            {compares && (
              <Bar
                dataKey="previous.value"
                maxBarSize={24}
                radius={[4, 4, 0, 0]}
                fill="var(--fill-strong)"
                stroke="var(--line-strong)"
                isAnimationActive={false}
              />
            )}
            <Bar
              dataKey="value"
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              fill="var(--level-3)"
              isAnimationActive={false}
            />
            {goalSeconds !== null && (
              <ReferenceLine
                y={goalSeconds}
                stroke="var(--soft)"
                strokeWidth={1.5}
                strokeDasharray="6 4"
                label={{
                  value: `Goal ${formatDuration(goalSeconds)}`,
                  position: "insideTopRight",
                  fill: "var(--soft)",
                  fontSize: 12.5,
                }}
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="group mt-2 text-sm">
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-md py-1 font-medium text-soft select-none hover:text-ink pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden
            className="size-4 optical transition-transform group-open:rotate-90"
          />
          Show the numbers
        </summary>
        <BarTable bars={bars} compares={compares} />
      </details>
    </figure>
  );
}

function Key({ color, outline, children }: { color: string; outline?: boolean; children: string }) {
  return (
    <span className="flex items-center gap-2">
      <span
        aria-hidden
        className="size-3 rounded-cell"
        style={{
          background: color,
          boxShadow: outline ? "inset 0 0 0 1px var(--line-strong)" : undefined,
        }}
      />
      {children}
    </span>
  );
}

function BarTooltip({ bar }: { bar: TimeBar }) {
  if (bar.value === null) return null;
  return (
    <div className="min-w-40 rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-pop">
      <p className="text-base font-semibold">{formatDuration(bar.value)}</p>
      <p className="text-soft">
        {bar.name}
        {bar.open && ", so far"}
      </p>
      {bar.previous && (
        <p className="mt-1.5 border-t border-line pt-1.5 text-soft">
          <span className="font-semibold text-ink">{formatDuration(bar.previous.value)}</span>{" "}
          {bar.previous.name}
        </p>
      )}
    </div>
  );
}

function BarTable({ bars, compares }: { bars: TimeBar[]; compares: boolean }) {
  const past = bars.filter((bar) => bar.value !== null);
  return (
    <table className="mt-2 w-full max-w-md">
      <thead className="text-start text-faint">
        <tr className="[&>th]:py-1.5 [&>th]:font-medium">
          <th className="text-start">When</th>
          <th className="text-end">Time</th>
          {compares && <th className="text-end">Before</th>}
        </tr>
      </thead>
      <tbody>
        {past.map((bar) => (
          <tr key={bar.key} className="border-t border-line [&>td]:py-1.5">
            <td>{bar.name}</td>
            <td className="text-end font-semibold">{formatDuration(bar.value ?? 0)}</td>
            {compares && (
              <td className="text-end text-soft">{formatDuration(bar.previous?.value ?? 0)}</td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
