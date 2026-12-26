import { expect, it } from "vitest";
import { timeTicks } from "./axis";

it("finds round steps that cover the highest value", () => {
  const hours = (maximum: number) => timeTicks(maximum * 3600).map((seconds) => seconds / 3600);
  expect(hours(0)).toEqual([0, 0.25]);
  expect(hours(0.8)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  expect(hours(3.4)).toEqual([0, 1, 2, 3, 4]);
  expect(hours(8)).toEqual([0, 2, 4, 6, 8]);
  expect(hours(76)).toEqual([0, 20, 40, 60, 80]);
  expect(hours(425)).toEqual([0, 200, 400, 600]);
});
