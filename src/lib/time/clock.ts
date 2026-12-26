/**
 * The clock of the server, as seen from this device.
 *
 * The clock of a laptop can be wrong by minutes, and a phone may disagree with
 * it. Every answer from the server carries its time, so the difference is known
 * and all devices write down the same moment.
 */
export class ServerClock {
  private offset: number;

  constructor(
    private readonly storage: Pick<Storage, "getItem" | "setItem"> | null = null,
    private readonly deviceNow: () => number = Date.now,
  ) {
    const stored = Number(storage?.getItem(KEY));
    this.offset = Number.isFinite(stored) ? stored : 0;
  }

  /** Milliseconds since 1970, by the clock of the server. */
  now(): number {
    return this.deviceNow() + this.offset;
  }

  /** The current second. Sessions only store whole seconds, so sums stay exact. */
  second(): number {
    return Math.floor(this.now() / 1000) * 1000;
  }

  /**
   * Learns from an answer. The server read its clock somewhere between sending and
   * receiving, so half of the way is the best guess. Slow answers say little, and
   * tiny differences would only make the display jump.
   */
  observe(serverNow: number, sentAt: number, receivedAt: number): void {
    if (receivedAt - sentAt > 5000) return;
    const offset = serverNow - (sentAt + receivedAt) / 2;
    if (Math.abs(offset - this.offset) < 400) return;
    this.offset = offset;
    this.storage?.setItem(KEY, String(Math.round(offset)));
  }
}

const KEY = "chronicle:clock-offset";
