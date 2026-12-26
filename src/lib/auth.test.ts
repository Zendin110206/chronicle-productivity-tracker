import { expect, it } from "vitest";
import { safeNext } from "./auth";

it("only follows paths inside of Chronicle after signing in", () => {
  expect(safeNext("/history?day=2026-12-26")).toBe("/history?day=2026-12-26");
  for (const bad of [
    null,
    "",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r\\evil.example",
    "history",
  ]) {
    expect(safeNext(bad)).toBe("/");
  }
});
