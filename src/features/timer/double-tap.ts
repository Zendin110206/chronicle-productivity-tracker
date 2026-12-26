import type { MouseEvent } from "react";

let last = { at: 0, x: 0, y: 0 };

/**
 * True for the second half of a double tap. The buttons of the timer change under the
 * finger: without this, two taps on Start would start the timer and end it again.
 */
export function isDoubleTap(event: MouseEvent): boolean {
  const before = last;
  last = { at: event.timeStamp, x: event.clientX, y: event.clientY };
  // A key makes a click as well, but at no place and without a count.
  if (event.detail === 0) return false;
  const distance = Math.hypot(last.x - before.x, last.y - before.y);
  return last.at - before.at < 500 && distance < 30;
}
