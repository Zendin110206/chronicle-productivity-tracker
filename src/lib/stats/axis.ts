const STEPS_IN_HOURS = [
  0.25, 0.5, 1, 2, 3, 4, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000,
];

/** Round numbers for an axis in seconds: 0, 2h, 4h, and so on, with four steps at most. */
export function timeTicks(maximum: number): number[] {
  const hours = Math.max(maximum / 3600, 0.25);
  const step = STEPS_IN_HOURS.find((size) => hours / size <= 4) ?? Math.ceil(hours / 4);
  const count = Math.ceil(hours / step - 1e-9);
  return Array.from({ length: count + 1 }, (_, index) => index * step * 3600);
}
