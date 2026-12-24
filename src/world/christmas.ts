// Christmas in Gamla stan: the red market stalls and what they sell, lit spruces, the straw goat, garlands, wreaths and flames by the doors.
import * as THREE from 'three'
import { hash, type City } from '../core/data'
import { HAND } from '../core/device'
import { cityMaterial } from '../render/lighting'
import { Geo, Scatter, T3 } from './builder'
import { GOODS, SD, SW, type Plan, type Stall } from './christmas-plan'
import { fir, firGeo, firMaterial, Lights, rope } from './greenery'
import type { Materials } from './materials'

export interface DoorSpot { x: number; z: number; h: number; nx: number; nz: number; f: number; shop: boolean }
type V = [number, number, number]
const C = (h: string): V => { const c = new THREE.Color(h); return [c.r, c.g, c.b] }
const RED = C('#8a2419'), WOOD = C('#b08a5c'), DARK = C('#2b2522'), CREAM = C('#e9dfca'), SNOW: V = [0.80, 0.835, 0.885], GOLD = C('#d6a33a'), CRIMSON = C('#a81420'), STRAW = C('#d2ad5e')
/** Surface kinds: 0 matt, 1 painted boards, 2 glossy, 3 straw, 4 knitted, 5 candy stripes, 6 snow on a roof, above the lamps. */
interface Skin { c: V; k?: number; glow?: number }

/** Fewer corners on small round things, for phones. */
const thin = (n: number, r = 0) => HAND && r < 0.13 ? Math.max(5, Math.round(n * 0.62)) : n
/** Builds shapes in a local frame. Every vertex knows its surface, and how much light of its own (or of the stall's lamp) it has. */
class Model {
  readonly g = new Geo({ color: 3, aK: 4 }); m = new THREE.Matrix4(); private v = new THREE.Vector3(); private n3 = new THREE.Matrix3()
  private p(x: number, y: number, z: number): V { this.v.set(x, y, z).applyMatrix4(this.m); return [this.v.x, this.v.y, this.v.z] }
  /** A box centred on x, y, z with boards running along its height. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, s: Skin, ry = 0, rx = 0, rz = 0) {
    const q = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z), old = this.m; this.m = old.clone().multiply(q)
    const f = (a: V, b: V, c: V, e: V, u: number, v: number) => { const i0 = this.g.count; this.g.face([this.p(...a), this.p(...b), this.p(...c), this.p(...e)], { color: s.c, aK: [0, 0, s.k ?? 0, s.glow ?? 0] }); const k = this.g.att.aK.d; for (const [i, U, W] of [[0, 0, 0], [1, u, 0], [2, u, v], [3, 0, v]]) if (i0 + i < this.g.count) { k[(i0 + i) * 4] = U; k[(i0 + i) * 4 + 1] = W } }
    const X = w / 2, Y = h / 2, Z = d / 2
    f([-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z], w, h); f([X, -Y, -Z], [-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z], w, h); f([X, -Y, Z], [X, -Y, -Z], [X, Y, -Z], [X, Y, Z], d, h); f([-X, -Y, -Z], [-X, -Y, Z], [-X, Y, Z], [-X, Y, -Z], d, h); f([-X, Y, Z], [X, Y, Z], [X, Y, -Z], [-X, Y, -Z], w, d); f([-X, -Y, -Z], [X, -Y, -Z], [X, -Y, Z], [-X, -Y, Z], w, d)
    this.m = old
  }
  /** Any three.js geometry; its own texture coordinates become the pattern coordinates, scaled to metres. */
  add(geo: THREE.BufferGeometry, q: THREE.Matrix4, s: Skin, us = 1, vs = 1) {
    const M = this.m.clone().multiply(q), N = this.n3.getNormalMatrix(M), P = geo.getAttribute('position'), n = geo.getAttribute('normal'), t = geo.getAttribute('uv'), i0 = this.g.count, v = this.v
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P as THREE.BufferAttribute, i).applyMatrix4(M); const a = [v.x, v.y, v.z]; v.fromBufferAttribute(n as THREE.BufferAttribute, i).applyMatrix3(N).normalize(); this.g.vert(a, [v.x, v.y, v.z], { color: s.c, aK: [t ? t.getX(i) * us : 0, t ? t.getY(i) * vs : 0, s.k ?? 0, s.glow ?? 0] }) }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.g.idx.push(i0 + geo.index.getX(i)); else for (let i = 0; i < P.count; i++) this.g.idx.push(i0 + i)
  }
  cyl(r0: number, r1: number, h: number, x: number, y: number, z: number, s: Skin, seg = 10, rx = 0, rz = 0, ry = 0) { seg = thin(seg, Math.max(r0, r1)); this.add(new THREE.CylinderGeometry(r1, r0, h, seg), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z), s, 6.283 * Math.max(r0, r1), h) }
  ball(r: number, x: number, y: number, z: number, s: Skin, sy = 1, seg = 10) { seg = thin(seg, r); this.add(new THREE.SphereGeometry(r, seg, Math.max(5, seg * 0.7 | 0)), new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z), s, 6.283 * r, 3 * r) }
  tube(pts: V[], r: number, s: Skin, seg = 14, sides = 7) { seg = thin(seg, r * 2); sides = thin(sides, r * 2); const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); const g = new THREE.TubeGeometry(c, seg, r, sides), uv = g.getAttribute('uv'), l = c.getLength(); for (let i = 0; i < uv.count; i++) { const u = uv.getX(i); uv.setXY(i, uv.getY(i) * 6.283 * r, u * l) } this.add(g, new THREE.Matrix4(), s) }
  shape(sh: THREE.Shape, d: number, q: THREE.Matrix4, s: Skin) { this.add(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 5 }), q, s) }
}
const heart = (r: number) => { const s = new THREE.Shape(); s.moveTo(0, -r); s.bezierCurveTo(-r * 1.5, -r * 0.1, -r * 0.9, r * 1.1, 0, r * 0.45); s.bezierCurveTo(r * 0.9, r * 1.1, r * 1.5, -r * 0.1, 0, -r); return s }
const star = (r: number, n = 5, k = 0.42) => { const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI, q = i % 2 ? r * k : r; if (i) s.lineTo(Math.sin(a) * q, Math.cos(a) * q); else s.moveTo(0, q) } s.closePath(); return s }
const at = (x: number, y: number, z: number, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, rz)).setPosition(x, y, z)
/** A small straw goat, nose towards +x, about as tall as `s`. */
function smallGoat(m: Model, x: number, y: number, z: number, s: number, ry: number, glow: number) {
  const old = m.m; m.m = old.clone().multiply(at(x, y, z, ry)).multiply(new THREE.Matrix4().makeScale(s, s, s)); const st = { c: STRAW, k: 3, glow }, rd = { c: CRIMSON, glow }
  m.cyl(0.13, 0.13, 0.52, 0, 0.52, 0, st, 7, 0, Math.PI / 2); for (const a of [-0.2, 0.2]) for (const b of [-0.08, 0.08]) { m.cyl(0.04, 0.05, 0.44, a, 0.22, b, st, 5); m.cyl(0.052, 0.052, 0.05, a, 0.10, b, rd, 5) }
  m.cyl(0.08, 0.06, 0.34, 0.30, 0.72, 0, st, 6, 0, -0.5); m.cyl(0.07, 0.045, 0.24, 0.44, 0.86, 0, st, 6, 0, -1.9); m.cyl(0.14, 0.14, 0.06, 0, 0.52, 0, rd, 7, 0, Math.PI / 2); m.cyl(0.085, 0.085, 0.05, 0.27, 0.66, 0, rd, 6, 0, -0.5)
  for (const b of [-1, 1]) m.tube([[0.38, 0.92, 0.03 * b], [0.30, 1.10, 0.07 * b], [0.12, 1.12, 0.10 * b], [0.04, 0.98, 0.10 * b]], 0.022, st, 6, 4); m.m = old
}

const RIDGE = 2.98, EAVE = 2.14, REACH = SD / 2 + 0.42
/** The big straw goat: bundles of straw tied with red ribbons, nose towards +x. */
function bigGoat(m: Model) {
  const st = { c: STRAW, k: 3 }, rd = { c: CRIMSON, k: 0 }, band = (x: number, y: number, z: number, r: number, rz = 0, w = 0.10) => m.cyl(r, r, w, x, y, z, rd, 18, 0, rz)
  m.tube([[-0.86, 1.36, 0], [-0.5, 1.33, 0], [0.1, 1.34, 0], [0.62, 1.42, 0]], 0.37, st, 12, 16); m.ball(0.36, -0.88, 1.36, 0, st, 1, 14); m.ball(0.37, 0.64, 1.42, 0, st, 1, 14)
  for (const x of [-0.62, 0.48]) for (const z of [-0.24, 0.24]) { m.tube([[x, 1.35, z * 0.9], [x - 0.03, 0.8, z], [x, 0.02, z * 1.12]], 0.125, st, 8, 10); band(x - 0.01, 0.36, z * 1.07, 0.142); band(x - 0.03, 0.82, z, 0.142) }
  for (const x of [-0.55, 0.0, 0.42]) band(x, 1.35 + (x > 0.3 ? 0.03 : 0), 0, 0.392, Math.PI / 2, 0.12)
  m.tube([[0.58, 1.5, 0], [0.84, 1.86, 0], [1.0, 2.2, 0]], 0.215, st, 8, 12); band(0.80, 1.80, 0, 0.235, -0.58); band(0.93, 2.06, 0, 0.228, -0.5)
  m.tube([[0.90, 2.24, 0], [1.14, 2.26, 0], [1.42, 2.10, 0]], 0.155, st, 8, 12); m.ball(0.155, 1.42, 2.10, 0, st, 1, 10); band(1.28, 2.18, 0, 0.170, -1.05, 0.07)
  for (const z of [-1, 1]) { m.tube([[1.02, 2.34, 0.08 * z], [0.94, 2.78, 0.17 * z], [0.55, 3.02, 0.27 * z], [0.14, 2.86, 0.33 * z], [0.03, 2.50, 0.34 * z], [0.20, 2.30, 0.34 * z]], 0.070, st, 26, 9); for (const [x, y, w, r] of [[0.95, 2.74, 0.165, 0.2], [0.56, 3.01, 0.268, 1.5], [0.10, 2.80, 0.334, -0.4]]) m.cyl(0.084, 0.084, 0.07, x, y, w * z, rd, 9, 0, r); m.ball(0.035, 1.24, 2.30, 0.125 * z, { c: C('#1a1410'), k: 2 }); m.tube([[1.0, 2.30, 0.12 * z], [0.96, 2.30, 0.27 * z], [0.90, 2.20, 0.36 * z]], 0.045, st, 5, 6) }
  for (let i = 0; i < 7; i++) m.tube([[1.40, 2.0, (i - 3) * 0.02], [1.37, 1.86, (i - 3) * 0.028], [1.30 + i % 3 * 0.02, 1.66 + i % 2 * 0.05, (i - 3) * 0.034]], 0.018, st, 4, 4)
  for (let i = 0; i < 9; i++) m.tube([[-1.16, 1.50, (i - 4) * 0.015], [-1.36, 1.66 + (i % 3) * 0.04, (i - 4) * 0.03], [-1.52 - (i % 2) * 0.06, 1.50 + (i % 3) * 0.06, (i - 4) * 0.05]], 0.020, st, 4, 4)
}

/** What lies on the counter (y = 0.95, z towards the customer), what hangs from the beam and what fills the shelves behind. */
function goods(m: Model, kind: number, seed: number) {
  let s = seed * 211 + 7; const R = () => hash(s++), pick = <T,>(a: T[]) => a[Math.floor(R() * a.length)], top = 0.955, G = 0.62, B = 0.72, F = SD / 2 + 0.10
  const row = (n: number, f: (x: number, i: number) => void, w = 2.3) => { for (let i = 0; i < n; i++) f(-w / 2 + (i + 0.5) / n * w, i) }, hang = (n: number, y: number, f: (x: number, y: number, i: number) => void) => row(n, (x, i) => { const l = 0.10 + R() * 0.16; m.box(0.006, l, 0.006, x, y - l / 2, SD / 2 - 0.12, { c: CRIMSON, glow: G }); f(x, y - l, i) })
  const shelves = [1.02, 1.42, 1.82], crate = (x: number, z: number, w: number, d: number, h = 0.10) => { m.box(w, h, d, x, top + h / 2, z, { c: WOOD, k: 1, glow: 0.42 }) }
  const cookie = C('#8a4a1e'), icing = C('#fbf4e6')
  if (kind === 0) { // ginger biscuits
    hang(7, 2.02, (x, y) => { const r = 0.085 + R() * 0.03; m.shape(heart(r), 0.018, at(x, y - r * 0.8, SD / 2 - 0.13, (R() - 0.5) * 0.5), { c: cookie, glow: G }); m.shape(heart(r * 0.72), 0.004, at(x, y - r * 0.8, SD / 2 - 0.13 + 0.018), { c: icing, glow: G }); m.shape(heart(r * 0.58), 0.004, at(x, y - r * 0.8, SD / 2 - 0.13 + 0.020), { c: cookie, glow: G }) })
    row(5, x => { crate(x, F - 0.05, 0.40, 0.38, 0.07); for (let i = 0; i < 9; i++) m.cyl(0.042, 0.042, 0.016 + R() * 0.05, x - 0.13 + i % 3 * 0.13, top + 0.09, F - 0.17 + (i / 3 | 0) * 0.12, { c: pick([cookie, C('#a05e2a'), C('#74401c')]), glow: G }, 8) })
    for (const y of shelves) row(6, x => m.cyl(0.10, 0.10, 0.24, x, y + 0.12, -SD / 2 + 0.24, { c: pick([CRIMSON, C('#1f4b34'), GOLD]), k: 2, glow: B }, 12))
  } else if (kind === 1) { // sweets
    const sweet = ['#d8334a', '#f0b429', '#3f9b5c', '#e96f9a', '#f4e9d2', '#6d3b8c', '#e8722c'].map(C)
    hang(9, 2.02, (x, y, i) => { m.tube([[x, y - 0.30, SD / 2 - 0.12], [x, y - 0.06, SD / 2 - 0.12], [x + 0.03, y, SD / 2 - 0.12], [x + 0.075, y - 0.02, SD / 2 - 0.12], [x + 0.08, y - 0.07, SD / 2 - 0.12]], 0.014, { c: i % 2 ? CRIMSON : CREAM, k: 5, glow: G }, 10, 6) })
    row(7, (x, i) => { m.cyl(0.115, 0.115, 0.25, x, top + 0.125, F - 0.17, { c: sweet[i % 7], k: 2, glow: G }, 12); m.cyl(0.10, 0.10, 0.04, x, top + 0.27, F - 0.17, { c: C('#c8ccd0'), k: 2, glow: G }, 12) }); row(8, (x, i) => { for (let q = 0; q < 6; q++) m.ball(0.030, x - 0.06 + q % 3 * 0.06, top + 0.03, F + 0.03 + (q / 3 | 0) * 0.055, { c: sweet[(i * 3 + q) % 7], k: 2, glow: G }, 1, 7) })
    for (const y of shelves) row(8, (x, i) => m.cyl(0.085, 0.085, 0.24, x, y + 0.12, -SD / 2 + 0.24, { c: sweet[(i * 3 + (y * 10 | 0)) % 7], k: 2, glow: B }, 10))
  } else if (kind === 2) { // hot spiced wine
    const cu = C('#b5652f'); m.cyl(0.21, 0.19, 0.40, -0.72, top + 0.20, F - 0.16, { c: cu, k: 2, glow: G }, 18); m.ball(0.19, -0.72, top + 0.40, F - 0.16, { c: cu, k: 2, glow: G }, 0.5, 14); m.ball(0.035, -0.72, top + 0.52, F - 0.16, { c: DARK, k: 2, glow: G }); m.cyl(0.018, 0.018, 0.12, -0.72, top + 0.10, F + 0.07, { c: GOLD, k: 2, glow: G }, 7, Math.PI / 2)
    for (let i = 0; i < 12; i++) { const x = -0.30 + i % 6 * 0.12, z = F - 0.14 + (i / 6 | 0) * 0.14; m.cyl(0.030, 0.042, 0.10, x, top + 0.05, z, { c: CREAM, glow: G }, 9); m.cyl(0.037, 0.037, 0.004, x, top + 0.088, z, { c: C('#5a0f18'), k: 2, glow: G }, 9) }
    for (const x of [0.58, 0.95]) { m.cyl(0.09, 0.14, 0.09, x, top + 0.045, F - 0.10, { c: CREAM, k: 2, glow: G }, 14); for (let i = 0; i < 7; i++) m.ball(0.042, x + Math.cos(i * 2.4) * 0.07 * (i ? 1 : 0), top + 0.11 + (i ? 0 : 0.03), F - 0.10 + Math.sin(i * 2.4) * 0.07 * (i ? 1 : 0), { c: x < 0.7 ? C('#e07a1c') : C('#c9a27a'), glow: G }, 1, 7) }
    for (const y of shelves) row(9, x => { m.cyl(0.045, 0.045, 0.20, x, y + 0.10, -SD / 2 + 0.24, { c: pick([C('#3b0d14'), C('#1d3a26'), C('#4a1a10')]), k: 2, glow: B }, 9); m.cyl(0.018, 0.018, 0.09, x, y + 0.245, -SD / 2 + 0.24, { c: GOLD, k: 2, glow: B }, 7) }); hang(5, 2.02, (x, y) => { m.ball(0.05, x, y - 0.05, SD / 2 - 0.12, { c: C('#e07a1c'), glow: G }, 1, 9); m.box(0.105, 0.012, 0.012, x, y - 0.05, SD / 2 - 0.12, { c: CRIMSON, glow: G }) })
  } else if (kind === 3) { // candles
    const wax = [CREAM, CRIMSON, C('#1f4b34'), C('#e8d3a0'), C('#f3efe6')]; row(13, (x, i) => { const h = 0.10 + R() * 0.24, r = 0.028 + R() * 0.022; m.cyl(r, r, h, x, top + h / 2, F - 0.20 + (i % 3) * 0.12, { c: wax[i % 5], glow: i % 3 === 1 ? 0.95 : G }, 9); if (i % 3 === 1) m.ball(0.012, x, top + h + 0.03, F - 0.20 + (i % 3) * 0.12, { c: C('#ffb050'), glow: 9 }, 2, 6) })
    for (const y of shelves) row(12, () => { const h = 0.14 + R() * 0.16; m.cyl(0.03, 0.03, h, -1.1 + R() * 2.2, y + h / 2, -SD / 2 + 0.17 + R() * 0.14, { c: pick(wax), glow: B }, 7) }); hang(6, 2.02, (x, y) => { for (const k of [-0.022, 0.022]) m.cyl(0.012, 0.016, 0.24, x + k, y - 0.12, SD / 2 - 0.12, { c: pick([CREAM, CRIMSON]), glow: G }, 7) })
  } else if (kind === 4) { // mittens, hats and jumpers
    const wool = ['#a81420', '#e9dfca', '#23456b', '#2f5b43', '#5d646c', '#c58a3a', '#7d2233'].map(C); hang(8, 2.0, (x, y, i) => { const c = wool[i % 7]; for (const k of [-1, 1]) { m.ball(0.045, x + k * 0.05, y - 0.13, SD / 2 - 0.12, { c, k: 4, glow: G }, 1.5, 9); m.ball(0.018, x + k * 0.092, y - 0.115, SD / 2 - 0.12, { c, k: 4, glow: G }, 1.7, 6); m.cyl(0.035, 0.038, 0.05, x + k * 0.05, y - 0.05, SD / 2 - 0.12, { c: wool[(i + 3) % 7], k: 4, glow: G }, 9) } })
    row(6, x => { const n = 2 + Math.floor(R() * 4); for (let i = 0; i < n; i++) m.box(0.32, 0.045, 0.28, x + (R() - 0.5) * 0.02, top + 0.024 + i * 0.047, F - 0.08, { c: pick(wool), k: 4, glow: G }, (R() - 0.5) * 0.1) }); for (const y of shelves) row(7, x => { if (R() < 0.5) m.ball(0.10, x, y + 0.07, -SD / 2 + 0.25, { c: pick(wool), k: 4, glow: B }, 1.1, 10); else for (let i = 0; i < 4; i++) m.box(0.27, 0.05, 0.24, x, y + 0.026 + i * 0.053, -SD / 2 + 0.24, { c: pick(wool), k: 4, glow: B }) })
  } else if (kind === 5) { // straw goats and stars
    row(6, x => smallGoat(m, x, top, F - 0.12 + R() * 0.1, 0.20 + R() * 0.12, (R() - 0.5) * 1.6 + (R() < 0.5 ? 0 : Math.PI), G)); for (const y of shelves) row(5, x => smallGoat(m, x, y, -SD / 2 + 0.24, 0.20 + R() * 0.05, (R() - 0.5) * 1.4, B))
    hang(7, 2.02, (x, y) => { const r = 0.09 + R() * 0.03; for (let i = 0; i < 4; i++) m.box(r * 2, 0.010, 0.006, x, y - r, SD / 2 - 0.12, { c: STRAW, k: 3, glow: 0.8 }, 0, 0, i * Math.PI / 4); m.ball(0.014, x, y - r, SD / 2 - 0.115, { c: CRIMSON, glow: G }, 1, 6) })
  } else if (kind === 6) { // sausages and cheese
    const saus = ['#6d2a1c', '#8a3a24', '#54201a'].map(C); hang(8, 2.04, (x, y) => { const c = pick(saus), l = 0.20 + R() * 0.12; m.tube([[x - 0.055, y, SD / 2 - 0.12], [x - 0.065, y - l * 0.6, SD / 2 - 0.12], [x, y - l, SD / 2 - 0.12], [x + 0.065, y - l * 0.6, SD / 2 - 0.12], [x + 0.055, y, SD / 2 - 0.12]], 0.021, { c, k: 2, glow: G }, 12, 7) })
    row(4, x => { const r = 0.13 + R() * 0.05; m.cyl(r, r, 0.10, x, top + 0.05, F - 0.12, { c: pick([C('#e3b54a'), C('#d99a2e'), C('#f0d9a0')]), glow: G }, 18) }); row(5, x => { for (let i = 0; i < 4; i++) m.cyl(0.024, 0.024, 0.26, x, top + 0.024 + (i > 2 ? 0.04 : 0), F + 0.04 + (i % 3 - 1) * 0.05, { c: pick(saus), k: 2, glow: G }, 7, 0, Math.PI / 2) }); for (const y of shelves) row(6, x => { const r = 0.12; m.cyl(r, r, 0.12, x, y + 0.06, -SD / 2 + 0.24, { c: pick([C('#e3b54a'), C('#c98a2a'), CRIMSON]), glow: B }, 14) })
  } else { // baubles and paper stars
    const col = [CRIMSON, GOLD, C('#c9cfd6'), C('#1f5a3c'), C('#7a1030')]; hang(5, 2.02, (x, y, i) => { if (i % 2) m.ball(0.055, x, y - 0.05, SD / 2 - 0.12, { c: col[i % 5], k: 2, glow: G }, 1, 12); else { const r = 0.17; m.shape(star(r, 7, 0.46), 0.03, at(x, y - r, SD / 2 - 0.14), { c: i % 4 ? C('#e8442a') : C('#ffd9a0'), glow: 1.7 }) } })
    row(5, x => { crate(x, F - 0.06, 0.40, 0.38); const c = pick(col); for (let i = 0; i < 9; i++) m.ball(0.052, x - 0.12 + i % 3 * 0.12, top + 0.12, F - 0.18 + (i / 3 | 0) * 0.12, { c: R() < 0.75 ? c : pick(col), k: 2, glow: G }, 1, 9) }); for (const y of shelves) row(9, x => m.ball(0.075, x, y + 0.075, -SD / 2 + 0.24, { c: pick(col), k: 2, glow: B }, 1, 10))
  }
}

function stall(m: Model, s: Stall, i: number) {
  const red = { c: RED, k: 1 }, wood = (glow: number): Skin => ({ c: WOOD, k: 1, glow }), W = SW, X = W / 2, Z = SD / 2, trim = { c: CREAM, k: 0 }
  m.box(W, 0.12, SD, 0, 0.03, 0, { c: DARK, k: 1 }); m.box(W, 0.84, 0.05, 0, 0.50, Z - 0.025, red); m.box(W + 0.12, 0.045, 0.56, 0, 0.93, Z + 0.02, wood(0.30)); m.box(W + 0.02, 0.07, 0.03, 0, 0.87, Z + 0.015, { ...trim, glow: 0.05 })
  m.box(W, 2.10, 0.05, 0, 1.12, -Z + 0.025, red); m.box(W - 0.08, 1.9, 0.02, 0, 1.12, -Z + 0.062, wood(0.62)); for (const y of [1.0, 1.4, 1.8]) m.box(W - 0.1, 0.025, 0.30, 0, y, -Z + 0.22, wood(0.55))
  const gable = new THREE.Shape(); gable.moveTo(-Z, 0); gable.lineTo(Z, 0); gable.lineTo(Z, EAVE + 0.03); gable.lineTo(0, RIDGE - 0.12); gable.lineTo(-Z, EAVE + 0.03); gable.closePath()
  for (const q of [-1, 1]) { m.shape(gable, 0.05, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(q * X + (q > 0 ? 0 : 0.05), 0.07, 0), red); m.box(0.012, 1.95, SD - 0.12, q * (X - 0.056), 1.12, 0, wood(0.38)); m.box(0.10, 2.12, 0.10, q * (X - 0.02), 1.12, Z - 0.02, trim); m.box(0.08, 2.12, 0.08, q * (X - 0.02), 1.12, -Z + 0.02, trim) }
  m.box(W + 0.04, 0.20, 0.06, 0, 2.10, Z, red); m.box(W + 0.06, 0.035, 0.075, 0, 1.99, Z, { ...trim, glow: 0.12 })
  // the roof, and the snow lying on it
  const a = Math.atan2(RIDGE - EAVE, REACH), L = Math.hypot(RIDGE - EAVE, REACH); for (const q of [-1, 1]) { m.box(W + 0.44, 0.045, L, 0, (RIDGE + EAVE) / 2 - 0.02, q * REACH / 2, { c: DARK, k: 1, glow: 0.02 }, 0, q * a); m.box(W - 0.06, 0.01, L * 0.8, 0, (RIDGE + EAVE) / 2 - 0.05, q * REACH * 0.42, wood(0.30), 0, q * a); for (const x of [-1, 1]) m.box(0.035, 0.14, L + 0.02, x * (X + 0.22), (RIDGE + EAVE) / 2 - 0.02, q * REACH / 2, trim, 0, q * a) }
  const nx = 18, nz = 16, ids: number[] = [], y0 = (z: number) => RIDGE + 0.01 - (RIDGE - EAVE) / REACH * Math.sqrt(z * z + 0.012), P = (u: number, v: number): V => { const x = (u * 2 - 1) * (X + 0.24), z = (v * 2 - 1) * (REACH + 0.05), e = Math.min(1, Math.min(u, 1 - u) * 11), f = Math.min(1, Math.min(v, 1 - v) * 9), k = Math.sqrt(1 - (1 - e) ** 2) * Math.sqrt(1 - (1 - f) ** 2), n = 0.5 + 0.28 * Math.sin(x * 2.3 + i * 1.7 + z) + 0.22 * Math.sin(x * 5.1 - z * 2.6 + i); return [x, y0(z) + 0.015 + k * (0.085 + 0.085 * n) - (1 - f) * 0.05 * n, z] }
  for (let b = 0; b <= nz; b++) for (let c = 0; c <= nx; c++) { const u = c / nx, v = b / nz, p = P(u, v), d = 0.004, px = P(Math.min(1, u + d), v), nxp = P(Math.max(0, u - d), v), pz = P(u, Math.min(1, v + d)), nzp = P(u, Math.max(0, v - d)), n = new THREE.Vector3(pz[0] - nzp[0], pz[1] - nzp[1], pz[2] - nzp[2]).cross(new THREE.Vector3(px[0] - nxp[0], px[1] - nxp[1], px[2] - nxp[2])).normalize(); const w = new THREE.Vector3(...p).applyMatrix4(m.m), r = n.transformDirection(m.m); ids.push(m.g.vert([w.x, w.y, w.z], [r.x, r.y, r.z], { color: SNOW, aK: [0, 0, 6, 0] })) }
  for (let b = 0; b < nz; b++) for (let c = 0; c < nx; c++) { const o = b * (nx + 1) + c; m.g.quad(ids[o], ids[o + nx + 1], ids[o + nx + 2], ids[o + 1]) }
  m.box(1.88, 0.33, 0.03, 0, 2.275, REACH + 0.068, { c: WOOD, k: 1, glow: 0.02 }, 0, 0.10); m.ball(0.055, 0, 2.02, 0.05, { c: C('#ffd9a0'), glow: 7 }); m.box(0.01, 0.6, 0.01, 0, 2.35, 0.05, { c: DARK, glow: 0.1 }); goods(m, s.goods, i + 3)
}

/** Painted signs, one strip per kind of goods. */
function signTexture() {
  const c = document.createElement('canvas'), n = GOODS.length; c.width = 1024; c.height = n * 160; const x = c.getContext('2d')!; x.textAlign = 'center'; x.textBaseline = 'middle'
  GOODS.forEach((g, i) => { const y = i * 160; x.fillStyle = '#efe6d2'; x.fillRect(0, y, 1024, 160); x.strokeStyle = '#8a2419'; x.lineWidth = 7; x.strokeRect(15, y + 15, 994, 130); x.fillStyle = '#7c1f16'; x.font = '112px "Libre Caslon Display", Georgia, serif'; x.fillText(g, 512, y + 84); for (const q of [-1, 1]) { const w = x.measureText(g).width / 2 + 62, X = 512 + q * w; x.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, r = k % 2 ? 9 : 23; x.lineTo(X + Math.sin(a) * r, y + 80 - Math.cos(a) * r) } x.fill() } })
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}

export async function buildChristmas(city: City, mat: Materials, plan: Plan, doors: DoorSpot[], px: { value: number }) {
  const group = new THREE.Group(), ranged: THREE.Object3D[] = [], lights = new Lights(), firM = firMaterial(), put = (g: THREE.BufferGeometry | null, m: THREE.Material, cast = true) => { if (!g) return; const q = new THREE.Mesh(g, m); q.castShadow = cast; q.receiveShadow = true; q.matrixAutoUpdate = false; group.add(q); return q }
  const near = (q: THREE.Mesh | undefined, x: number, y: number, range: number) => { if (q) { q.userData = { range, cx: x, cz: -y }; ranged.push(q) } }
  const wares = cityMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }), {
    key: 'wares', vertPars: 'attribute vec4 aK; varying vec4 vK;', vert: 'vK=aK;', fragPars: 'varying vec4 vK; float gKr=0.86;',
    color: /* glsl */`{ int k=int(vK.z+0.5); vec3 c=diffuseColor.rgb; float dist=length(vW-cameraPosition), nr=smoothstep(26.0,5.0,dist); vec4 n=texture2D(uNoise,vK.xy*vec2(0.9,0.16)+0.17);
      if(k==1){ float b=vK.x/0.135, f=abs(fract(b)-0.5), aa=fwidth(b); float seam=smoothstep(0.47-aa,0.5,f)*nr; c*=mix(0.84,1.10,mix(0.5,hash21(vec2(floor(b),3.7)),nr))*(1.0-seam*0.62)*mix(0.84,1.10,n.r); }
      else if(k==2){ gKr=0.22; }
      else if(k==3){ float s=texture2D(uNoise,vec2(vK.x*2.6,vK.y*0.10)).g, q=texture2D(uNoise,vec2(vK.x*8.0+0.3,vK.y*0.21)).r; c*=mix(0.62,1.28,mix(0.5,s*0.55+q*0.45,smoothstep(40.0,8.0,dist))); gKr=0.7; }
      else if(k==4){ c*=1.0+0.16*sin(vK.x*420.0)*sin(vK.y*360.0)*smoothstep(4.0,1.2,dist); gKr=0.96; }
      else if(k==5){ float a=vK.x*18.0+vK.y*16.0, w=fwidth(a)*0.7; c=mix(vec3(0.60,0.015,0.03),vec3(0.86,0.83,0.80),smoothstep(0.5-w,0.5+w,abs(fract(a)-0.5)*2.0)); gKr=0.25; }
      else if(k==6) gLampK=0.30;
      diffuseColor.rgb=c; }`,
    rough: 'roughnessFactor=gKr;', snow: 'snowTop(0.55,0.82)*step(vK.w,0.01)', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*vK.w*vec3(1.0,0.66,0.36)*mix(0.42,1.0,uLamp)*1.7;',
  })
  await document.fonts.load('112px "Libre Caslon Display"', 'Pepparkakor').catch(() => null)

  // ---- stalls, by square
  const signs = new Geo({ uv: 2 }), green = new Map<string, ReturnType<typeof firGeo>>(), leafy = (x: number, y: number) => { const k = Math.floor(x / 90) + ',' + Math.floor(y / 90); let g = green.get(k); if (!g) green.set(k, g = firGeo()); return g }
  for (const part of [(s: Stall) => s.y > -100, (s: Stall) => s.y <= -100]) {
    // Cull each row separately, especially when looking away from the market lane.
    const rows = new Map<number, Model>()
    plan.stalls.filter(part).forEach((s, i) => {
      if (!rows.has(s.yaw)) rows.set(s.yaw, new Model())
      const m = rows.get(s.yaw)!
      const g = Math.min(...[-1, 0, 1].map(u => city.ground(s.x + Math.cos(s.yaw) * u, s.y - Math.sin(s.yaw) * u))) + 0.02, M = m.m = T3(s.x, g, -s.y, Math.PI - s.yaw); stall(m, s, i)
      const w = (x: number, y: number, z: number): V => { const v = new THREE.Vector3(x, y, z).applyMatrix4(M); return [v.x, v.y, v.z] }, n = new THREE.Vector3(0, 0.12, 1).transformDirection(M).toArray(), v0 = 1 - (s.goods + 1) / GOODS.length, v1 = 1 - s.goods / GOODS.length, z = REACH + 0.075
      const q = [[-0.92, 2.13, z, 0, v0], [0.92, 2.13, z, 1, v0], [0.92, 2.42, z + 0.03, 1, v1], [-0.92, 2.42, z + 0.03, 0, v1]].map(([a, b, c, e, f]) => signs.vert(w(a, b, c), n, { uv: [e, f] })); signs.quad(q[0], q[1], q[2], q[3])
      const e = (u: number): V => w((u - 0.5) * (SW + 0.4), EAVE - 0.07 - 0.08 * Math.sin(u * Math.PI * 3) ** 2, REACH + 0.03); rope(leafy(s.x, s.y), e, SW + 0.4, 0.085, i); for (let k = 0; k <= 15; k++) { const [x, y, d] = e((k + 0.5) / 16); lights.add(x, y - 0.03, d, 0.035, 0, 0.4 + 0.5 * hash(k + i * 20)) }
      lights.add(...w(0, 2.02, 0.05), 0.42, 2, 0.8)
    })
    for (const row of rows.values()) put(row.g.build(), wares)
  }
  // ---- barrels to stand around with something hot
  { const m = new Model(); for (const [x, y] of plan.barrels) { m.m = T3(x, city.ground(x, y), -y, x); m.cyl(0.24, 0.30, 0.5, 0, 0.25, 0, { c: C('#6b4526'), k: 1, glow: 0.011 }, 16); m.cyl(0.30, 0.24, 0.5, 0, 0.75, 0, { c: C('#6b4526'), k: 1, glow: 0.011 }, 16); for (const [h, r] of [[0.16, 0.283], [0.44, 0.305], [0.60, 0.305], [0.86, 0.283]]) m.cyl(r, r, 0.045, 0, h, 0, { c: DARK, k: 2, glow: 0.011 }, 16); m.cyl(0.36, 0.36, 0.035, 0, 1.015, 0, { c: WOOD, k: 1, glow: 0.05 }, 20); m.cyl(0.06, 0.07, 0.10, 0.05, 1.08, 0.03, { c: C('#8a2419'), k: 2, glow: 0.8 }, 10); const p = new THREE.Vector3(0.05, 1.14, 0.03).applyMatrix4(m.m); lights.add(p.x, p.y, p.z, 0.07, 1); for (const a of [1.7, 3.6, 5.2]) m.cyl(0.028, 0.040, 0.095, Math.cos(a) * 0.22, 1.08, Math.sin(a) * 0.22, { c: CREAM, glow: 0.12 }, 9) } put(m.g.build(), wares) }
  put(signs.build(), new THREE.MeshStandardMaterial(), false); { const q = group.children[group.children.length - 1] as THREE.Mesh, t = signTexture(); q.material = cityMaterial(new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), { key: 'sign', snow: false, emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.0,0.66,0.36)*0.55*uLamp;' }) }

  // ---- the straw goat
  { const m = new Model(), { x, y, yaw } = plan.goat, g = city.ground(x, y); m.m = T3(x, g, -y, Math.PI / 2 - yaw); bigGoat(m); put(m.g.build(), wares) }

  // ---- spruces with lights
  const deco = new Model(), stem = new Geo({}), trunk = (x: number, y: number, z: number, H: number) => { const q = new THREE.CylinderGeometry(H * 0.006, H * 0.018, H * 0.95, 9); q.translate(x, y + H * 0.46, z); const p = q.getAttribute('position'), n = q.getAttribute('normal'), i0 = stem.count; for (let i = 0; i < p.count; i++) stem.vert([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], {}); for (const i of q.index!.array) stem.idx.push(i0 + i) }
  for (const f of plan.firs) {
    const big = f.h > 20, g = firGeo(), y = city.ground(f.x, f.y), on = fir(g, f.x, y, -f.y, f.h, f.r, f.seed, big ? 2.1 : 1.15), n = big ? 1500 : Math.round(f.h * 48); near(put(g.build(), firM), f.x, f.y, big ? 900 : 260); trunk(f.x, y, -f.y, f.h)
    for (let i = 0; i < n; i++) { const t = 0.07 + 0.90 * (1 - Math.sqrt(1 - (i + 0.5) / n * 0.985)), [a, b, c] = on(t, i * 2.39996, 0.90 + hash(i + f.seed) * 0.10); lights.add(a, b + 0.04, c, big ? 0.17 : 0.078, 0, 0.62) }
    if (!big) for (let i = 0, k = Math.round(f.h * 9); i < k; i++) { const t = 0.08 + 0.80 * (1 - Math.sqrt(1 - (i + 0.5) / k)), [a, b, c] = on(t, i * 2.39996 + 1.3, 0.93); deco.ball(0.055 + hash(i * 3) * 0.035, a, b - 0.10, c, { c: [CRIMSON, CRIMSON, GOLD, C('#c9cfd6')][i % 4], k: 2, glow: 0.02 }, 1, 9) }
    const r = big ? 1.0 : 0.36, ty = y + f.h * 1.02 + r * 0.55; for (const ry of [0, Math.PI / 2]) deco.shape(star(r), 0.05 * r / 0.36, new THREE.Matrix4().makeRotationY(ry + 0.6).setPosition(f.x, ty, -f.y), { c: C('#ffd58a'), glow: 2.6 }); lights.add(f.x, ty, -f.y, r * 3.2, 2, 0.8)
    // a ring of spruce twigs hides the foot
    { const F = leafy(f.x, f.y), R = big ? 2.6 : 0.95; rope(F, u => [f.x + Math.cos(u * 6.283) * R, y + 0.10, -f.y + Math.sin(u * 6.283) * R], 6.283 * R, 0.20, f.seed) }
  }
  put(deco.g.build(), wares); put(stem.build(), mat.bark)

  // ---- garlands over the streets, each with a star or a heart of lights in the middle
  const wire = new Geo({ part: 1 })
  for (const s of plan.spans) {
    const L = Math.hypot(s.x1 - s.x0, s.y1 - s.y0), sag = 0.10 * L, e = (u: number): V => [s.x0 + (s.x1 - s.x0) * u, s.z - sag * (1 - (2 * u - 1) ** 2), -(s.y0 + (s.y1 - s.y0) * u)]; rope(leafy(s.x0, s.y0), e, L, 0.125, s.seed + 100)
    const n = Math.round(L / 0.24); for (let i = 0; i < n; i++) { const [x, y, z] = e((i + 0.5) / n); lights.add(x, y - 0.06 + 0.10 * hash(i + s.seed), z, 0.060, 0, 0.45 + 0.4 * hash(i * 7 + s.seed)) }
    const [mx, my, mz] = e(0.5), ux = (s.x1 - s.x0) / L, uz = -(s.y1 - s.y0) / L, sh = s.seed % 3 === 1 ? heart(0.44) : star(0.52, 5, 0.45), pts = sh.getSpacedPoints(s.seed % 3 === 1 ? 26 : 30); pts.forEach((p, i) => { lights.add(mx + ux * p.x, my - 0.72 + p.y, mz + uz * p.x, 0.055, 0, s.seed % 3 === 1 ? 0.12 : 0.75); const q = pts[(i + 1) % pts.length], a: V = [mx + ux * p.x, my - 0.72 + p.y, mz + uz * p.x], b: V = [mx + ux * q.x, my - 0.72 + q.y, mz + uz * q.x], w = 0.012; wire.face([[a[0], a[1] - w, a[2]], [b[0], b[1] - w, b[2]], [b[0], b[1] + w, b[2]], [a[0], a[1] + w, a[2]]], { part: [0] }); wire.face([[b[0], b[1] - w, b[2]], [a[0], a[1] - w, a[2]], [a[0], a[1] + w, a[2]], [b[0], b[1] + w, b[2]]], { part: [0] }) })
  }
  put(wire.build(), mat.iron, false); for (const [k, g] of green) { const [i, j] = k.split(',').map(Number); near(put(g.build(), firM, false), i * 90 + 45, j * 90 + 45, 150) }

  // ---- wreaths on the doors, small spruces and flames beside the shops
  const ring = firGeo(); for (let i = 0; i < 2; i++) rope(ring, u => [Math.cos(u * 6.283 + i) * 0.185, Math.sin(u * 6.283 + i) * 0.185, 0.03 + i * 0.02], 1.16, 0.075, 7 + i)
  const bow = new Model(); for (const q of [-1, 1]) { bow.ball(0.045, q * 0.055, -0.19, 0.09, { c: CRIMSON }, 0.7, 8); bow.box(0.032, 0.17, 0.008, q * 0.035, -0.29, 0.09, { c: CRIMSON }, 0, 0, q * 0.28) } bow.ball(0.022, 0, -0.19, 0.105, { c: CRIMSON }, 1, 7); for (let i = 0; i < 7; i++) bow.ball(0.014, Math.cos(i * 0.9 + 0.4) * 0.19, Math.sin(i * 0.9 + 0.4) * 0.19, 0.10, { c: C('#c01a20'), k: 2 }, 1, 6)
  const small = firGeo(), hold = fir(small, 0, 0.18, 0, 1.45, 0.42, 77, 0.62), pot = new Model(); pot.cyl(0.13, 0.17, 0.24, 0, 0.12, 0, { c: C('#8a2419') }, 12); const can = new Model(); can.cyl(0.085, 0.095, 0.07, 0, 0.035, 0, { c: C('#8d9298'), k: 2, glow: 0.02 }, 14)
  const rings = new Scatter(90, {}), bows = new Scatter(90, {}), pots = new Scatter(90, {}), trees = new Scatter(90, {}), cans = new Scatter(90, {})
  doors.forEach((d, i) => {
    const ry = Math.atan2(d.nx, d.nz), r = hash(i * 13 + 5), side = (u: number, o: number): V => [d.x + d.nz * u + d.nx * o, d.h, d.z - d.nx * u + d.nz * o]
    if (r < (d.shop ? 0.5 : 0.72)) { const M = T3(d.x + d.nx * 0.10, d.h + 1.80 * d.f, d.z + d.nz * 0.10, ry, d.shop ? 0.85 : 1); rings.add(M); bows.add(M) }
    const q = hash(i * 29 + 1); if (!d.shop && q > 0.22 || q > 0.62) return; const flame = q < 0.22 || q > 0.44
    for (const u of [-1.32, 1.32]) { const [x, , z] = side(u, 0.36), k = city.cell(x, -z); if (k < 0 || city.roofAt(x + d.nx * 0.9, -(z + d.nz * 0.9)) > d.h + 2) continue; const h = city.ground(x, -z) + 0.01; if (flame) { cans.add(T3(x, h, z)); lights.add(x, h + 0.17, z, 0.17, 1) } else { const M = T3(x, h, z, i + u, 0.92 + 0.2 * r); pots.add(M); trees.add(M); const v = new THREE.Vector3(); for (let b = 0; b < 34; b++) { v.set(...hold(0.08 + 0.86 * (1 - Math.sqrt(1 - (b + 0.5) / 34)), b * 2.39996, 0.95)).applyMatrix4(M); lights.add(v.x, v.y + 0.02, v.z, 0.036, 0, 0.6) } } }
  })
  const spread = (list: THREE.InstancedMesh[]) => { for (const m of list) { group.add(m); ranged.push(m) } }
  spread(rings.build(ring.build()!, firM, { range: 45 })); spread(bows.build(bow.g.build()!, wares, { range: 45 })); spread(trees.build(small.build()!, firM, { range: 90 })); spread(pots.build(pot.g.build()!, wares, { range: 60 })); spread(cans.build(can.g.build()!, wares, { range: 30 }))
  group.add(lights.build(px)); return { group, ranged, lights }
}
