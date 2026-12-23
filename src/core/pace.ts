/**
 * Keeps the drawing in an even rhythm with the screen.
 * A fast screen refreshes 120 times a second. If the town cannot be drawn that often, drawing "as often as possible" gives steps
 * of uneven length, which looks like stutter when you turn. An even beat of every second refresh looks much smoother.
 */
export class Pacer {
  /** Length of one screen refresh in ms, and how many of them each picture gets. */
  refresh = 1000 / 60; every = 1
  private raw: number[] = []; private seen = 0; private drawn = 0; private mean = 0; private settle = 30; private slower = 0
  /** A phone never aims for more than 60 pictures a second: more would only make it hot, and a hot phone slows down. */
  constructor(private hand = false) {}
  private slowest = false
  /** Thirty even pictures a second, for a phone that cannot keep up with sixty. */
  get half() { return this.slowest }
  set half(v: boolean) { this.slowest = v; this.reset() }
  /** Aim for each picture, in ms. */
  get goal() { return this.refresh * this.every }
  /** True when the only way left to keep the beat is to draw with less detail. */
  get full() { return this.slowest || this.refresh * (this.every + 1) > 22.5 }
  /** Call on every refresh. Returns the ms since the last picture, or 0 when this refresh should be skipped. */
  step(now: number): number {
    const gap = now - this.seen; this.seen = now
    // the shortest gaps show the true rate of the screen; a few odd ones are ignored. A busy chip can hide the short gaps for
    // a while, so a slower rate is believed only when it is seen several times in a row
    if (gap > 3 && gap < 60 && this.raw.push(gap) >= 60) {
      const r = Math.min(this.raw.sort((a, b) => a - b)[4], this.hand ? 34 : 20), k = r / this.refresh; this.raw = []; this.slower = k > 1.2 ? this.slower + 1 : 0
      if (k < 0.8 || this.slower > 3) { this.refresh = r; this.reset(); this.slower = 0 } else if (k < 1.2) this.refresh = r
    }
    const since = now - this.drawn; if (since < this.goal - this.refresh * 0.45) return 0
    this.drawn = now; if (since > 90) { this.settle = 30; return since } // the page was hidden or busy, which says nothing about speed
    if (this.settle > 0) { this.settle--; this.mean = this.goal; return since }
    this.mean += (since - this.mean) * 0.04; if (this.mean > this.goal * 1.12 && !this.full) { this.every++; this.settle = 30 }
    return since
  }
  /** Start over at full speed, for example after the picture quality was changed. */
  reset() { this.every = this.hand ? Math.max(1, Math.round((this.slowest ? 33.4 : 16.7) / this.refresh)) : 1; this.settle = 30 }
}
