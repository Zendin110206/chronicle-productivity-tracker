import type { CSSProperties } from "react";
import { randomFrom } from "../random";

const random = randomFrom(23);

/** Cherry blossoms, but in the shape of Chronicle: every petal is a square. */
const PETALS = Array.from({ length: 34 }, () => ({
  "--x": `${Math.round(random() * 118)}%`,
  "--size": `${7 + Math.round(random() * 9)}px`,
  "--wait": `${Math.round(random() * 900)}ms`,
  "--time": `${1700 + Math.round(random() * 1500)}ms`,
  "--turn": `${Math.round(180 + random() * 420)}deg`,
}));

export function Petals() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {PETALS.map((petal, index) => (
        <span key={index} className="petal" style={petal as CSSProperties} />
      ))}
    </div>
  );
}
