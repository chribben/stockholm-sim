// Building the way it was done centuries ago: narrow houses with steep gables to the street, small windows and wooden shutters,
// set out on the street plan of today, which in the old town is still largely the medieval one.
import * as THREE from 'three'
import { hash, type City } from '../core/data'
import { archPath, Kit, Scatter, T3 } from '../world/builder'
import { box } from '../world/buildings'
import { edges, Frame, Site } from '../world/landmarks'
import type { Materials } from '../world/materials'

export type P2 = [number, number]
export const C = (h: string) => { const c = new THREE.Color(h); return [c.r, c.g, c.b] }
export const tone = (c: number[], f: number) => c.map(v => Math.min(1, v * f))
const pick = <T,>(a: T[], r: number) => a[Math.min(a.length - 1, Math.floor(r * a.length))]
export const LIME = C('#E4DAC3'), OAK = C('#5b4632'), TAR = C('#3a2b20'), IRON = C('#1b1a19')
const BRICKS = ['#8d5238', '#7f4a35', '#9a6145', '#744433', '#a06d50'].map(C), LIMES = ['#d8cdb4', '#c9b48c', '#ddd6c6', '#b98f66', '#a9654a', '#c9b79a', '#bfa67e'].map(C), LOGS = ['#6a4a35', '#5a4232', '#7a5238', '#704334'].map(C), SHUTTERS = ['#5a3b26', '#6e4a2e', '#4b4132', '#6b2f22', '#4a5140', '#7a5a38'].map(C)
/** Roof coverings: plain tiles, split shingles, turf. */
export const ROOFS: Record<'tile' | 'shingle' | 'turf' | 'lead' | 'copper', [number, number[][]]> = { tile: [0, ['#8a4f38', '#784634', '#965f45', '#6d4536'].map(C)], shingle: [3, ['#6d6153', '#5e554a', '#7a6a57'].map(C)], turf: [4, ['#5b5f2f'].map(C)], lead: [1, ['#4a4c50'].map(C)], copper: [2, ['#5d8271'].map(C)] }

/** Keeps the part of a polygon where x·n ≤ d. */
export function cut(p: P2[], nx: number, ny: number, d: number): P2[] {
  const o: P2[] = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], u = a[0] * nx + a[1] * ny - d, v = b[0] * nx + b[1] * ny - d; if (u <= 1e-6) o.push(a); if ((u < -1e-6 && v > 1e-6) || (u > 1e-6 && v < -1e-6)) { const t = u / (u - v); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) } }
  return o.filter((q, i) => { const r = o[(i + 1) % o.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 0.02 })
}
export const area = (p: P2[]) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1] } return s / 2 }
export const inside = (p: number[][], x: number, y: number) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }
const pointed = (w: number, h: number, x = 0, y = 0) => { const s = new THREE.Shape(), k = Math.min(h * 0.45, w * 0.9); s.moveTo(x - w / 2, y); s.lineTo(x + w / 2, y); s.lineTo(x + w / 2, y + h - k); s.quadraticCurveTo(x + w / 2, y + h - k * 0.35, x, y + h); s.quadraticCurveTo(x - w / 2, y + h - k * 0.35, x - w / 2, y + h - k); return s }

const PW = 0.80, PH = 1.05
/** A small leaded window. Its shutters stand open against the wall, or are closed. */
function paneKit(shut: boolean) {
  const k = new Kit(), w = PW, h = PH; for (const s of [-1, 1]) k.box(0.10, h + 0.2, 0.07, s * (w / 2 + 0.05), 0, 0.02, 0); k.box(w, 0.10, 0.07, 0, h / 2 + 0.05, 0.02, 0); k.box(w + 0.34, 0.09, 0.13, 0, -h / 2 - 0.05, 0.05, 0)
  if (shut) { for (const s of [-1, 1]) { k.box(w / 2 - 0.012, h, 0.045, s * w / 4, 0, 0.028, 1); for (const y of [-0.32, 0.32]) k.box(w / 2 - 0.05, 0.05, 0.02, s * w / 4, y * h, 0.058, 2) } return k.build() }
  k.box(w, h, 0.02, 0, 0, 0.0, 2); k.box(0.055, h, 0.05, 0, 0, 0.018, 0); k.box(w, 0.05, 0.05, 0, 0.12, 0.018, 0); for (const s of [-1, 1]) { k.box(0.014, h, 0.02, s * w / 4, 0, 0.012, 3); for (const y of [-0.34, -0.14, 0.32]) k.box(w / 2, 0.013, 0.02, s * w / 4, y * h, 0.012, 3) }
  for (const s of [-1, 1]) { k.box(w / 2 + 0.02, h + 0.04, 0.04, s * (w * 0.75 + 0.12), 0, 0.045, 1); for (const y of [-0.33, 0.33]) k.box(w / 2 - 0.04, 0.05, 0.02, s * (w * 0.75 + 0.10), y * h, 0.072, 2) }
  return k.build()
}
const DW = 1.15, DH = 2.15
function plankDoorKit() {
  const k = new Kit(), o = archPath(DW + 0.42, DH + 0.24, 0.55), i = archPath(DW, DH, 0.45); o.holes.push(i); k.shape(o, 0.11, 0); k.shape(archPath(DW, DH, 0.45), 0.025, 1, 0.004)
  for (let q = 1; q < 6; q++) k.box(0.014, DH - 0.5, 0.012, -DW / 2 + q * DW / 6, (DH - 0.5) / 2, 0.030, 2); for (const y of [0.42, 1.42]) { k.box(DW * 0.82, 0.065, 0.02, -DW * 0.08, y, 0.040, 2); k.box(0.11, 0.11, 0.022, DW * 0.30, y, 0.040, 2) } k.box(0.05, 0.16, 0.05, DW * 0.38, 0.98, 0.05, 2); k.box(DW + 0.5, 0.18, 0.5, 0, -0.02, 0.2, 3); return k.build()
}
/** A shop: one shutter folded down as a counter, the other up as a roof over it. */
function boothKit() {
  const k = new Kit(), w = 1.6, y0 = 0.92, h = 1.05; k.box(w, h, 0.03, 0, y0 + h / 2, 0.0, 2); for (const s of [-1, 1]) k.box(0.13, h + 0.26, 0.09, s * (w / 2 + 0.065), y0 + h / 2, 0.03, 0); k.box(w + 0.26, 0.13, 0.09, 0, y0 + h + 0.065, 0.03, 0); k.box(w + 0.26, 0.11, 0.12, 0, y0 - 0.055, 0.04, 0)
  k.box(w, 0.05, 0.56, 0, y0 + 0.02, 0.32, 1, true); k.add(new THREE.BoxGeometry(w, 0.045, 0.74), 1, new THREE.Matrix4().makeRotationX(0.42).setPosition(0, y0 + h + 0.0, 0.36)); for (const s of [-1, 1]) { k.add(new THREE.BoxGeometry(0.05, 0.62, 0.05), 0, new THREE.Matrix4().makeRotationX(0.75).setPosition(s * 0.62, y0 - 0.20, 0.24)); k.add(new THREE.BoxGeometry(0.03, 0.80, 0.03), 0, new THREE.Matrix4().makeRotationX(0.62).setPosition(s * 0.74, y0 + h - 0.12, 0.44)) }
  return k.build()
}

export interface House { eave: number; pitch: number; col: number[]; kind: number; roof: keyof typeof ROOFS; roofCol?: number[]; seed: number; gable: 'plain' | 'step' | 'board'; frame?: boolean; storey?: number; ground?: number; bare?: boolean; sparse?: boolean; free?: boolean }

/** Collects everything that is built for one moment in the past, for the eye and for the feet. */
export class Old extends Site {
  readonly segs: [number, number, number, number][] = []; readonly circles: [number, number, number][] = []; readonly smoke: THREE.Vector3[] = []
  private J = { iTrim: 3, iFrame: 3 }; readonly panes = new Scatter(90, this.J); readonly shut = new Scatter(90, this.J); readonly doors = new Scatter(90, this.J); readonly booths = new Scatter(90, this.J)
  constructor(mat: Materials, readonly city: City, readonly roofs: Int16Array) { super(mat) }
  gnd = (x: number, y: number) => this.city.ground(x, y)
  /** Whether a wall looks out on open air. The streets lie where they lie today. */
  open(a: P2, b: P2, far = 1.0) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L; let n = 0; for (const t of [0.25, 0.5, 0.75]) { const k = this.city.cell(a[0] + (b[0] - a[0]) * t + nx * far, a[1] + (b[1] - a[1]) * t + ny * far); if (k >= 0 && this.city.roof[k] - this.city.terrain[k] < 150) n++ } return n > 1 }
  /** Tells the rest of the town how high something stands: for shade, for the camera and for the feet. */
  raise(poly: number[][], h: (x: number, y: number) => number) {
    const c = this.city, xs = poly.map(p => p[0]), ys = poly.map(p => p[1]); for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) { const k = c.cell(x + 0.5, y + 0.5); if (k < 0) continue; for (const [u, v] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) if (inside(poly, x + u, y + v)) this.roofs[k] = Math.max(this.roofs[k], Math.round(h(x + u, y + v) * 100)) }
  }
  wall(ring: P2[], closed = true) { for (let i = 0; i < ring.length - (closed ? 0 : 1); i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; this.segs.push([a[0], a[1], b[0], b[1]]) } }
  /** A piece of wall whose top may slope. */
  slab(a: P2, b: P2, za: number, zb: number, base: number, col: number[], kind: number, seed: number, bottom?: number, s0 = 0) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) return; const ga = bottom ?? this.gnd(a[0], a[1]), gb = bottom ?? this.gnd(b[0], b[1]), n = [(b[1] - a[1]) / L, 0, (b[0] - a[0]) / L], top = Math.min(za, zb) - base, W = { color: col, aWin: [0, 1, 0, 0], aSt: [4, 3, 0, seed % 997], aSz: [1, 1, kind] }
    const v = (p: P2, z: number, s: number, g: number) => this.w.vert([p[0], z, -p[1]], n, { ...W, aA: [s0 + s, z - base, g - base, top] }); const i0 = v(a, ga - 0.8, 0, ga), i1 = v(b, gb - 0.8, L, gb), i2 = v(b, zb, L, gb), i3 = v(a, za, 0, ga); this.w.quad(i0, i1, i2, i3)
  }
  /** One house under one ridge. `r` points along the ridge. */
  house(poly: P2[], r: P2, o: House) {
    if (poly.length < 3 || area(poly) < 3) return; const q: P2 = [r[1], -r[0]], us = poly.map(p => p[0] * q[0] + p[1] * q[1]), u0 = Math.min(...us), u1 = Math.max(...us), c = (u0 + u1) / 2, hw = (u1 - u0) / 2, tan = Math.tan(o.pitch), h = (i: number) => hash(o.seed * 13 + i * 71)
    let base = 0; for (const p of poly) base += this.gnd(p[0], p[1]) / poly.length; const E = base + o.eave, top = (p: number[]) => E + Math.max(0, hw - Math.abs(p[0] * q[0] + p[1] * q[1] - c)) * tan, ridge = E + hw * tan
    this.raise(poly, (x, y) => top([x, y]))
    // walls, broken where they pass under the ridge
    const outer: [P2, P2, boolean][] = []
    for (const [a, b] of edges(poly)) {
      const ua = a[0] * q[0] + a[1] * q[1] - c, ub = b[0] * q[0] + b[1] * q[1] - c, isOpen = o.free || this.open(a, b); outer.push([a, b, isOpen]); this.segs.push([a[0], a[1], b[0], b[1]])
      if (ua * ub < -1e-4) { const t = ua / (ua - ub), m: P2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; this.slab(a, m, top(a), top(m), base, o.col, o.kind, o.seed); this.slab(m, b, top(m), top(b), base, o.col, o.kind, o.seed, undefined, Math.hypot(m[0] - a[0], m[1] - a[1])) } else this.slab(a, b, top(a), top(b), base, o.col, o.kind, o.seed)
    }
    // two roof slopes
    const [rk, rcs] = ROOFS[o.roof], rc = o.roofCol ?? tone(pick(rcs, h(1)), 0.72 + 0.42 * h(13)), cos = Math.cos(o.pitch), lift = o.roof === 'turf' ? 0.22 : 0.07
    for (const s of [-1, 1]) { const half = cut(poly, q[0] * -s, q[1] * -s, -s * c); if (half.length < 3 || Math.abs(area(half)) < 0.2) continue; const n = [q[0] * s * Math.sin(o.pitch), cos, -q[1] * s * Math.sin(o.pitch)]; this.sheet(half, n, p => top(p) + lift, p => [p[0] * r[0] + p[1] * r[1], (hw - Math.abs(p[0] * q[0] + p[1] * q[1] - c)) / cos], rc, rk, o.seed) }
    const col = { color: tone(o.kind === 1 ? o.col : OAK, 0.92) }
    for (const [a, b, op] of outer) {
      const f = new Frame(a, b, base), across = Math.abs(f.nx * r[0] + f.ny * r[1]); if (!op || f.L < 0.8) continue
      if (across > 0.6) this.front(f, o, a, b, q, c, hw, tan, E - base, ridge - base, h)
      else { // eaves: the roof reaches out over the lane
        const s = Math.sign((a[0] + b[0]) / 2 * q[0] + (a[1] + b[1]) / 2 * q[1] - c) || 1, over = 0.38, P = (p: P2, d: number): P2 => [p[0] + f.nx * d, p[1] + f.ny * d], n = [q[0] * s * Math.sin(o.pitch), cos, -q[1] * s * Math.sin(o.pitch)], za = top(a) + lift, zb = top(b) + lift
        this.sheet([a, P(a, over), P(b, over), b], n, p => { const d = (p[0] - a[0]) * f.nx + (p[1] - a[1]) * f.ny, t = ((p[0] - a[0]) * f.dx + (p[1] - a[1]) * f.dy) / f.L; return za + (zb - za) * t - d * tan * 0.8 }, p => [p[0] * r[0] + p[1] * r[1], -0.4], rc, rk, o.seed); box(this.t, f.at(f.L / 2, o.eave - 0.40, over * 0.5), f.L, 0.12, over, { color: OAK }, true)
        if (!o.bare) this.openings(f, o, o.eave, h, 40)
      }
    }
    if (h(5) < 0.72 && !o.bare) { const p = poly.reduce((s, v) => [s[0] + v[0] / poly.length, s[1] + v[1] / poly.length], [0, 0]), t = (h(6) - 0.5) * 3, x = p[0] + r[0] * t + q[0] * 0.5, y = p[1] + r[1] * t + q[1] * 0.5; if (inside(poly, x, y)) { const m = T3(x, ridge - 1.1, -y, Math.atan2(r[1], r[0])); this.block(m, 0.95, 2.3, 0.8, tone(BRICKS[1], 0.8 + 0.3 * h(12)), 1); box(this.t, m.clone().multiply(T3(0, 2.3, 0)), 1.1, 0.12, 0.95, col); if (h(7) < 0.4) this.smoke.push(new THREE.Vector3(x, ridge + 1.3, -y)) } }
  }
  /** A free-standing block of masonry. */
  block(m: THREE.Matrix4, w: number, h: number, d: number, col: number[], kind: number) {
    const e = m.elements, at = (x: number, y: number, z: number) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]], W = { color: col, aWin: [0, 1, 0, 0], aSt: [4, 3, 0, 7], aSz: [1, 1, kind] }, c = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]]
    let s = 0; for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4], L = i % 2 ? d : w, n = i === 0 ? [0, 1] : i === 1 ? [1, 0] : i === 2 ? [0, -1] : [-1, 0], N = [e[0] * n[0] + e[8] * n[1], 0, e[2] * n[0] + e[10] * n[1]], v = (r: number[], y: number, k: number) => this.w.vert(at(r[0], y, r[1]), N, { ...W, aA: [s + k, y, -20, 60] }); this.w.quad(v(p, 0, 0), v(q, 0, L), v(q, h, L), v(p, h, 0)); s += L }
  }
  /** A flat piece of roof over a polygon. */
  sheet(poly: P2[], n: number[], z: (p: P2) => number, uv: (p: P2) => number[], col: number[], kind: number, seed: number) {
    const i0 = this.r.count; for (const p of poly) { const t = uv(p); this.r.vert([p[0], z(p), -p[1]], n, { color: col, aR: [t[0], t[1], kind, seed % 97] }) }
    for (const t of THREE.ShapeUtils.triangulateShape(poly.map(p => new THREE.Vector2(p[0], p[1])), [])) { const [a, b, c] = t.map(i => poly[i]); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) this.r.idx.push(i0 + t[0], i0 + t[1], i0 + t[2]); else this.r.idx.push(i0 + t[0], i0 + t[2], i0 + t[1]) }
  }
  /** The gable end. */
  private front(f: Frame, o: House, a: P2, b: P2, q: P2, c: number, hw: number, tan: number, eave: number, ridge: number, h: (i: number) => number) {
    const ua = a[0] * q[0] + a[1] * q[1] - c, k = f.dx * q[0] + f.dy * q[1], at = (s: number) => eave + Math.max(0, hw - Math.abs(ua + s * k)) * tan, mid = Math.abs(k) > 0.2 ? Math.max(0, Math.min(f.L, -ua / k)) : f.L / 2, trim = o.kind === 1 ? tone(o.col, 0.86) : OAK
    if (o.gable === 'step') {
      const sh = new THREE.Shape(), n = Math.max(3, Math.round(hw / 0.95)), pts: [number, number][] = []; for (let i = 0; i < n; i++) { const s = mid * i / n, y = at(mid * (i + 1) / n) + 0.42; pts.push([s, y], [mid * (i + 1) / n, y]) } const R = f.L - mid; for (let i = n - 1; i >= 0; i--) { const y = at(mid + R * (n - i - 1) / n) + 0.42, s0 = mid + R * (n - 1 - i) / n, s1 = mid + R * (n - i) / n; pts.push([s0, y], [s1, y]) }
      sh.moveTo(0, eave - 0.3); for (const p of pts) sh.lineTo(...p); sh.lineTo(f.L, eave - 0.3); this.plate(f, sh, 0, 0.42, o.col, o.kind, o.seed, -0.38)
      for (let i = 0; i + 1 < pts.length; i += 2) box(this.t, f.at((pts[i][0] + pts[i + 1][0]) / 2, pts[i][1], -0.17), Math.abs(pts[i + 1][0] - pts[i][0]) + 0.12, 0.09, 0.54, { color: trim }, true)
    } else for (const [s0, s1] of [[0, mid], [mid, f.L]]) { // sloping edge: a stone coping, or a board under an overhanging roof
      if (Math.abs(s1 - s0) < 0.3) continue; const y0 = at(s0), y1 = at(s1), L = Math.hypot(s1 - s0, y1 - y0), m = f.at((s0 + s1) / 2, (y0 + y1) / 2, o.gable === 'board' ? 0.13 : -0.08).multiply(new THREE.Matrix4().makeRotationZ(Math.atan2(y1 - y0, s1 - s0))), wood = o.gable === 'board'
      box(this.t, m.multiply(T3(0, wood ? -0.10 : 0.02, 0)), L + 0.15, wood ? 0.24 : 0.20, wood ? 0.42 : 0.44, { color: wood ? TAR : trim }, true)
    }
    if (o.kind === 1) { // whitewashed blind niches in the brick
      const white = h(9) < 0.75 ? LIME : tone(o.col, 1.25), n = Math.max(1, Math.round((f.L - 0.8) / 1.25)); for (let i = 0; i < n; i++) { const s = 0.4 + (i + 0.5) * (f.L - 0.8) / n, y = eave + 0.35, room = at(s) - y - (o.gable === 'step' ? 0.35 : 0.75); if (room > 0.8) { const H = Math.min(room, 3.6); this.plate(f, pointed(0.62, H, s, 0), y, 0.035, white, 0, o.seed + i, 0); if (H > 1.7 && i % 2 === 0 && !o.bare) this.shut.add(f.at(s, y + H * 0.42, 0.03).multiply(new THREE.Matrix4().makeScale(0.55, 0.62, 1)), { iTrim: OAK, iFrame: SHUTTERS[0] }) } }
      box(this.t, f.at(f.L / 2, eave + 0.08, 0.04), f.L, 0.16, 0.14, { color: trim }, true)
    } else if (ridge - eave > 2.6) { const y = eave + 0.25; this.shut.add(f.at(mid, y + 0.85, 0.02).multiply(new THREE.Matrix4().makeScale(1.15, 1.2, 1)), { iTrim: TAR, iFrame: pick(SHUTTERS, h(8)) }) }
    if (ridge - eave > 2.8 && h(10) < 0.6 && !o.bare) { const y = Math.min(ridge - 0.9, eave + (o.kind === 1 ? ridge - eave - 1.0 : 2.4)); box(this.t, f.at(mid, y, 0.55), 0.16, 0.18, 1.5, { color: TAR }, true); const w = new THREE.TorusGeometry(0.13, 0.035, 6, 14); w.applyMatrix4(f.at(mid, y - 0.18, 1.12).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2))); this.iron.push(w); box(this.t, f.at(mid, y - 1.5, 1.12), 0.025, 1.3, 0.025, { color: C('#8a7452') }) }
    if (o.bare) return
    this.openings(f, o, eave, h, 0)
    if (o.frame) this.timbers(f, o, eave, at, h)
  }
  /** Doors, shops and windows. */
  private openings(f: Frame, o: House, eave: number, h: (i: number) => number, id: number) {
    const gh = o.ground ?? 2.75, sh = o.storey ?? 2.45, n = Math.max(1, Math.round((f.L - 0.5) / (o.sparse ? 3.4 : 2.35))), step = f.L / n, frame = pick(SHUTTERS, h(20)), trim = o.kind === 1 ? tone(o.col, 0.80) : o.kind > 3.5 ? TAR : OAK, door = Math.floor(h(21 + id) * n), at = (s: number) => this.gnd(f.a[0] + f.dx * s + f.nx * 0.3, f.a[1] + f.dy * s + f.ny * 0.3) - f.y0
    if (f.L < 1.7) return
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) * step, g = at(s); if (i === door && step > 1.6) this.doors.add(f.at(s, g, 0), { iTrim: o.kind === 1 ? C('#a89a84') : trim, iFrame: pick(SHUTTERS, h(22 + id)) })
      else if (step > 2.0 && h(30 + i + id) < (id ? 0.25 : 0.62)) this.booths.add(f.at(s, g, 0), { iTrim: trim, iFrame: pick(SHUTTERS, h(23 + i)) })
      else if (h(40 + i + id) < 0.7) this.panes.add(f.at(s, g + 1.65, 0.0).multiply(new THREE.Matrix4().makeScale(0.8, 0.75, 1)), { iTrim: trim, iFrame: frame })
      for (let k = 0; gh + (k + 1) * sh <= eave + 0.35; k++) { const r = h(50 + i * 7 + k * 3 + id); if (r < 0.10) continue; (r > 0.80 ? this.shut : this.panes).add(f.at(s, gh + (k + 0.52) * sh, 0.0), { iTrim: trim, iFrame: frame }) }
    }
  }
  /** Half-timbering: posts, rails and braces in front of the filled panels. */
  private timbers(f: Frame, o: House, eave: number, at: (s: number) => number, h: (i: number) => number) {
    const gh = o.ground ?? 2.75, sh = o.storey ?? 2.45, c = { color: tone(TAR, 1.1) }, n = Math.max(2, Math.round(f.L / 1.25)); for (let y = gh; y < eave + 0.3; y += sh) box(this.t, f.at(f.L / 2, y - 0.12, 0.03), f.L, 0.22, 0.12, c, true)
    for (let i = 0; i <= n; i++) { const s = Math.min(f.L - 0.09, Math.max(0.09, i * f.L / n)); box(this.t, f.at(s, gh, 0.025), 0.17, Math.max(0.2, at(s) - gh - 0.2), 0.09, c) }
    for (const [s, d] of [[f.L / n / 2, 1], [f.L - f.L / n / 2, -1]]) for (let y = gh; y + sh < eave + 0.4; y += sh) if (h(70 + Math.round(y)) < 0.8) box(this.t, f.at(s, y + 0.05, 0.022).multiply(new THREE.Matrix4().makeRotationZ(-0.42 * d)), 0.14, sh * 0.98, 0.08, c)
  }
  /** Divides the ground of a present-day house into the narrow plots of old, with their gables towards `to` or the longest street front. */
  plots(ring: P2[], seed: number, to: P2 | null, o: { tall?: number; brick?: number; wide?: number } = {}) {
    let best = -1, f: [P2, P2] | null = null; for (const [a, b] of edges(ring)) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2.5 || !this.open(a, b)) continue; let w = L; if (to) { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, D = Math.hypot(to[0] - mx, to[1] - my), dot = ((b[1] - a[1]) * (to[0] - mx) - (b[0] - a[0]) * (to[1] - my)) / L / D; if (dot > 0.35) w *= 1 + 3 * dot * Math.max(0, 1 - D / 60) } if (w > best) { best = w; f = [a, b] } }
    if (!f) { const e = edges(ring); f = e.reduce((p, q) => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) > Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) ? q : p) }
    const L = Math.hypot(f[1][0] - f[0][0], f[1][1] - f[0][1]), q: P2 = [(f[1][0] - f[0][0]) / L, (f[1][1] - f[0][1]) / L], r: P2 = [-q[1], q[0]], U = (p: P2) => p[0] * q[0] + p[1] * q[1], V = (p: P2) => p[0] * r[0] + p[1] * r[1], us = ring.map(U), a = Math.min(...us), b = Math.max(...us), n = Math.max(1, Math.round((b - a) / (o.wide ?? 7.0)))
    const cuts = Array.from({ length: n + 1 }, (_, i) => a + (b - a) * (i + (i && i < n ? (hash(seed + i * 5) - 0.5) * 0.34 : 0)) / n)
    for (let i = 0; i < n; i++) {
      const strip = cut(cut(ring, q[0], q[1], cuts[i + 1]), -q[0], -q[1], -cuts[i]); if (strip.length < 3) continue; const vs = strip.map(V), v0 = Math.min(...vs), v1 = Math.max(...vs), parts = v1 - v0 > 19 ? 2 : 1
      for (let j = 0; j < parts; j++) {
        const m = v0 + (v1 - v0) * (0.46 + hash(seed + i) * 0.12), piece = parts === 1 ? strip : j ? cut(strip, -r[0], -r[1], -m) : cut(strip, r[0], r[1], m), id = seed * 3 + i * 17 + j * 5, h = (k: number) => hash(id * 11 + k * 37), t = h(1), w = cuts[i + 1] - cuts[i], brick = t < (o.brick ?? 0.55), log = !brick && t > 0.90, floors = log ? 1 : h(2) < 0.45 ? 2 : 1
        const storey = 2.35 + h(3) * 0.3, ground = 2.6 + h(4) * 0.4, eave = ground + storey * floors + (o.tall ?? 0) * h(5) + (brick ? 0.35 : 0.15)
        this.house(piece, r, { seed: id, eave, storey, ground, pitch: 0.88 + h(6) * 0.16 - Math.max(0, w - 8) * 0.02, col: brick ? pick(BRICKS, h(7)) : log ? pick(LOGS, h(7)) : pick(LIMES, h(7)), kind: brick ? 1 : log ? 4 : 0, roof: log ? 'turf' : h(8) < (brick ? 0.9 : 0.5) ? 'tile' : h(8) < 0.95 ? 'shingle' : 'turf', gable: brick ? (h(9) < 0.42 ? 'step' : 'plain') : 'board', frame: !brick && !log && h(10) < 0.55, sparse: !!j })
      }
    }
  }
  /** Pointed roofs of towers and turrets. */
  cone(r: number[], y: number[], m: THREE.Matrix4, sides: number, roof: keyof typeof ROOFS, col?: number[]) { const [kind, cs] = ROOFS[roof], i0 = this.r.count; this.ring(this.r, r, y, m, sides, { color: col ?? cs[0], aR: [0, 0, kind, 3] }, sides > 16); const p = this.r.pos, a = this.r.att.aR.d, cx = m.elements[12], cz = m.elements[14]; for (let i = i0; i < this.r.count; i++) { a[i * 4] = Math.atan2(p[i * 3 + 2] - cz, p[i * 3] - cx) * 3; a[i * 4 + 1] = p[i * 3 + 1] } }
  /** A round wall of brick or stone. */
  drum(m: THREE.Matrix4, r: number[], y: number[], col: number[], kind: number, sides = 28, seed = 5) { const i0 = this.w.count; this.ring(this.w, r, y, m, sides, { color: col, aA: [0, 0, -20, 90], aWin: [0, 1, 0, 0], aSt: [4, 3, 0, seed], aSz: [1, 1, kind] }, sides > 12); const p = this.w.pos, a = this.w.att.aA.d, cx = m.elements[12], cz = m.elements[14], R = Math.max(...r); for (let i = i0; i < this.w.count; i++) { a[i * 4] = Math.atan2(p[i * 3] - cx, p[i * 3 + 2] - cz) * R; a[i * 4 + 1] = p[i * 3 + 1] - m.elements[13] } }
  /** A roof that rises from every side of a polygon to a ridge from A to B. */
  tent(poly: P2[], A: P2, B: P2, z: number, rise: number, roof: keyof typeof ROOFS, col?: number[]) {
    const [kind, cs] = ROOFS[roof], rc = col ?? cs[0]; for (const [a, b] of edges(poly)) { const near = (p: P2) => Math.hypot(p[0] - A[0], p[1] - A[1]) < Math.hypot(p[0] - B[0], p[1] - B[1]) ? A : B, na = near(a), nb = near(b), L = Math.hypot(b[0] - a[0], b[1] - a[1]), v = (p: P2, h: number) => { const s = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L; return { p: [p[0], z + h, -p[1]], s, u: Math.hypot(h, Math.hypot(p[0] - a[0], p[1] - a[1])) } }, pts = na === nb ? [v(a, 0), v(b, 0), v(na, rise)] : [v(a, 0), v(b, 0), v(nb, rise), v(na, rise)]
      const [p0, p1, p2] = pts.map(q => new THREE.Vector3(...q.p as [number, number, number])), n = p1.clone().sub(p0).cross(p2.clone().sub(p0)).normalize(); if (n.y < 0) n.negate(); const i0 = this.r.count; for (const q of pts) this.r.vert(q.p, [n.x, n.y, n.z], { color: rc, aR: [q.s, q.p[1] > z ? Math.hypot(rise, 4) : 0, kind, 7] }); this.r.idx.push(i0, i0 + 1, i0 + 2); if (pts.length > 3) this.r.idx.push(i0, i0 + 2, i0 + 3) }
  }
  // ---- things standing about
  at(x: number, y: number, ry = 0, up = 0) { return T3(x, this.gnd(x, y) + up, -y, ry) }
  barrel(m: THREE.Matrix4, s = 1, col = C('#6b4c30')) { const k = m.clone().multiply(T3(0, 0, 0, 0, s)); this.ring(this.t, [0.24, 0.30, 0.33, 0.30, 0.24, 0.22, 0.01], [0, 0.18, 0.42, 0.68, 0.86, 0.84, 0.83], k, 14, { color: col }, true); for (const y of [0.13, 0.30, 0.58, 0.74]) { const r = 0.245 + 0.09 * Math.sin(y / 0.86 * 3.14); const g = new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.035, 14, 1, true); g.translate(0, y, 0); this.add(this.t, g, k, { color: IRON }) } }
  basket(m: THREE.Matrix4, r: number, fill: number[] | null, seed = 0) { this.ring(this.t, [r * 0.78, r, r * 1.06, r * 0.98, r * 0.94], [0, r * 0.7, r * 0.95, r * 0.95, r * 0.6], m, 14, { color: C('#8c6a40') }); if (fill) for (let i = 0; i < 13; i++) { const a = i * 2.4, d = r * 0.74 * Math.sqrt(i / 13), g = new THREE.SphereGeometry(r * 0.27, 7, 5); g.scale(1, 0.8, 1); g.translate(Math.cos(a) * d, r * (0.92 + 0.16 * hash(seed + i) + (i < 4 ? 0.14 : 0)), Math.sin(a) * d); this.add(this.t, g, m, { color: tone(fill, 0.75 + 0.5 * hash(seed + i * 3)) }) } }
  sack(m: THREE.Matrix4, s = 1, col = C('#a8946c')) { const g = new THREE.SphereGeometry(0.34 * s, 10, 8); g.scale(1, 1.25, 0.8); g.translate(0, 0.36 * s, 0); this.add(this.t, g, m, { color: col }); const n = new THREE.ConeGeometry(0.13 * s, 0.24 * s, 8); n.rotateX(Math.PI); n.translate(0, 0.82 * s, 0); this.add(this.t, n, m, { color: col }) }
  wheel(m: THREE.Matrix4, r: number) { const o = { color: C('#5a4129') }, t = new THREE.TorusGeometry(r, 0.045, 6, 22); this.add(this.t, t, m, o); for (let i = 0; i < 4; i++) { const b = new THREE.BoxGeometry(0.05, r * 2, 0.045); b.rotateZ(i * Math.PI / 4); this.add(this.t, b, m, o) } const h = new THREE.CylinderGeometry(0.09, 0.09, 0.22, 10); h.rotateX(Math.PI / 2); this.add(this.t, h, m, o) }
  /** A two-wheeled cart resting on its shafts. */
  cart(x: number, y: number, ry: number, load: 'wood' | 'hay' | 'barrels' | 'books' | null) {
    const m = this.at(x, y, ry), k = (a: number, b: number, c: number, rz = 0) => m.clone().multiply(T3(a, b, c)).multiply(new THREE.Matrix4().makeRotationZ(rz)), w = { color: C('#6f5236') }, tilt = -0.13; for (const s of [-1, 1]) { this.wheel(m.clone().multiply(T3(0, 0.62, s * 0.72)), 0.60); box(this.t, k(0.35, 0.60, s * 0.42, tilt), 3.7, 0.09, 0.09, w, true); box(this.t, k(-0.15, 0.74, s * 0.56, tilt), 2.1, 0.42, 0.04, w, true) } box(this.t, k(-0.15, 0.70, 0, tilt), 2.1, 0.05, 1.12, w, true); box(this.t, k(0, 0.58, 0), 0.10, 0.10, 1.5, w, true)
    if (load === 'wood') for (let i = 0; i < 22; i++) { const g = new THREE.CylinderGeometry(0.075, 0.085, 1.0 + 0.3 * hash(i), 7); g.rotateX(Math.PI / 2); this.add(this.t, g, k(-0.98 + (i % 11) * 0.165 + (i > 10 ? 0.08 : 0), 0.90 + (i > 10 ? 0.15 : 0) - (i % 11) * 0.02, (hash(i + 9) - 0.5) * 0.1), { color: tone(C('#8b7355'), 0.75 + 0.5 * hash(i + 40)) }) }
    if (load === 'hay') { const h = (n: number) => hash(n + 31), g = new THREE.SphereGeometry(1, 26, 14, 0, 6.2832, 0, 1.75), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), r = 1 + 0.10 * Math.sin(a * 5 + c * 3) * Math.cos(c * 6 + b * 4) + 0.05 * Math.sin(a * 17 + b * 13) * Math.sin(c * 15); p.setXYZ(i, Math.sign(a) * Math.abs(a) ** 0.7 * 1.22 * r, b * 0.86 * r, Math.sign(c) * Math.abs(c) ** 0.7 * 0.66 * r) } g.computeVertexNormals(); this.add(this.t, g, k(-0.15, 0.92, 0), { color: C('#7d6d45') })
      for (let i = 0; i < 210; i++) { const a = h(i) * 6.283, e = Math.asin(h(i + 400) * 0.98), X = Math.cos(a) * Math.cos(e), Z = Math.sin(a) * Math.cos(e), q = k(-0.15 + Math.sign(X) * Math.abs(X) ** 0.7 * 1.22, 0.92 + Math.sin(e) * 0.87, Math.sign(Z) * Math.abs(Z) ** 0.7 * 0.67); box(this.t, q.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((h(i + 9) - 0.5) * 1.6, h(i + 5) * 6.28, (h(i + 7) - 0.5) * 1.3))), 0.34 + 0.3 * h(i + 3), 0.016, 0.02, { color: tone(C('#94824f'), 0.7 + 0.55 * h(i + 2)) }) } }
    if (load === 'barrels') for (const q of [-0.75, 0, 0.7]) this.barrel(k(q - 0.1, 0.78 - q * 0.13, 0), 0.95)
    if (load === 'books') this.books(k(-0.2, 0.82, 0), 60, 1.6, 0.9, 5)
    const c = Math.cos(ry), n = Math.sin(ry); for (const q of [-0.55, 0.45]) this.circles.push([x + c * q, y + n * q, 0.85])
  }
  /** Books in a heap. */
  books(m: THREE.Matrix4, n: number, w: number, d: number, seed: number) { const cs = ['#5a2f1e', '#7a5a34', '#3c2a1c', '#8a7350', '#6b2320', '#c9b88e', '#2f3a2c'].map(C); for (let i = 0; i < n; i++) { const h = (k: number) => hash(seed * 31 + i * 7 + k), a = h(1) * 6.28, r = Math.sqrt(h(2)), hi = (1 - r) * 0.5 * h(3) * Math.min(1, n / 40), k = m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r * w / 2, 0.02 + hi, Math.sin(a) * r * d / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler((h(4) - 0.5) * 0.7, h(5) * 6.28, (h(6) - 0.5) * 0.7)), new THREE.Vector3(1, 1, 1))), L = 0.22 + 0.16 * h(7); box(this.t, k, L, 0.055 + 0.05 * h(8), L * 1.4, { color: pick(cs, h(9)) }, true); box(this.t, k.clone().multiply(T3(0.012, 0.012, 0)), L, 0.035 + 0.045 * h(8), L * 1.36, { color: C('#d9cba6') }) } }
  /** A market booth: a plank table under a sloping cloth. `yaw` is the way it faces, 0 = north. */
  booth(x: number, y: number, yaw: number, cloth: string, goods: 'bread' | 'fish' | 'pots' | 'cloth' | 'greens' | 'hides') {
    const m = this.at(x, y, -yaw + Math.PI), k = (a: number, b: number, c: number) => m.clone().multiply(T3(a, b, c)), w = { color: C('#6a4e33') }, cc = C(cloth), h = (i: number) => hash(Math.round(x * 7 + y * 13) + i)
    for (const u of [-1.15, 1.15]) { box(this.t, k(u, 0, 0.62), 0.09, 2.25, 0.09, w); box(this.t, k(u, 0, -0.75), 0.09, 2.65, 0.09, w) } box(this.t, k(0, 0.80, 0.25), 2.3, 0.05, 0.85, w, true); for (const u of [-0.9, 0.9]) box(this.t, k(u, 0, 0.25), 0.08, 0.8, 0.7, w)
    const cl = new THREE.PlaneGeometry(2.75, 1.85, 12, 8), p = cl.getAttribute('position'); for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i); p.setXYZ(i, u, 2.45 + v * 0.26 - 0.10 * (1 - (u / 1.3) ** 2) * (1 - (v / 0.95) ** 2) + 0.015 * Math.sin(u * 5 + v * 3), -v - 0.02) } cl.computeVertexNormals(); this.add(this.t, cl, m, { color: cc }); const under = cl.clone(); under.index!.array.reverse(); under.computeVertexNormals(); this.add(this.t, under, m, { color: tone(cc, 0.7) }); box(this.t, k(0, 2.02, 0.93), 2.75, 0.20, 0.012, { color: tone(cc, 0.92) }, true)
    const put = (a: number, c: number) => k(a, 0.85, c)
    if (goods === 'bread') { for (let i = 0; i < 26; i++) { const g = new THREE.TorusGeometry(0.078, 0.036, 7, 16); g.rotateX(Math.PI / 2); g.scale(1, 0.75, 1); this.add(this.t, g, put(-0.95 + (i % 9) * 0.235, 0.02 + Math.floor(i / 9) * 0.21).multiply(T3((h(i + 7) - 0.5) * 0.05, 0.03, (h(i + 8) - 0.5) * 0.04, h(i))), { color: tone(C('#6f4a2c'), 0.75 + 0.45 * h(i + 50)) }) } }
    else if (goods === 'fish') { for (let i = 0; i < 24; i++) { const g = new THREE.SphereGeometry(0.15, 9, 5); g.scale(1.5, 0.28, 0.42); this.add(this.t, g, put(-0.9 + (i % 8) * 0.25, 0.02 + Math.floor(i / 8) * 0.22).multiply(T3(0, 0.05, 0, 1.2 + h(i) * 0.5)), { color: tone(C('#8f979c'), 0.75 + 0.4 * h(i + 50)) }) } this.barrel(k(1.55, 0, 0.35)); this.barrel(k(1.62, 0, -0.4), 0.9) }
    else if (goods === 'pots') { for (let i = 0; i < 14; i++) { const s = 0.75 + 0.5 * h(i); this.ring(this.t, [0.06, 0.11, 0.12, 0.07, 0.08, 0.065], [0, 0.07, 0.15, 0.24, 0.28, 0.27], put(-0.95 + (i % 7) * 0.31, 0.08 + Math.floor(i / 7) * 0.34).multiply(T3(0, 0, 0, 0, s)), 12, { color: pick([C('#8d4a2c'), C('#a5643c'), C('#6d4a34'), C('#77704f')], h(i + 9)) }, true) } }
    else if (goods === 'cloth') { for (let i = 0; i < 9; i++) { const g = new THREE.CylinderGeometry(0.10, 0.10, 0.75, 12); g.rotateX(Math.PI / 2); this.add(this.t, g, put(-0.95 + i * 0.24, 0.24).multiply(T3(0, 0.10, 0)), { color: pick(['#7c2a22', '#8a7a4a', '#44553c', '#a88a58', '#5b3a2a', '#96322a'].map(C), h(i)) }) } for (const u of [-0.7, 0.1]) box(this.t, k(u, 1.35, 0.60), 0.6, 0.85, 0.015, { color: pick(['#8a2c24', '#9a7a34', '#4a5a3c'].map(C), h(u * 10 + 30)) }, true) }
    else if (goods === 'greens') { for (const [i, c] of ['#6f8048', '#b9a878', '#8c5a34', '#7a8a50'].entries()) this.basket(put(-0.85 + i * 0.57, 0.20), 0.24, C(c), i * 9); this.basket(k(-1.5, 0, 0.5), 0.33, C('#8a9a5a'), 77); this.sack(k(1.5, 0, 0.2)) }
    else { for (let i = 0; i < 5; i++) box(this.t, put(-0.9 + i * 0.42, 0.2).multiply(T3(0, 0.0, 0, h(i) * 0.3)), 0.42, 0.10 + 0.08 * h(i + 4), 0.62, { color: pick(['#6d4a30', '#8a6844', '#4f3826', '#a08a68'].map(C), h(i + 8)) }) ; for (const u of [-0.75, 0.0, 0.75]) box(this.t, k(u, 1.25, -0.72), 0.62, 0.95, 0.02, { color: pick(['#6d4a30', '#8f7350', '#5a4230'].map(C), h(u * 9 + 20)) }, true) }
    const c = Math.cos(yaw), s = Math.sin(yaw); for (const u of [-0.75, 0.75]) this.circles.push([x + c * u, y - s * u, 0.72])
  }
  override build(group: THREE.Group) { super.build(group); const m = this.mat.joinery; for (const [s, g] of [[this.panes, paneKit(false)], [this.shut, paneKit(true)], [this.doors, plankDoorKit()], [this.booths, boothKit()]] as const) for (const q of s.build(g, m)) group.add(q) }
}

/** How much open sky each square metre sees, worked out again where the houses are different. */
export function skyLight(city: City, roof: Int16Array, was: Uint8Array, x0: number, y0: number, x1: number, y1: number) {
  const n = city.n, out = was.slice(), T = city.terrain, D = 16, R = [1, 2, 3.2, 5, 7.5, 11, 16, 24, 36, 54], off = Array.from({ length: D }, (_, d) => R.map(r => [Math.round(Math.cos(d / D * 6.2832) * r), Math.round(Math.sin(d / D * 6.2832) * r)] as const)), i0 = Math.max(56, Math.floor(x0 - city.x0)), i1 = Math.min(n - 57, Math.floor(x1 - city.x0)), j0 = Math.max(56, Math.floor(y0 - city.y0)), j1 = Math.min(n - 57, Math.floor(y1 - city.y0)), w = i1 - i0 + 1, f = new Float32Array(w * (j1 - j0 + 1)).fill(-1)
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * n + i; if (roof[k] - T[k] > 100) continue; const g = T[k] + 20; let s = 0; for (const o of off) { let t = 0; for (let q = 0; q < R.length; q++) { const h = (roof[(j + o[q][1]) * n + i + o[q][0]] - g) / 100; if (h > t * R[q]) t = h / R[q] } s += 1 / (1 + t * t) } f[(j - j0) * w + i - i0] = s / D }
  // walls take the light of the street in front of them
  for (let p = 0; p < 3; p++) { const src = f.slice(); for (let j = 1; j < j1 - j0; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i; if (src[k] >= 0) continue; let s = 0, c = 0; for (const o of [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1]) if (src[k + o] >= 0) { s += src[k + o]; c++ } if (c) f[k] = s / c } }
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = f[(j - j0) * w + i - i0]; out[j * n + i] = v < 0 ? 255 : Math.round(v * 255) }
  return out
}
