/*
 * Wakes the page up after a number of milliseconds. Browsers slow down the timers of
 * a page that nobody looks at, but not the ones in here. So the bell for a break also
 * rings on time while somebody works in another tab.
 */
let timer;

self.addEventListener("message", ({ data }) => {
  clearTimeout(timer);
  if (data !== null) timer = setTimeout(() => self.postMessage(null), Math.max(0, data));
});
