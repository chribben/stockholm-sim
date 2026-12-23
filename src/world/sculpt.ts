// A tiny sculpting tool: capsules and ellipsoids melted together, then turned into a mesh with surface nets.
import * as THREE from 'three'

type V = [number, number, number]
type Prim = { a: V; b: V; r0: number; r1: number; k: number; s?: V }
export class Clay {
  private p: Prim[] = []
  /** Tapered limb from a to b. */
  limb(a: V, b: V, r0: number, r1 = r0, k = 0.09) { this.p.push({ a, b, r0, r1, k }); return this }
  blob(c: V, s: V, k = 0.12) { this.p.push({ a: c, b: c, r0: 1, r1: 1, k, s }); return this }
  private d(x: number, y: number, z: number) {
    let d = 1e3
    for (const q of this.p) {
      let e: number
      if (q.s) { const X = (x - q.a[0]) / q.s[0], Y = (y - q.a[1]) / q.s[1], Z = (z - q.a[2]) / q.s[2], l = Math.hypot(X, Y, Z); e = (l - 1) * Math.min(q.s[0], q.s[1], q.s[2]) }
      else { const vx = q.b[0] - q.a[0], vy = q.b[1] - q.a[1], vz = q.b[2] - q.a[2], wx = x - q.a[0], wy = y - q.a[1], wz = z - q.a[2], t = Math.max(0, Math.min(1, (wx * vx + wy * vy + wz * vz) / (vx * vx + vy * vy + vz * vz || 1))); e = Math.hypot(wx - vx * t, wy - vy * t, wz - vz * t) - (q.r0 + (q.r1 - q.r0) * t) }
      const h = Math.max(q.k - Math.abs(d - e), 0) / q.k; d = Math.min(d, e) - h * h * q.k * 0.25
    }
    return d
  }
  mesh(cell: number): THREE.BufferGeometry {
    const lo: V = [1e9, 1e9, 1e9], hi: V = [-1e9, -1e9, -1e9]
    for (const q of this.p) for (let i = 0; i < 3; i++) { const r = q.s ? q.s[i] : Math.max(q.r0, q.r1); lo[i] = Math.min(lo[i], q.a[i] - r, q.b[i] - r); hi[i] = Math.max(hi[i], q.a[i] + r, q.b[i] + r) }
    const { pos, idx } = surface((x, y, z) => this.d(x, y, z), lo, hi, cell)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g
  }
}

/** Surface nets: a triangle mesh of the place where a distance function is zero. */
export function surface(dist: (x: number, y: number, z: number) => number, lo: V, hi: V, cell: number): { pos: number[]; idx: number[] } {
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 5), o = lo.map(l => l - cell * 2), at = (i: number, j: number, k: number) => (k * n[1] + j) * n[0] + i
  const f = new Float32Array(n[0] * n[1] * n[2]), B = 6, reach = cell * B * 0.87 * 1.6
  // blocks far from the surface only need their sign
  for (let K = 0; K < n[2]; K += B) for (let J = 0; J < n[1]; J += B) for (let I = 0; I < n[0]; I += B) {
    const c = dist(o[0] + (I + B / 2) * cell, o[1] + (J + B / 2) * cell, o[2] + (K + B / 2) * cell), far = Math.abs(c) > reach
    for (let k = K; k < Math.min(K + B, n[2]); k++) for (let j = J; j < Math.min(J + B, n[1]); j++) for (let i = I; i < Math.min(I + B, n[0]); i++) f[at(i, j, k)] = far ? c : dist(o[0] + i * cell, o[1] + j * cell, o[2] + k * cell)
  }
  const id = new Int32Array(f.length).fill(-1), pos: number[] = [], idx: number[] = []
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const s = f[at(i, j, k)] < 0
    if (s === f[at(i + 1, j, k)] < 0 && s === f[at(i, j + 1, k)] < 0 && s === f[at(i, j, k + 1)] < 0 && s === f[at(i + 1, j + 1, k)] < 0 && s === f[at(i + 1, j, k + 1)] < 0 && s === f[at(i, j + 1, k + 1)] < 0 && s === f[at(i + 1, j + 1, k + 1)] < 0) continue
    let sx = 0, sy = 0, sz = 0, c = 0
    const e = (a: V, b: V) => { const p = f[at(i + a[0], j + a[1], k + a[2])], q = f[at(i + b[0], j + b[1], k + b[2])]; if ((p < 0) !== (q < 0)) { const t = p / (p - q); sx += a[0] + (b[0] - a[0]) * t; sy += a[1] + (b[1] - a[1]) * t; sz += a[2] + (b[2] - a[2]) * t; c++ } }
    for (const u of [0, 1]) for (const v of [0, 1]) { e([0, u, v], [1, u, v]); e([u, 0, v], [u, 1, v]); e([u, v, 0], [u, v, 1]) }
    if (c) { id[at(i, j, k)] = pos.length / 3; pos.push(o[0] + (i + sx / c) * cell, o[1] + (j + sy / c) * cell, o[2] + (k + sz / c) * cell) }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d) }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const p = f[at(i, j, k)] < 0
    if (p !== f[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !p)
    if (p !== f[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !p)
    if (p !== f[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !p)
  }
  return { pos, idx }
}

/** Saint George on his rearing horse, sword raised over the dragon. Forward is +x, about 3.4 m tall. */
export function saintGeorge() {
  const horse = new Clay()
  horse.limb([-0.62, 1.18, 0], [0.42, 1.78, 0], 0.40, 0.42, 0.2).blob([-0.68, 1.12, 0], [0.42, 0.44, 0.38], 0.2).blob([0.46, 1.80, 0], [0.38, 0.44, 0.35], 0.2)
    .limb([0.55, 1.95, 0], [0.98, 2.62, 0], 0.30, 0.17, 0.16).limb([0.96, 2.68, 0], [1.42, 2.44, 0], 0.165, 0.095, 0.08).limb([0.90, 2.80, 0.07], [0.88, 2.96, 0.09], 0.045, 0.015, 0.03).limb([0.90, 2.80, -0.07], [0.88, 2.96, -0.09], 0.045, 0.015, 0.03)
    .limb([0.34, 2.22, 0], [0.82, 2.84, 0], 0.10, 0.07, 0.12)
  for (const s of [-1, 1]) {
    horse.limb([-0.70, 1.0, 0.20 * s], [-0.52, 0.58, 0.24 * s], 0.25, 0.13, 0.12).limb([-0.52, 0.58, 0.24 * s], [-0.86, 0.26, 0.24 * s], 0.12, 0.075, 0.05).limb([-0.86, 0.26, 0.24 * s], [-0.78, 0.03, 0.24 * s], 0.072, 0.095, 0.04)
    horse.limb([0.60, 1.62, 0.19 * s], [1.02, 1.42 + 0.14 * s, 0.22 * s], 0.18, 0.10, 0.1).limb([1.02, 1.42 + 0.14 * s, 0.22 * s], [0.92, 1.04 + 0.16 * s, 0.22 * s], 0.09, 0.062, 0.04).limb([0.92, 1.04 + 0.16 * s, 0.22 * s], [0.86, 0.93 + 0.16 * s, 0.22 * s], 0.068, 0.085, 0.03)
  }
  horse.limb([-1.02, 1.30, 0], [-1.34, 0.98, 0.05], 0.12, 0.14, 0.1).limb([-1.34, 0.98, 0.05], [-1.30, 0.34, 0.08], 0.14, 0.04, 0.08)
  const man = new Clay()
  man.limb([-0.12, 2.02, 0], [-0.02, 2.58, 0], 0.21, 0.24, 0.1).limb([-0.02, 2.62, 0], [0.0, 2.80, 0], 0.09, 0.08, 0.06).blob([0.02, 2.96, 0], [0.13, 0.165, 0.125], 0.05).limb([-0.02, 3.08, 0], [-0.24, 3.30, 0], 0.05, 0.09, 0.05).limb([-0.24, 3.30, 0], [-0.42, 3.16, 0], 0.09, 0.03, 0.05)
  for (const s of [-1, 1]) man.limb([-0.12, 2.02, 0.16 * s], [0.26, 1.78, 0.44 * s], 0.15, 0.11, 0.08).limb([0.26, 1.78, 0.44 * s], [0.18, 1.32, 0.48 * s], 0.10, 0.07, 0.05).limb([0.18, 1.32, 0.48 * s], [0.40, 1.26, 0.50 * s], 0.065, 0.05, 0.04)
  man.limb([0.0, 2.66, 0.22], [-0.14, 3.00, 0.52], 0.10, 0.08, 0.06).limb([-0.14, 3.00, 0.52], [0.04, 3.36, 0.46], 0.075, 0.055, 0.05).limb([0.0, 2.64, -0.22], [0.26, 2.40, -0.36], 0.10, 0.08, 0.06).limb([0.26, 2.40, -0.36], [0.56, 2.42, -0.16], 0.07, 0.05, 0.05)
  man.limb([-0.16, 2.60, 0.05], [-0.72, 2.24, 0.12], 0.12, 0.20, 0.12).limb([-0.72, 2.24, 0.12], [-1.10, 1.98, 0.02], 0.18, 0.06, 0.1)
  const dragon = new Clay()
  dragon.limb([-0.5, 0.20, 0.1], [0.5, 0.26, -0.1], 0.24, 0.26, 0.15).limb([0.5, 0.26, -0.1], [1.05, 0.62, 0.05], 0.20, 0.13, 0.12).limb([1.05, 0.62, 0.05], [1.02, 0.92, 0.12], 0.12, 0.13, 0.08).limb([1.02, 0.96, 0.12], [1.42, 1.10, 0.16], 0.12, 0.06, 0.05).limb([1.02, 0.88, 0.12], [1.36, 0.82, 0.16], 0.08, 0.04, 0.04)
    .limb([-0.5, 0.20, 0.1], [-1.15, 0.22, 0.42], 0.20, 0.11, 0.12).limb([-1.15, 0.22, 0.42], [-1.45, 0.52, 0.10], 0.10, 0.05, 0.08).limb([-1.45, 0.52, 0.10], [-1.22, 0.80, -0.06], 0.05, 0.025, 0.05)
  for (const s of [-1, 1]) dragon.limb([0.05, 0.40, 0.2 * s], [-0.25, 0.86, 0.66 * s], 0.08, 0.04, 0.08).limb([-0.25, 0.86, 0.66 * s], [-0.75, 0.55, 0.80 * s], 0.04, 0.02, 0.04).limb([0.3, 0.2, 0.2 * s], [0.62, 0.05, 0.46 * s], 0.10, 0.06, 0.06)
  for (let i = 0; i < 9; i++) { const t = i / 8, x = -0.95 + t * 1.75; dragon.limb([x, 0.40 + 0.1 * t, 0.02], [x - 0.07, 0.55 + 0.12 * t, 0.02], 0.05, 0.012, 0.03) }
  const sword = new THREE.BoxGeometry(0.05, 1.05, 0.02); sword.rotateZ(-0.95); sword.translate(0.42, 3.62, 0.44)
  return { bodies: [horse.mesh(0.035), man.mesh(0.03), dragon.mesh(0.035)], sword }
}
