// Street names, and the shortest walk to the next stop.
import type { City } from './data'

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]
type Resolve = (x: number, y: number) => [number, number]

export class Guide {
  private dist: Int32Array | null = null; private readonly free: Uint8Array; private readonly n: number
  private readonly lanes: number[][][]  // stairs narrower than a grid cell: aim down their middle
  /** `resolve` pushes a walker out of walls and objects, so the compass follows the same rules as your feet. */
  constructor(private city: City, private resolve: Resolve) {
    const n = this.n = city.n; this.free = new Uint8Array(n * n); this.lanes = city.d.stairs.filter(s => s.w < 1.2).map(s => s.p)
    for (let k = 0; k < n * n; k++) this.free[k] = city.shore[k] > 134 && city.roof[k] - city.terrain[k] < 150 ? 1 : 0
    // cells you could never stand in: inside the well or the obelisk, or in a gap too tight for your shoulders.
    // Sampled just off centre, because an object standing exactly there would not push.
    for (let k = n; k < n * n - n; k++) { if (!this.free[k]) continue; const c = this.centre(k), x = c[0] + 0.011, y = c[1] + 0.007, [u, v] = resolve(x, y); if ((u === x && v === y) || this.lane(x, y)) continue; const [p, q] = resolve(u, v); if (Math.hypot(u - x, v - y) > 0.31 || Math.hypot(p - u, q - v) > 0.03) this.free[k] = 0 }
  }
  private centre(k: number): [number, number] { return [this.city.x0 + (k % this.n) + 0.5, this.city.y0 + Math.floor(k / this.n) + 0.5] }
  /** The point in the middle of a very narrow lane, if this is in one. */
  private lane(x: number, y: number): [number, number] | null { for (const p of this.lanes) { const a = p[0], c = p[p.length - 1], dx = c[0] - a[0], dy = c[1] - a[1], t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy); if (t < 0 || t > 1) continue; const u = a[0] + dx * t, v = a[1] + dy * t; if (Math.hypot(x - u, y - v) < 1) return [u, v] } return null }
  /** Street under your feet, or the nearest one. */
  street(x: number, y: number): string {
    let best = 1e9, name = ''
    for (const s of this.city.d.streets) for (const l of s.l) for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); if (d < best) { best = d; name = s.name } }
    // the open squares are wider than their mapped outline
    if (Math.hypot(x - 6, y - 0) < 19 && best > 2) return 'Stortorget'
    return name
  }
  /** Named building within arm's reach. */
  building(x: number, y: number): string {
    let best = 9, name = ''
    for (const b of this.city.d.buildings) { if (!b.name) continue; const r = b.rings[0]; if (Math.abs(r[0][0] - x) > 170 || Math.abs(r[0][1] - y) > 170) continue; for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length], dx = c[0] - a[0], dy = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); if (d < best) { best = d; name = b.name } } }
    return name
  }
  /** Flood the lanes with walking distance to a target (Dial's algorithm, steps of 5 and 7 fifths of a metre). */
  target(x: number, y: number) {
    const n = this.n, D = new Int32Array(n * n).fill(1 << 30), B: number[][] = Array.from({ length: 8 }, () => []); let s = this.nearest(x, y); if (s < 0) { this.dist = null; return }
    D[s] = 0; B[0].push(s); let left = 1
    for (let d = 0; left > 0; d++) { const q = B[d & 7]; while (q.length) { const k = q.pop()!; left--; if (D[k] !== d) continue
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const m = k + j * n + i; if (!this.free[m]) continue; if (i && j && (!this.free[k + i] || !this.free[k + j * n])) continue; const e = d + (i && j ? 7 : 5); if (e < D[m]) { D[m] = e; B[e & 7].push(m); left++ } } } }
    this.dist = D; s = 0
  }
  private nearest(x: number, y: number) { const k = this.city.cell(x, y), n = this.n; if (k < 0) return -1; if (this.free[k]) return k; for (let r = 1; r < 7; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const m = k + j * n + i; if (this.free[m]) return m } return -1 }
  /** Walking distance in metres and the compass bearing to follow: the farthest point on the way that you can walk straight to. */
  route(x: number, y: number): { m: number; bearing: number } | null {
    const D = this.dist; if (!D) return null; let k = this.nearest(x, y); if (k < 0 || D[k] >= 1 << 30) return null
    const n = this.n, m = D[k] / 5, way: [number, number][] = []
    while (way.length < 26 && D[k] > 0) { let next = -1; for (const [i, j] of STEPS) { const q = k + j * n + i; if (this.free[q] && D[q] + (i && j ? 7 : 5) === D[k] && !(i && j && (!this.free[k + i] || !this.free[k + j * n]))) { next = q; break } } if (next < 0) break; k = next; const c = this.centre(k); way.push(this.lane(...c) ?? this.resolve(...c)) }
    if (!way.length) return { m, bearing: 0 }
    let aim = way[0]; for (let i = way.length - 1; i > 0; i--) if (this.straight(x, y, way[i])) { aim = way[i]; break }
    return { m, bearing: Math.atan2(aim[0] - x, aim[1] - y) }
  }
  private straight(x: number, y: number, to: [number, number]) { const L = Math.hypot(to[0] - x, to[1] - y), s = Math.ceil(L / 0.25); for (let i = 1; i <= s; i++) { const u = x + (to[0] - x) * i / s, v = y + (to[1] - y) * i / s, k = this.city.cell(u, v); if (k < 0 || (this.city.roof[k] - this.city.terrain[k] >= 150 && !this.lane(u, v))) return false; const [p, q] = this.resolve(u, v); if (Math.hypot(p - u, q - v) > 0.1) return false } return true }
  /** Is there open air between two points? Heights are above sea level. */
  clear(a: number[], b: number[]) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), s = Math.ceil(L / 0.7); for (let i = 1; i < s; i++) { const t = i / s, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, k = this.city.cell(x, y); if (k >= 0 && this.city.roof[k] - this.city.terrain[k] > 150 && this.city.roof[k] / 100 > a[2] + (b[2] - a[2]) * t) return false } return true }
}
