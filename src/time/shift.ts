// Crossing from one time to another: hold the key, and the other time spreads out from where you stand. Let go too early and it draws back.
import * as THREE from 'three'
import type { Era } from './era'

export const HOLD = 2.6, SURE = 0.5
export interface Crossing { to: Era; from: Era; /** 0 = still here, 1 = there. */ p: number; held: boolean; sure: boolean; /** The old picture is kept and the other town stands behind it. */ open: boolean }
/** How far the other time reaches at this point, in metres. */
export const reach = (p: number) => 1.5 * (420 / 1.5) ** Math.max(0, p) - 1.5

export class Shift {
  now: Crossing | null = null
  /** `swap` puts the whole world in the other time, `done` is called when the crossing is over, `back` when it was let go. */
  constructor(private post: { keep(p: THREE.Vector3): void; kept(): boolean; wave(m: number, rush?: number): void }, private swap: (e: Era, back: boolean) => void, private done: (e: Era, back: boolean) => void, private here: () => THREE.Vector3) {}
  start(from: Era, to: Era, sure = false) { if (this.now) { this.now.held = true; return } this.now = { to, from, p: 0, held: true, sure, open: false }; this.post.keep(this.here()) }
  release() { if (this.now) this.now.held = false }
  /** Before the picture is drawn. */
  before(dt: number) {
    const s = this.now; if (!s || !s.open) return
    if (s.held || s.sure) s.p += dt / HOLD; else s.p -= dt / 0.9
    if (s.p >= SURE) s.sure = true
    if (s.p >= 1) { this.now = null; this.post.wave(-1); this.done(s.to, false) } else if (s.p <= 0) { this.now = null; this.post.wave(-1); this.swap(s.from, true); this.done(s.from, true) } else this.post.wave(reach(s.p), s.p * 31)
  }
  /** After it is drawn: the picture of this time is kept, and the world changes behind it. */
  after() { const s = this.now; if (!s || s.open || !this.post.kept()) return; s.open = true; s.p = 0.001; this.swap(s.to, false); this.post.wave(0, 0) }
}
