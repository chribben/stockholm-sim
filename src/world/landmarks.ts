import * as THREE from 'three'
import { hash, type Building, type City, type Part } from '../core/data'
import { XMAS } from '../core/season'
import { G } from '../render/lighting'
import { archPath, Geo, Scatter, T3 } from './builder'
import { addRoof, addWall, box, dormerKit, moulding, roofGeo, trimGeo, wallGeo, windowKit, WH, WW, type WallOpts } from './buildings'
import type { Materials } from './materials'
import { Clay, saintGeorge } from './sculpt'

type P2 = [number, number]
const C = (h: string) => { const c = new THREE.Color(h); return [c.r, c.g, c.b] }
const mul = (c: number[], f: number) => c.map(v => Math.min(1, v * f))
const STONE = C('#C2B296'), GRANITE = C('#8d867e'), COPPER = C('#6E9E8A'), WHITE = C('#E9E0CC')

/** A façade frame: s runs along the wall, y is up, o points outwards. */
export class Frame {
  readonly L: number; readonly dx: number; readonly dy: number; readonly nx: number; readonly ny: number; readonly m: THREE.Matrix4
  constructor(readonly a: P2, readonly b: P2, readonly y0: number) {
    this.L = Math.hypot(b[0] - a[0], b[1] - a[1]); this.dx = (b[0] - a[0]) / this.L; this.dy = (b[1] - a[1]) / this.L; this.nx = this.dy; this.ny = -this.dx
    this.m = new THREE.Matrix4().makeBasis(new THREE.Vector3(this.dx, 0, -this.dy), new THREE.Vector3(0, 1, 0), new THREE.Vector3(this.nx, 0, -this.ny)).setPosition(a[0], y0, -a[1])
  }
  at(s: number, y: number, o = 0) { return this.m.clone().multiply(new THREE.Matrix4().makeTranslation(s, y, o)) }
}

export class Site {
  w = wallGeo(); r = roofGeo(); t = trimGeo(); g = new Geo({ uv: 2, iCell: 4, iSize: 2 }); st = trimGeo()
  gold: THREE.BufferGeometry[] = []; iron: THREE.BufferGeometry[] = []; bronze: THREE.BufferGeometry[] = []
  wins = new Scatter(4000, { iTrim: 3, iFrame: 3 }); glass = new Scatter(4000, { iCell: 4, iSize: 2 }); dorm = new Scatter(4000, { iTrim: 3, iFrame: 3 })
  constructor(readonly mat: Materials) {}
  /** Adds a three.js geometry to one of the vertex-coloured builders. */
  add(g: Geo, geo: THREE.BufferGeometry, m: THREE.Matrix4, attrs: Record<string, ArrayLike<number>>) {
    const q = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m), p = q.getAttribute('position'), n = q.getAttribute('normal'), u = q.getAttribute('uv')
    for (let i = 0; i < p.count; i++) { g.vert([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], u ? { uv: [u.getX(i), u.getY(i)], ...attrs } : attrs); g.idx.push(g.count - 1) }
  }
  ring(g: Geo, r: number[], y: number[], m: THREE.Matrix4, sides: number, attrs: Record<string, ArrayLike<number>>, smooth = false) {
    const q = new THREE.LatheGeometry(r.map((v, i) => new THREE.Vector2(Math.max(v, 0.001), y[i])), sides); let k: THREE.BufferGeometry = q
    if (!smooth) { k = q.toNonIndexed(); k.computeVertexNormals() }
    this.add(g, k, m, attrs)
  }
  /** Copper-clad spires and domes, with roof attributes so they weather like the roofs. */
  spire(r: number[], y: number[], m: THREE.Matrix4, sides: number, col: number[] = COPPER, smooth = false) { const i0 = this.r.count; this.ring(this.r, r, y, m, sides, { color: col, aR: [0, 0, 2, 3] }, smooth); const p = this.r.pos, a = this.r.att.aR.d, cx = m.elements[12], cz = m.elements[14]; for (let i = i0; i < this.r.count; i++) { a[i * 4] = Math.atan2(p[i * 3 + 2] - cz, p[i * 3] - cx) * 3; a[i * 4 + 1] = p[i * 3 + 1] } }
  /** A round-arched window with stone surround, glazing bars and a lit room behind. */
  arch(f: Frame, s: number, y: number, w: number, h: number, o: { rise?: number; trim?: number[]; bars?: number; frame?: number[]; id?: number; surround?: number; door?: number[] } = {}) {
    const rise = o.rise ?? w / 2, tr = o.trim ?? STONE, sw = o.surround ?? 0.24, out = archPath(w + sw * 2, h + sw, Math.min(rise + sw * 0.6, (w + sw * 2) / 2)), inn = archPath(w, h, rise); out.holes.push(inn)
    const ex = (sh: THREE.Shape, d: number) => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 9 })
    this.add(this.t, ex(out, 0.14), f.at(s, y, -0.02), { color: tr }); box(this.t, f.at(s, y - 0.16, 0.08), w + sw * 2 + 0.2, 0.18, 0.3, { color: tr }, true)
    const gl = new THREE.ShapeGeometry(archPath(w, h, rise), 9), p = gl.getAttribute('position'), uv: number[] = []; for (let i = 0; i < p.count; i++) uv.push(p.getX(i) / w + 0.5, p.getY(i) / h); gl.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    this.add(this.g, gl, f.at(s, y, 0.015), { iCell: [o.id ?? s, y, 71, 0], iSize: [w, h] })
    if (o.door) { const dh = h - rise - 0.05, c = { color: o.door }; box(this.t, f.at(s, y, 0.02), w, dh, 0.07, c); for (const k of [-1, 1]) for (const [py, ph] of [[0.16, dh * 0.34], [0.16 + dh * 0.40, dh * 0.5]]) { box(this.t, f.at(s + k * w * 0.25, y + py, 0.07), w * 0.36, ph, 0.05, { color: mul(o.door, 1.35) }); box(this.t, f.at(s + k * w * 0.25, y + py + 0.07, 0.085), w * 0.26, ph - 0.14, 0.05, { color: mul(o.door, 0.8) }) } box(this.t, f.at(s, y, 0.075), 0.05, dh, 0.06, { color: mul(o.door, 0.6) }); box(this.t, f.at(s, y + dh, 0.06), w, 0.1, 0.12, { color: tr }); for (const u of [-0.25, 0, 0.25]) box(this.t, f.at(s + u * w, y + dh, 0.03), 0.04, rise * (u ? 0.8 : 1), 0.04, { color: o.door }); return }
    const fc = o.frame ?? C('#3a322a'), nb = o.bars ?? Math.max(1, Math.round(w / 0.8)); for (let i = 1; i < nb; i++) { const x = (i / nb - 0.5) * w, top = h - rise + Math.sqrt(Math.max(0, 1 - (x / (w / 2)) ** 2)) * rise; box(this.t, f.at(s + x, y, 0.035), 0.06, top, 0.06, { color: fc }) }
    for (let q = 0.9; q < h - rise * 0.4; q += 0.95) box(this.t, f.at(s, y + q, 0.03), w, 0.045, 0.045, { color: fc })
  }
  window(f: Frame, s: number, y: number, w: number, h: number, o: { trim?: number[]; frame?: number[]; pediment?: 0 | 1 | 2; id?: number } = {}) {
    const S = new THREE.Matrix4().makeScale(w / WW, h / WH, 1); this.wins.add(f.at(s, y).multiply(S), { iTrim: o.trim ?? STONE, iFrame: o.frame ?? C('#4a3324') })
    this.glass.add(f.at(s, y, 0.014).multiply(new THREE.Matrix4().makeScale(w, h, 1)), { iCell: [o.id ?? Math.round(s), Math.round(y / 3), 37, 0], iSize: [w, h] })
    if (o.pediment) { const c = { color: o.trim ?? STONE }; box(this.t, f.at(s, y + h / 2 + 0.3, 0.16), w + 0.7, 0.16, 0.36, c, true); if (o.pediment === 2) { const q = new THREE.Shape(); q.moveTo(-w / 2 - 0.38, 0); q.lineTo(w / 2 + 0.38, 0); q.lineTo(0, 0.55); this.add(this.t, new THREE.ExtrudeGeometry(q, { depth: 0.3, bevelEnabled: false }), f.at(s, y + h / 2 + 0.46, 0), c) } }
  }
  /** Any outline cut from the wall material, e.g. gables. */
  plate(f: Frame, sh: THREE.Shape, y: number, d: number, col: number[], kind: number, seed: number, back = 0) {
    const geo = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 12 }), i0 = this.w.count, loc = geo.index ? geo.toNonIndexed() : geo, p = loc.getAttribute('position'), xy: number[] = []; for (let i = 0; i < p.count; i++) xy.push(p.getX(i), p.getY(i))
    this.add(this.w, geo, f.at(0, y, back), { color: col, aA: [0, 0, -20, 60], aWin: [0, 1, 0, 0], aSt: [4, 3, 0, seed], aSz: [1, 1, kind] }); const a = this.w.att.aA.d; for (let i = 0; i < p.count; i++) { a[(i0 + i) * 4] = xy[i * 2]; a[(i0 + i) * 4 + 1] = xy[i * 2 + 1] + y }
  }
  pilaster(f: Frame, s: number, y: number, h: number, w: number, d: number, col: number[]) { const c = { color: col }; box(this.t, f.at(s, y, d / 2), w, h, d, c); box(this.t, f.at(s, y, d / 2 + 0.06), w + 0.2, 0.5, d + 0.14, c); box(this.t, f.at(s, y + h - 0.45, d / 2 + 0.05), w + 0.18, 0.45, d + 0.14, c) }
  column(m: THREE.Matrix4, r: number, h: number, col: number[]) { this.ring(this.st, [r * 1.35, r * 1.35, r * 1.05, r, r * 0.84, r * 1.0, r * 1.3, r * 1.3], [0, 0.22, 0.34, 0.45, h - 0.5, h - 0.42, h - 0.2, h], m, 18, { color: col }, true) }
  balustrade(pts: number[][], closed: boolean, y: number, col: number[]) {
    const n = closed ? pts.length : pts.length - 1; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.4) continue; const m = T3((a[0] + b[0]) / 2, y, -(a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0])); box(this.t, m, L, 0.18, 0.5, { color: col }); box(this.t, m.clone().multiply(T3(0, 0.95, 0)), L, 0.16, 0.5, { color: col }, true); const k = Math.max(1, Math.round(L / 0.9)); for (let j = 0; j < k; j++) box(this.t, m.clone().multiply(T3((j + 0.5) / k * L - L / 2, 0.18, 0)), j % 5 === 0 ? 0.5 : 0.16, 0.8, j % 5 === 0 ? 0.42 : 0.16, { color: col }) }
  }
  build(group: THREE.Group) {
    const add = (g: THREE.BufferGeometry | null, m: THREE.Material, cast = true) => { if (!g) return; const q = new THREE.Mesh(g, m); q.castShadow = cast; q.receiveShadow = true; q.matrixAutoUpdate = false; group.add(q) }
    add(this.w.build(), this.mat.wall); add(this.r.build(), this.mat.roof); add(this.t.build(), this.mat.trim); add(this.st.build(), this.mat.stone); add(this.g.build(), this.mat.glass, false)
    for (const g of this.gold) add(g, this.mat.gold); for (const g of this.iron) add(g, this.mat.iron); for (const g of this.bronze) add(g, this.mat.bronze)
    for (const m of [...this.wins.build(windowKit(), this.mat.joinery), ...this.glass.build(new THREE.PlaneGeometry(1, 1), this.mat.glass), ...this.dorm.build(dormerKit(), this.mat.joinery, { cast: true })]) group.add(m)
  }
}
export const edges = (r: P2[]) => r.map((a, i) => [a, r[(i + 1) % r.length]] as [P2, P2])
export const ringWalls = (s: Site, r: P2[], city: City, o: WallOpts) => { for (const [a, b] of edges(r)) addWall(s.w, a, b, { ground: (x, y) => city.ground(x, y), ...o }) }
export const finial = (s: Site, x: number, n: number, y: number, h: number, cock = false) => {
  const pole = new THREE.CylinderGeometry(0.05, 0.12, h, 8); pole.translate(x, y + h / 2, -n); s.gold.push(pole); const b = new THREE.SphereGeometry(h * 0.13 + 0.12, 16, 12); b.translate(x, y + h * 0.35, -n); s.gold.push(b)
  if (cock) { const k = new Clay().limb([-0.45, 0.1, 0], [0.35, 0.1, 0], 0.18, 0.2, 0.15).limb([0.3, 0.15, 0], [0.55, 0.6, 0], 0.14, 0.09, 0.1).limb([0.55, 0.62, 0], [0.8, 0.58, 0], 0.08, 0.02, 0.05).limb([-0.4, 0.12, 0], [-0.85, 0.62, 0], 0.12, 0.05, 0.1).limb([-0.45, 0.1, 0], [-0.98, 0.32, 0], 0.1, 0.04, 0.1).limb([0.5, 0.66, 0], [0.55, 0.82, 0], 0.05, 0.03, 0.04).mesh(0.06); k.applyMatrix4(new THREE.Matrix4().makeRotationY(0.6).setPosition(x, y + h, -n)); s.gold.push(k) }
}
function clock(s: Site, f: Frame, u: number, y: number, r: number) {
  const d = new THREE.CylinderGeometry(r, r, 0.12, 40); d.rotateX(Math.PI / 2); s.add(s.t, d, f.at(u, y, 0.10), { color: C('#15171c') })
  const rim = new THREE.TorusGeometry(r, 0.09, 8, 40); rim.applyMatrix4(f.at(u, y, 0.16)); s.gold.push(rim)
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, q = new THREE.BoxGeometry(i % 3 ? 0.07 : 0.12, r * 0.2, 0.04); q.translate(0, r * 0.8, 0); q.rotateZ(-a); q.applyMatrix4(f.at(u, y, 0.18)); s.gold.push(q) }
  for (const [a, l, w] of [[-0.9, r * 0.52, 0.13], [1.9, r * 0.78, 0.09]]) { const q = new THREE.BoxGeometry(w, l, 0.05); q.translate(0, l * 0.42, 0); q.rotateZ(-a); q.applyMatrix4(f.at(u, y, 0.21)); s.gold.push(q) }
}
export const centre = (r: number[][]) => r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]) as P2

function storkyrkan(s: Site, b: Building, city: City) {
  const wall = C('#E3BF92'), white = C('#EFE6D2'), base = 13.8, eave = 14.6, R = b.rings[0] as P2[]
  ringWalls(s, R, city, { base, eave, col: wall, seed: 11 }); addRoof(s.r, b.rf, base + eave, C('#4c5a52'), 2, 5)
  moulding(s.t, R, () => false, base + eave, [[0, -1.3], [0.12, -1.25], [0.12, -0.7], [0.3, -0.55], [0.55, -0.35], [0.55, -0.05], [0.62, 0.02], [0, 0.12]], white)
  for (const [a, c] of edges(R)) { const f = new Frame(a, c, base); if (f.L < 6.5 || (a[1] > 83 && c[0] > 12 && f.nx > 0.9)) continue; const n = Math.max(1, Math.round(f.L / 7.4)), step = f.L / n; for (let i = 0; i < n; i++) { if (f.L > 12 || n === 1) s.arch(f, (i + 0.5) * step, 3.6, 2.5, 8.2, { trim: white, bars: 4 }); if (i) s.pilaster(f, i * step, 0, eave - 1.2, 1.0, 0.34, white) } if (f.L > 12) { s.pilaster(f, 0.7, 0, eave - 1.2, 1.1, 0.36, white); s.pilaster(f, f.L - 0.7, 0, eave - 1.2, 1.1, 0.36, white) } }
  // the baroque front towards the palace
  const E = new Frame([18.12, 83.6], [13.30, 101.22], base), g = new THREE.Shape(), w = E.L
  g.moveTo(-0.4, 0); g.lineTo(w + 0.4, 0); g.lineTo(w + 0.4, 1.2); g.bezierCurveTo(w - 1.6, 1.4, w - 3.0, 2.6, w - 3.6, 5.2); g.lineTo(w - 4.4, 5.4); g.lineTo(w - 4.4, 8.0); g.quadraticCurveTo(w / 2, 11.6, 4.4, 8.0); g.lineTo(4.4, 5.4); g.lineTo(3.6, 5.2); g.bezierCurveTo(3.0, 2.6, 1.6, 1.4, -0.4, 1.2)
  s.plate(E, g, eave, 0.9, wall, 0, 11, -0.1); box(s.t, E.at(w / 2, eave - 0.1, 0.5), w + 1, 0.4, 1.5, { color: white }, true); box(s.t, E.at(w / 2, eave + 5.2, 0.5), w - 7.4, 0.3, 1.2, { color: white }, true)
  s.arch(E, w / 2, 0.1, 2.8, 5.4, { trim: white, door: C('#3d4a3a'), surround: 0.5 }); s.arch(E, w / 2, 7.0, 2.4, 5.6, { trim: white, bars: 3 }); for (const u of [3.55, w - 3.55]) s.arch(E, u, 3.6, 2.5, 8.2, { trim: white, bars: 4 }); const Eo = new Frame([17.83 + E.nx * 0.82, 83.52 + E.ny * 0.82], [13.01 + E.nx * 0.82, 101.14 + E.ny * 0.82], base); clock(s, Eo, w / 2, eave + 2.8, 1.5); for (const q of [1.1, 6.1, w - 6.1, w - 1.1]) { s.pilaster(E, q, 0, eave - 0.2, 1.2, 0.5, white); if (q === 6.1 || q === w - 6.1) continue; s.ring(s.st, [0.25, 0.5, 0.62, 0.3, 0.12, 0.3, 0.02], [0, 0.2, 0.9, 1.5, 1.7, 2.0, 2.5], Eo.at(q < 3 ? 1.2 : w - 1.2, eave + 1.2, -0.4), 14, { color: white }, true) }
  finial(s, (17.83 + 13.01) / 2 + E.nx * 0.4, (83.52 + 101.14) / 2 + E.ny * 0.4, base + eave + 9.8, 2.2)
  // the tower
  const T: P2[] = [[-51.4, 86.4], [-47.6, 70.4], [-34.6, 73.5], [-38.5, 89.6]], tc = centre(T), top = base + 34
  ringWalls(s, T, city, { base, eave: 34, col: wall, seed: 12 }); for (const y of [15.6, 25.4]) moulding(s.t, T, () => false, base + y, [[0, -0.5], [0.2, -0.4], [0.35, -0.1], [0.35, 0.1], [0, 0.25]], white)
  moulding(s.t, T, () => false, top, [[0, -1.2], [0.2, -1.1], [0.2, -0.6], [0.6, -0.3], [0.7, 0.05], [0, 0.2]], white)
  for (const [a, c] of edges(T)) { const f = new Frame(a, c, base); s.pilaster(f, 0.8, 0, 33, 1.5, 0.3, white); s.pilaster(f, f.L - 0.8, 0, 33, 1.5, 0.3, white); s.arch(f, f.L / 2, 17.2, 2.4, 6.2, { trim: white, bars: 3 }); clock(s, f, f.L / 2, 29.4, 2.0); s.arch(f, f.L / 2, 3.4, 2.2, 8.0, { trim: white, bars: 3 }) }
  const rot = Math.atan2(T[1][1] - T[0][1], T[1][0] - T[0][0]), M = T3(tc[0], top, -tc[1], rot + Math.PI / 4)
  s.spire([10.8, 9.2, 7.2, 5.6, 4.9, 4.7], [0, 0.9, 2.2, 3.6, 5.2, 6.2], M, 4)
  const O = T3(tc[0], top + 6.2, -tc[1], rot + Math.PI / 8); s.ring(s.t, [4.7, 4.7, 4.2, 4.2, 4.8, 4.8], [0, 0.5, 0.6, 6.6, 6.9, 7.4], O, 8, { color: wall })
  for (let i = 0; i < 8; i++) { const a = rot + Math.PI / 8 + (i + 0.5) * Math.PI / 4, r = 4.2 * Math.cos(Math.PI / 8) + 0.02, cx = tc[0] + Math.cos(a) * r, cy = tc[1] + Math.sin(a) * r, t: P2 = [-Math.sin(a), Math.cos(a)]; s.arch(new Frame([cx - t[0], cy - t[1]], [cx + t[0], cy + t[1]], top + 6.8), 1, 0.4, 1.5, 4.6, { trim: white, bars: 2 }) }
  s.spire([5.3, 5.0, 4.6, 3.4, 2.0, 1.5, 1.45, 1.45, 1.9, 1.7, 0.8, 0.25], [0, 0.2, 1.3, 2.8, 3.8, 4.2, 4.3, 6.4, 6.6, 7.2, 8.2, 11.0], T3(tc[0], top + 13.5, -tc[1], rot + Math.PI / 8), 8); finial(s, tc[0], tc[1], top + 24.2, 3.4, true)
}

function palace(s: Site, b: Building, parts: Part[], city: City, anims: ((t: number) => void)[], group: THREE.Group) {
  const wall = C('#B58E70'), st = C('#C4B193'), base = 12, main = parts.find(p => p.h >= 30 && p.rings.length > 1) ?? parts.reduce((a, c) => a.h > c.h ? a : c), top = 25.4
  const rows: { y: number; h: number; w: number; p: 0 | 1 | 2 }[] = [{ y: 3.0, h: 2.7, w: 1.55, p: 0 }, { y: 7.0, h: 1.35, w: 1.5, p: 0 }, { y: 12.4, h: 4.0, w: 1.75, p: 2 }, { y: 19.0, h: 3.0, w: 1.65, p: 1 }]
  const facade = (a: P2, c: P2, y0: number, H: number, rs: typeof rows, bay = 4.35) => {
    const f = new Frame(a, c, y0); addWall(s.w, a, c, { base: y0, eave: H, col: wall, seed: 21, ground: (x, y) => city.ground(x, y) }); if (f.L < 6) return f
    const n = Math.max(1, Math.round((f.L - 2) / bay)), step = (f.L - 2) / n
    for (let i = 0; i < n; i++) { const u = 1 + (i + 0.5) * step, X = a[0] + f.dx * u + f.nx * 2, Y = a[1] + f.dy * u + f.ny * 2; for (const [k, r] of rs.entries()) { if (y0 + r.y - r.h / 2 < city.ground(X, Y) + 0.8) continue; s.window(f, u, r.y, r.w, r.h, { trim: st, pediment: r.p === 2 ? (i % 2 ? 2 : 1) : r.p, id: i + k * 40 }) } }
    // stone-dressed corners
    for (const q of [0.55, f.L - 0.55]) for (let y = -10; y < H - 1.6; y += 1.05) if (y0 + y > city.ground(a[0] + f.dx * q + f.nx, a[1] + f.dy * q + f.ny) - 1.2) box(s.t, f.at(q, y, 0.08), Math.round(y / 1.05) % 2 ? 1.5 : 1.05, 0.96, 0.18, { color: st })
    return f
  }
  for (const [ri, r] of main.rings.entries()) { for (const [a, c] of edges(r as P2[])) facade(a, c, base, top, rows); moulding(s.t, r, () => false, base + top, [[0, -1.6], [0.18, -1.5], [0.18, -0.9], [0.5, -0.65], [0.95, -0.35], [0.95, 0.0], [1.05, 0.08], [0, 0.2]], st); moulding(s.t, r, () => false, base + 9.4, [[0, -0.35], [0.22, -0.25], [0.3, 0.05], [0, 0.25]], st); s.balustrade(r as P2[], true, base + top + 0.1, st); if (ri === 0) addRoof(s.r, main.rf, base + top + 0.15, C('#586d62'), 2, 9) }
  for (const p of parts) {
    if (p === main) continue; const abs = p.h >= 20 ? 24.6 : p.h > 10 ? 12.4 : 9.6, y0 = 3.2, H = abs - y0
    if (p.h >= 20) { for (const [a, c] of edges(p.rings[0] as P2[])) facade(a, c, 12, abs - 12, [rows[0], rows[1], { ...rows[2], y: 9.6, h: 2.2, p: 1 as const }]); moulding(s.t, p.rings[0], () => false, abs, [[0, -0.8], [0.3, -0.5], [0.6, -0.1], [0.6, 0.05], [0, 0.15]], st); s.balustrade(p.rings[0] as P2[], true, abs + 0.05, st); addRoof(s.r, p.rf, abs + 0.1, C('#586d62'), 2, 9) }
    else { for (const [a, c] of edges(p.rings[0] as P2[])) addWall(s.w, a, c, { base: y0, eave: H, col: C('#9a9186'), seed: 23, kind: 2, ground: (x, y) => city.ground(x, y) }); s.balustrade(p.rings[0] as P2[], true, abs, st); addRoof(s.r, p.rf, abs + 0.02, C('#8f877c'), 1, 9) }
  }
  // triumphal portal in the middle of the south front, facing Slottsbacken
  const S = main.rings[0] as P2[]; let best: [P2, P2] = [S[0], S[1]], sc = -1e9
  { const m: P2 = [82, 142]; for (const [a, c] of edges(S)) { const L = Math.hypot(c[0] - a[0], c[1] - a[1]), nx = (c[1] - a[1]) / L, ny = -(c[0] - a[0]) / L, q = L * (nx * 0.52 - ny * 0.85) - Math.hypot((a[0] + c[0]) / 2 - m[0], (a[1] + c[1]) / 2 - m[1]) * 0.3; if (q > sc) { sc = q; best = [a, c] } } }
  const f0 = new Frame([38.5, 119.1], [137.4, 179.1], base), f = f0, m = f.L / 2, gy = city.ground(38.5 + f.dx * m + f.nx * 3, 119.1 + f.dy * m + f.ny * 3) - base; void best
  box(s.t, f.at(m, gy - 0.5, 1.2), 17, 0.9, 3.4, { color: st }); for (const i of [-3, -2, -1, 1, 2, 3]) { const x = m + i * 2.45 + Math.sign(i) * 0.35; box(s.st, f.at(x, gy + 0.3, 1.5), 1.7, 2.2, 1.7, { color: st }); s.column(f.at(x, gy + 2.5, 1.5), 0.62, 9.0, C('#CDBC9E')) }
  box(s.t, f.at(m, gy + 11.5, 1.2), 17.6, 1.5, 2.8, { color: st }, true); box(s.t, f.at(m, gy + 13.0, 1.3), 18.4, 0.4, 3.3, { color: st }, true); s.arch(f, m, gy + 0.3, 3.4, 8.0, { trim: st, bars: 4, surround: 0.5 })
  for (const i of [-3, -1, 1, 3]) s.ring(s.st, [0.5, 0.5, 0.3, 0.55, 0.4, 0.15, 0.32, 0.3, 0.05], [0, 0.4, 0.6, 1.4, 2.2, 2.5, 2.8, 3.1, 3.4], f.at(m + i * 2.45, gy + 13.4, 1.5), 14, { color: st }, true)
  // flag on the roof
  const fx = 105, fy = 160, fh = base + top; const pole = new THREE.CylinderGeometry(0.09, 0.16, 15, 10); pole.translate(fx, fh + 7.5, -fy); s.iron.push(pole); finial(s, fx, fy, fh + 15, 0.5)
  const fg = new THREE.PlaneGeometry(8, 5, 32, 12); fg.translate(4, 0, 0); const fm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...G }, vertexShader: 'uniform float uTime; varying vec2 vU; varying float vS; void main(){ vU=uv; vec3 p=position; float k=uv.x; float a=uTime*4.2-k*7.5; p.z+=sin(a)*0.55*k+sin(a*0.6+uv.y*2.0)*0.25*k; p.y-=k*k*0.9; p.x*=0.97; vS=cos(a)*k; vec4 w=modelMatrix*vec4(p,1.); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform vec3 uSunCol,uHor,uZen,uSunDir; varying vec2 vU; varying float vS; void main(){ float x=vU.x*16.0,y=vU.y*10.0; vec3 c=(x>5.0&&x<7.0)||(y>4.0&&y<6.0)?vec3(0.95,0.60,0.02):vec3(0.004,0.09,0.30); gl_FragColor=vec4(c*(mix(uHor,uZen,0.5)*0.9+uSunCol*(0.20+0.12*vS)*smoothstep(-0.02,0.06,uSunDir.y)),1.0); }' })
  const fl = new THREE.Mesh(fg, fm); fl.position.set(fx, fh + 12.2, -fy); fl.rotation.y = -0.5; group.add(fl); void anims; void b
}

function tyska(s: Site, b: Building, city: City) {
  const brick = C('#9B4F38'), st = C('#C7B597'), base = 12.2, eave = 12.6, R = b.rings[0] as P2[]
  ringWalls(s, R, city, { base, eave, col: brick, seed: 31, kind: 1 }); addRoof(s.r, b.rf, base + eave, COPPER, 2, 7); moulding(s.t, R, () => false, base + eave, [[0, -0.7], [0.2, -0.55], [0.45, -0.15], [0.45, 0.05], [0, 0.15]], st)
  for (const [a, c] of edges(R)) { const f = new Frame(a, c, base); if (f.L < 6) continue; const n = Math.max(1, Math.round(f.L / 6.5)); for (let i = 0; i < n; i++) s.arch(f, (i + 0.5) * f.L / n, 2.6, 2.3, 8.0, { trim: st, bars: 4 }) }
  const T: P2[] = [[35.49, -101.49], [44.5, -111.3], [52.9, -103.55], [43.9, -93.75]], tc = centre(T), H = 37, top = base + H
  ringWalls(s, T, city, { base, eave: H, col: brick, seed: 32, kind: 1 }); for (const y of [13.6, 22.5, 33.6]) moulding(s.t, T, () => false, base + y, [[0, -0.3], [0.22, -0.15], [0.22, 0.1], [0, 0.25]], st)
  const rot = Math.atan2(T[1][1] - T[0][1], T[1][0] - T[0][0])
  for (const [a, c] of edges(T)) {
    const f = new Frame(a, c, base), w = f.L; for (const q of [0.7, w - 0.7]) for (let y = 0; y < H; y += 1.0) box(s.t, f.at(q, y, 0.09), Math.round(y) % 2 ? 1.7 : 1.15, 0.62, 0.2, { color: st })
    for (const u of [-1.75, 1.75]) s.arch(f, w / 2 + u, 23.8, 1.9, 8.2, { trim: st, bars: 3 }); s.arch(f, w / 2, 14.8, 1.7, 5.6, { trim: st, bars: 2 }); clock(s, f, w / 2, 11.3, 1.45); s.arch(f, w / 2, 1.6, 2.0, 6.0, { trim: st })
    const g = new THREE.Shape(); g.moveTo(1.6, 0); g.lineTo(w - 1.6, 0); g.lineTo(w / 2, 9.2); s.plate(f, g, H, 0.7, brick, 1, 32, -0.5); for (const k of [-1, 1]) { const L = Math.hypot(w / 2 - 1.6, 9.2), bar = new THREE.BoxGeometry(0.42, L, 0.95); s.add(s.t, bar, f.at(w / 2 + k * (w / 2 - 1.6) / 2, H + 4.6, -0.1).multiply(new THREE.Matrix4().makeRotationZ(k * Math.atan2(w / 2 - 1.6, 9.2))), { color: st }) } s.arch(new Frame([a[0] + f.nx * 0.24, a[1] + f.ny * 0.24], [c[0] + f.nx * 0.24, c[1] + f.ny * 0.24], base), w / 2, H + 1.4, 1.5, 3.6, { trim: st, bars: 2 })
    // pinnacles and gargoyles
    const p = f.at(0, H - 0.4, 0); s.ring(s.t, [1.25, 1.25, 1.0, 1.0, 1.35, 0.05], [0, 0.6, 0.8, 4.4, 4.7, 9.6], p, 8, { color: st }); const gg = new Clay().limb([0, 0, 0], [0, 0.15, 1.3], 0.26, 0.16, 0.1).limb([0, 0.15, 1.3], [0, 0.05, 1.7], 0.17, 0.07, 0.08).limb([0.1, 0.3, 1.2], [0.2, 0.5, 1.1], 0.06, 0.02, 0.05).limb([-0.1, 0.3, 1.2], [-0.2, 0.5, 1.1], 0.06, 0.02, 0.05).mesh(0.09); gg.applyMatrix4(f.at(0.2, H - 1.2, 0).multiply(new THREE.Matrix4().makeRotationY(-0.75))); s.bronze.push(gg)
  }
  const M = T3(tc[0], top, -tc[1], rot + Math.PI / 8); s.spire([5.9, 5.2, 4.4, 3.5, 3.1], [0, 3.5, 9.5, 16.5, 19.5], M, 8); s.ring(s.t, [3.5, 3.5, 3.0, 3.0, 3.6, 3.6], [19.5, 20.0, 20.1, 23.2, 23.4, 23.8], M, 8, { color: COPPER })
  for (let i = 0; i < 8; i++) { const a = rot + Math.PI / 8 + (i + 0.5) * Math.PI / 4, r = 3.0 * Math.cos(Math.PI / 8) + 0.03, x = tc[0] + Math.cos(a) * r, y = tc[1] + Math.sin(a) * r, t: P2 = [-Math.sin(a) * 0.9, Math.cos(a) * 0.9]; s.arch(new Frame([x - t[0], y - t[1]], [x + t[0], y + t[1]], top + 20.1), 0.9, 0.3, 1.1, 2.5, { trim: COPPER, bars: 1, surround: 0.12 }) }
  s.spire([3.7, 3.1, 2.3, 1.3, 0.55, 0.12], [23.8, 25.0, 29.5, 36.0, 41.5, 44.6], M, 8); finial(s, tc[0], tc[1], top + 44.2, 3.6, true)
}

function riddarholm(s: Site, b: Building, city: City) {
  const brick = C('#A35F48'), st = C('#CDBB9C'), base = 8.2, R = b.rings[0] as P2[]
  ringWalls(s, R, city, { base, eave: 12.5, col: brick, seed: 41, kind: 1 }); addRoof(s.r, b.rf, base + 12.5, C('#5f7f72'), 2, 8); for (const [a, c] of edges(R)) { const f = new Frame(a, c, base); if (f.L > 5) for (let i = 0, n = Math.max(1, Math.round(f.L / 6)); i < n; i++) s.arch(f, (i + 0.5) * f.L / n, 2.5, 1.9, 7.5, { trim: st, bars: 3 }) }
  const c0: P2 = [-368, -42.4], a = 0.236, h = 5.6, q = (u: number, v: number): P2 => [c0[0] + (u * Math.cos(a) - v * Math.sin(a)) * h, c0[1] + (u * Math.sin(a) + v * Math.cos(a)) * h], T: P2[] = [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], H = 41
  ringWalls(s, T, city, { base, eave: H, col: brick, seed: 42, kind: 1 }); moulding(s.t, T, () => false, base + H, [[0, -0.8], [0.35, -0.5], [0.5, 0], [0, 0.2]], st); s.balustrade(T, true, base + H, st); for (const [p, r] of edges(T)) { const f = new Frame(p, r, base); for (const u of [-1.8, 1.8]) s.arch(f, f.L / 2 + u, 27, 1.8, 9, { trim: st, bars: 2 }); s.arch(f, f.L / 2, 15, 1.8, 7, { trim: st, bars: 2 }) }
  // cast-iron lattice spire
  const y0 = base + H, N = 8, lv = [0, 3, 7, 11.5, 16, 21, 26, 31, 34.5], rr = [4.6, 4.2, 3.7, 3.15, 2.6, 2.0, 1.4, 0.75, 0.2], pt = (i: number, k: number) => { const t = (i + 0.5) / N * 6.283 - a; return new THREE.Vector3(c0[0] + Math.cos(t) * rr[k], y0 + lv[k], -c0[1] + Math.sin(t) * rr[k]) }, up = new THREE.Vector3(0, 1, 0)
  const bar = (p: THREE.Vector3, r: THREE.Vector3, w: number) => { const d = r.clone().sub(p), g = new THREE.CylinderGeometry(w * 0.85, w, d.length(), 5); g.applyMatrix4(new THREE.Matrix4().compose(p.clone().add(r).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()), new THREE.Vector3(1, 1, 1))); s.iron.push(g) }
  for (let k = 0; k + 1 < lv.length; k++) for (let i = 0; i < N; i++) { bar(pt(i, k), pt(i, k + 1), 0.13); bar(pt(i, k), pt(i + 1, k), 0.08); bar(pt(i, k), pt(i + 1, k + 1), 0.06); bar(pt(i + 1, k), pt(i, k + 1), 0.06) }
  finial(s, c0[0], c0[1], y0 + 34, 3.2)
}

function borshuset(s: Site, b: Building) {
  const st = C('#EADFC8'), wall = C('#E0BC93'), y0 = b.base, F = new Frame([-2.94, 16.98], [12.32, 21.03], y0), m = F.L / 2, e = b.eave
  // the central projection with its pediment, four pilasters and three arched doors
  const W = 15.4, g = new THREE.Shape(); g.moveTo(-W / 2 - 0.4, 0); g.lineTo(W / 2 + 0.4, 0); g.lineTo(0, 3.6); s.plate(new Frame([-2.94 + F.dx * m, 16.98 + F.dy * m], [12.32, 21.03], y0), g, e - 0.05, 1.3, wall, 0, 51, -0.7)
  box(s.t, F.at(m, e - 0.3, 0.6), W + 1.4, 0.4, 1.7, { color: st }, true); for (const k of [-1, 1]) { const L = Math.hypot(W / 2 + 0.5, 3.6); s.add(s.t, new THREE.BoxGeometry(L, 0.34, 1.7), F.at(m + k * (W / 4 + 0.2), e + 1.95, 0.1).multiply(new THREE.Matrix4().makeRotationZ(-k * Math.atan2(3.6, W / 2 + 0.5))), { color: st }) }
  for (const u of [-7.4, -4.74, -1.58, 1.58, 4.74, 7.4]) s.pilaster(F, m + u, 5.5, e - 5.95, 0.95, 0.36, st)
  const oc = new THREE.TorusGeometry(0.85, 0.16, 8, 26); s.add(s.t, oc, F.at(m, e + 1.35, 0.66), { color: st }); const cg = new THREE.CircleGeometry(0.8, 24); s.add(s.g, cg, F.at(m, e + 1.35, 0.64), { iCell: [1, 1, 5, 0], iSize: [1.6, 1.6] })
  // round-arched ground floor, the tall windows of the great hall, and the low mezzanine above
  for (const [a, c] of edges(b.rings[0] as P2[])) { const f = new Frame(a, c, y0); if (f.L < 3.2) continue; const mid = Math.abs(f.L - F.L) < 0.05, n = mid ? 5 : Math.max(1, Math.round(f.L / 3.75)); for (let i = 0; i < n; i++) { const u = (i + 0.5) * f.L / n, g = -0.4; if (!mid || i === 0 || i === 4) s.arch(f, u, g + 0.75, 1.7, 3.3, { trim: st, bars: 2, surround: 0.2, id: i }); s.window(f, u, 8.5, 1.65, 3.9, { trim: st, pediment: 1, id: i, frame: C('#ded3bd') }); s.window(f, u, 13.6, 1.5, 1.9, { trim: st, id: i + 40, frame: C('#ded3bd') }) } box(s.t, f.at(f.L / 2, 5.25, 0.1), f.L, 0.3, 0.26, { color: st }, true); for (let y = 0.7; y < 5.1; y += 0.62) box(s.t, f.at(f.L / 2, y, 0.01), f.L - 0.1, 0.045, 0.05, { color: mul(wall, 0.6) }) }
  // the three doors of the academy and the prize museum
  for (const u of [-3.16, 0, 3.16]) { const g = -0.55; s.arch(F, m + u, g, 1.95, 4.4, { trim: st, door: C('#4b3a2c'), surround: 0.36 }) }
  // the lantern cupola on the roof
  const c: P2 = [-1, 38], yr = y0 + e + b.rz - 1.9, M = T3(c[0], yr, -c[1], 0.27); s.ring(s.t, [4.3, 4.3, 3.5, 3.5, 4.0, 4.0], [0, 1.6, 1.7, 7.2, 7.5, 7.9], M, 8, { color: st })
  for (let i = 0; i < 8; i++) { const a = -0.27 * 0 + 0.27 + (i + 0.5) * Math.PI / 4, r = 3.5 * Math.cos(Math.PI / 8) + 0.02, x = c[0] + Math.cos(a) * r, y = c[1] + Math.sin(a) * r, t: P2 = [-Math.sin(a), Math.cos(a)]; s.arch(new Frame([x - t[0], y - t[1]], [x + t[0], y + t[1]], yr + 1.7), 1, 0.6, 1.4, 4.0, { trim: st, bars: 2, surround: 0.16 }) }
  s.spire([4.3, 4.1, 3.5, 2.3, 1.1, 0.9, 0.9, 1.2, 0.2], [7.9, 8.8, 10.2, 11.6, 12.3, 12.5, 13.5, 13.7, 15.4], M, 8); finial(s, c[0], c[1], yr + 15.0, 2.0)
}

/** The narrow merchant houses on the west side, with their showpiece gables. */
function gableHouse(s: Site, city: City, A: P2, B: P2, col: string, kind: 'step' | 'curve', stones: boolean, seed: number, storeys: number) {
  const g0 = city.ground((A[0] + B[0]) / 2, (A[1] + B[1]) / 2), f = new Frame(A, B, g0), w = f.L, wall = C(col), D = 11.5, gh = 3.9, sh = 3.05, H = gh + storeys * sh + 0.3, st = C('#E8DCC2'), o = 0.32, fr = C('#3d2a1e')
  const p = (u: number, v: number): P2 => [A[0] + f.dx * u + f.nx * v, A[1] + f.dy * u + f.ny * v], F = new Frame(p(0, o), p(w, o), g0)
  addWall(s.w, p(0, o), p(w, o), { base: g0, eave: H, col: wall, seed, bottom: g0 - 1 }); addWall(s.w, p(w, o), p(w, -D), { base: g0, eave: H, col: wall, seed }); addWall(s.w, p(0, -D), p(0, o), { base: g0, eave: H, col: wall, seed }); addWall(s.w, p(w, -D), p(0, -D), { base: g0, eave: H + 5, col: wall, seed })
  const R = 6.4, i0 = [p(0, 0), p(w, 0), p(w, -D), p(0, -D), p(w / 2, 0), p(w / 2, -D)], q = (n: number, z: number) => [i0[n][0], g0 + H + z, -i0[n][1]], ln = Math.hypot(w / 2, R)
  for (const [ids, uv] of [[[0, 4, 5, 3], [[0, 0], [0, ln], [D, ln], [D, 0]]], [[1, 2, 5, 4], [[0, 0], [D, 0], [D, ln], [0, ln]]]] as [number[], number[][]][]) { const pts = ids.map(n => q(n, n > 3 ? R : 0)), a = new THREE.Vector3(...(pts[0] as P3)), n = new THREE.Vector3(...(pts[1] as P3)).sub(a).cross(new THREE.Vector3(...(pts[2] as P3)).sub(a)).normalize(); if (n.y < 0) n.negate(); const v = pts.map((z, i) => s.r.vert(z, [n.x, n.y, n.z], { color: C('#7d4030'), aR: [uv[i][0], uv[i][1], 0, 3] })); s.r.quad(v[0], v[1], v[2], v[3]) }
  const sp = new THREE.Shape(), c = w / 2
  if (kind === 'step') { const xs = [0, 0.85, 1.75, 2.65], ys = [1.0, 3.0, 5.2, 7.6]; sp.moveTo(0, 0); sp.lineTo(w, 0); sp.lineTo(w, ys[0]); for (let i = 1; i < 4; i++) { sp.quadraticCurveTo(w - xs[i] + 0.25, ys[i - 1] + 0.2, w - xs[i], ys[i] - 0.55); sp.lineTo(w - xs[i], ys[i]) } sp.quadraticCurveTo(c, ys[3] + 1.9, xs[3], ys[3]); for (let i = 3; i > 0; i--) { sp.lineTo(xs[i], ys[i] - 0.55); sp.quadraticCurveTo(xs[i] - 0.25, ys[i - 1] + 0.2, xs[i - 1], ys[i - 1]) } }
  else { sp.moveTo(0, 0); sp.lineTo(w, 0); sp.lineTo(w, 0.8); sp.bezierCurveTo(w - 0.4, 2.6, w - 1.9, 2.0, w - 1.6, 4.2); sp.bezierCurveTo(w - 1.5, 5.4, c + 1.7, 5.0, c + 1.5, 6.2); sp.absarc(c, 6.2, 1.5, 0, Math.PI, false); sp.bezierCurveTo(c - 1.7, 5.0, 1.5, 5.4, 1.6, 4.2); sp.bezierCurveTo(1.9, 2.0, 0.4, 2.6, 0, 0.8) }
  s.plate(F, sp, H, 0.5, wall, 0, seed, -0.5)
  // stone edging that follows the gable
  const pts = sp.getPoints(10); for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], L = a.distanceTo(b); if (L < 0.03 || (a.y < 0.05 && b.y < 0.05)) continue; s.add(s.t, new THREE.BoxGeometry(L + 0.12, 0.15, 0.72), F.at((a.x + b.x) / 2, H + (a.y + b.y) / 2, -0.24).multiply(new THREE.Matrix4().makeRotationZ(Math.atan2(b.y - a.y, b.x - a.x))), { color: st }) }
  for (let t = 1; t <= storeys; t++) box(s.t, F.at(c, gh + (t - 1) * sh - 0.08, 0.05), w, 0.13, 0.12, { color: st }, true); box(s.t, F.at(c, H - 0.05, 0.12), w + 0.2, 0.22, 0.28, { color: st }, true)
  const win = (u: number, y: number, ww: number, hh: number, id: number) => { s.window(F, u, y, ww, hh, { trim: st, frame: fr, id }); if (!stones) return; for (const k of [-1, 1]) for (const [v, l] of [[-0.42, 0.42], [0, 0.32], [0.42, 0.42]]) box(s.t, F.at(u + k * (ww / 2 + 0.05 + l / 2), y + v * hh - 0.12, 0.05), l, 0.25, 0.12, { color: C('#F0E9D8') }) }
  const n = w > 6.4 ? 3 : 3, step = w / n; for (let t = 0; t < storeys; t++) for (let i = 0; i < n; i++) win((i + 0.5) * step, gh + (t + 0.52) * sh, 1.06, 1.72, i + t * 5); for (const u of [-1.15, 1.15]) win(c + u, H + 1.5, 0.92, 1.45, 60 + u); win(c, H + 4.3, 0.9, 1.35, 63)
  // ground floor: portal and shop windows
  const px = kind === 'step' ? c : w * 0.24, gd = 0; s.arch(F, px, gd, 1.55, 2.95, { rise: 0.75, trim: C('#B9A98C'), door: kind === 'step' ? C('#2f4a3c') : C('#4a2c1c'), surround: 0.42 }); box(s.t, F.at(px, gd + 3.25, 0.18), 2.9, 0.22, 0.5, { color: C('#B9A98C') }, true); if (kind === 'step') { for (const k of [-1, 1]) { s.pilaster(F, px + k * 1.25, gd, 3.2, 0.42, 0.24, C('#B9A98C')); const lion = new Clay().limb([0, 0.17, 0], [0.34, 0.44, 0], 0.15, 0.17, 0.1).limb([0.36, 0.5, 0], [0.42, 0.62, 0], 0.07, 0.07, 0.04).blob([0.45, 0.74, 0], [0.1, 0.12, 0.09], 0.03).limb([0.36, 0.86, 0], [0.54, 0.86, 0], 0.03, 0.05, 0.03).limb([0, 0.17, 0.04], [-0.36, 0.42, 0.05], 0.12, 0.09, 0.07).limb([-0.36, 0.42, 0.05], [-0.62, 0.10, 0.05], 0.085, 0.06, 0.05).limb([0, 0.14, -0.04], [-0.82, 0.09, -0.02], 0.11, 0.06, 0.07).limb([0.36, 0.46, 0.1], [0.66, 0.22, 0.12], 0.07, 0.055, 0.05).blob([0.82, 0.3, 0.02], [0.2, 0.27, 0.05], 0.03).mesh(0.035); lion.applyMatrix4(F.at(px + k * 0.92, gd + 3.46, 0.2).multiply(new THREE.Matrix4().makeScale(k * -1, 1, 1))); s.add(s.st, k > 0 ? flip(lion) : lion, new THREE.Matrix4(), { color: C('#B9A98C') }) } }
  for (const u of kind === 'step' ? [1.15, w - 1.15] : [w * 0.62, w * 0.86]) s.arch(F, u, gd + 0.55, kind === 'step' ? 1.25 : 1.35, 2.35, { rise: 0.35, trim: C('#B9A98C'), frame: fr, bars: 2, surround: 0.2 })
}
type P3 = [number, number, number]
const flip = (g: THREE.BufferGeometry) => { const i = g.index!.array as Uint16Array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t } g.computeVertexNormals(); return g }

/** A place to sit: position, the way it faces, and which table it belongs to (-1 for a bench). */
export interface Seat { x: number; y: number; yaw: number; table: number }
function square(s: Site, city: City, circles: [number, number, number][], seats: Seat[]) {
  // Stortorgsbrunnen, the well by Erik Palmstedt
  const w: P2 = [7.5, 0.5], y = city.ground(...w), m = T3(w[0], y, -w[1], 0.3, 0.84), c = { color: C('#A79C8C') }; circles.push([w[0], w[1], 2.0])
  s.ring(s.st, [2.5, 2.5, 2.2, 2.2, 1.9], [-0.3, 0.16, 0.16, 0.34, 0.34], m, 8, c); box(s.st, m.clone().multiply(T3(0, 0.3, 0)), 1.9, 0.5, 1.9, c); box(s.st, m.clone().multiply(T3(0, 0.8, 0)), 1.62, 2.1, 1.62, c); box(s.st, m.clone().multiply(T3(0, 2.9, 0)), 2.0, 0.16, 2.0, c, true); box(s.st, m.clone().multiply(T3(0, 3.06, 0)), 2.15, 0.14, 2.15, c, true); s.ring(s.st, [1.1, 0.9, 0.55, 0.5], [3.2, 3.5, 3.8, 4.0], m, 4, c)
  s.ring(s.st, [0.45, 0.45, 0.22, 0.55, 0.62, 0.42, 0.5, 0.3, 0.12, 0.16, 0.02], [4.0, 4.12, 4.25, 4.6, 4.95, 5.2, 5.28, 5.5, 5.62, 5.75, 5.95], m, 20, c, true)
  for (let i = 0; i < 4; i++) { const k = m.clone().multiply(new THREE.Matrix4().makeRotationY(i * Math.PI / 2)); for (const u of [-0.68, 0.68]) box(s.st, k.clone().multiply(T3(u, 0.8, 0.84)), 0.24, 2.1, 0.12, c); const lion = new Clay().blob([0, 0, 0], [0.22, 0.24, 0.12], 0.06).blob([0, -0.06, 0.12], [0.1, 0.09, 0.09], 0.05).blob([0.17, 0.2, 0], [0.06, 0.06, 0.05], 0.04).blob([-0.17, 0.2, 0], [0.06, 0.06, 0.05], 0.04).mesh(0.028); lion.applyMatrix4(k.clone().multiply(T3(0, 1.85, 0.86))); s.bronze.push(lion); const sp = new THREE.CylinderGeometry(0.03, 0.035, 0.36, 8); sp.rotateX(1.35); sp.applyMatrix4(k.clone().multiply(T3(0, 1.74, 1.1))); s.bronze.push(sp); s.ring(s.st, [0.42, 0.5, 0.44, 0.02], [0.34, 0.62, 0.62, 0.5], k.clone().multiply(T3(0, 0, 1.3)), 14, c, true); box(s.st, k.clone().multiply(T3(0, 2.28, 0.82)), 0.9, 0.42, 0.06, { color: C('#8f8576') }) }
  // the cannonball in the wall of the corner house by Skomakargatan
  { const f = new Frame([4.4, -17.97], [-0.87, -20.98], 13.65), ball = new THREE.SphereGeometry(0.13, 20, 14); ball.applyMatrix4(f.at(f.L - 0.75, 4.35, 0.03)); s.iron.push(ball); s.ring(s.st, [0.26, 0.26, 0.17], [0, 0.05, 0.06], f.at(f.L - 0.75, 4.35, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), 20, c, true) }
  // benches around it
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.5, x = w[0] + Math.cos(a) * 5.4, n = w[1] + Math.sin(a) * 5.4; bench(s, x, n, city.ground(x, n), a - Math.PI / 2); circles.push([x, n, 0.75]); const r = a - Math.PI / 2; for (const u of [-0.42, 0.42]) seats.push({ x: x + Math.cos(r) * u, y: n + Math.sin(r) * u, yaw: Math.atan2(Math.sin(r), -Math.cos(r)), table: -1 }) }
  // café tables under parasols along the sunny sides
  let tables = 0; const cafe = (x0: number, y0: number, dx: number, dy: number, nn: number, col: string) => { for (let i = 0; i < nn; i++) for (let j = 0; j < 2; j++) { const x = x0 + dx * i * 2.5 - dy * j * 2.5, n = y0 + dy * i * 2.5 + dx * j * 2.5, g = city.ground(x, n), k = T3(x, g, -n, i * 0.7); circles.push([x, n, 0.8]); const id = tables++; const top = new THREE.CylinderGeometry(0.36, 0.36, 0.03, 20); top.translate(0, 0.73, 0); s.add(s.t, top, k, { color: C('#d8cfbd') }); const leg = new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8); leg.translate(0, 0.36, 0); leg.applyMatrix4(k); s.iron.push(leg); for (const a of [0.4, 2.6, 4.5]) { const q = k.clone().multiply(new THREE.Matrix4().makeRotationY(a)).multiply(T3(0, 0, 0.72)), sx = q.elements[12], sn = -q.elements[14]; seats.push({ x: sx, y: sn, yaw: Math.atan2(x - sx, n - sn), table: id }); box(s.t, q.clone().multiply(T3(0, 0.44, 0)), 0.4, 0.035, 0.4, { color: C('#7a4a2c') }); box(s.t, q.clone().multiply(T3(0, 0.55, 0.2)), 0.4, 0.34, 0.03, { color: C('#7a4a2c') }); for (const u of [-0.17, 0.17]) for (const v of [-0.17, 0.17]) box(s.t, q.clone().multiply(T3(u, 0, v)), 0.025, 0.46, 0.025, { color: C('#222222') }) } if ((i + j) % 2 === 0) { const pole = new THREE.CylinderGeometry(0.025, 0.03, 2.7, 8); pole.translate(0, 1.35, 0); pole.applyMatrix4(k); s.iron.push(pole); s.ring(s.t, [0.04, 1.5, 1.52, 1.5], [2.78, 2.28, 2.24, 2.12], k, 8, { color: C(col) }) } } }
  if (!XMAS) { cafe(25.5, -9.5, 0.12, 1, 4, '#D8C9A8'); cafe(-6, -20.6 + 4.6, 0.86, 0.5, 3, '#8E3A2A') } // in winter the market takes their place
}
function bench(s: Site, x: number, n: number, y: number, r: number) { const m = T3(x, y, -n, r), c = { color: C('#38513f') }; for (const q of [-0.16, 0, 0.16]) box(s.t, m.clone().multiply(T3(0, 0.43, q)), 1.75, 0.035, 0.13, c); for (const q of [0, 0.17]) box(s.t, m.clone().multiply(T3(0, 0.62 + q, -0.27)), 1.75, 0.12, 0.03, c); for (const u of [-0.75, 0.75]) { box(s.t, m.clone().multiply(T3(u, 0, 0.12)), 0.05, 0.43, 0.05, { color: C('#1b1b1c') }); box(s.t, m.clone().multiply(T3(u, 0, -0.25)), 0.05, 0.9, 0.05, { color: C('#1b1b1c') }) } }

function monuments(s: Site, hill: Site, city: City, circles: [number, number, number][]) {
  // the obelisk on Slottsbacken
  { const p: P2 = [45.9, 96.6], y = city.ground(...p), m = T3(p[0], y, -p[1], 0.55), c = { color: C('#A39A90') }; circles.push([p[0], p[1], 2.9]); box(hill.st, m.clone().multiply(T3(0, -0.4, 0)), 5.4, 0.8, 5.4, c); box(hill.st, m.clone().multiply(T3(0, 0.4, 0)), 4.4, 0.5, 4.4, c); box(hill.st, m.clone().multiply(T3(0, 0.9, 0)), 3.0, 3.0, 3.0, c); box(hill.st, m.clone().multiply(T3(0, 3.9, 0)), 3.5, 0.35, 3.5, c, true); hill.ring(hill.st, [1.75, 1.15, 0.0], [4.25, 20.4, 22.0], m.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI / 4)), 4, c) }
  // Saint George on Köpmantorget
  { const p: P2 = [171.9, 13.3], y = city.ground(...p), m = T3(p[0], y, -p[1], 0.12), c = { color: C('#9b9084') }; circles.push([p[0], p[1], 2.2]); box(s.st, m.clone().multiply(T3(0, -1.6, 0)), 4.6, 2.0, 2.9, c); box(s.st, m.clone().multiply(T3(0, 0.4, 0)), 3.9, 0.35, 2.2, c); box(s.st, m.clone().multiply(T3(0, 0.75, 0)), 3.5, 2.2, 1.8, c); box(s.st, m.clone().multiply(T3(0, 2.95, 0)), 3.9, 0.3, 2.2, c, true); const g = saintGeorge(), k = m.clone().multiply(T3(0, 3.24, 0, Math.PI, 1.18)); for (const q of [...g.bodies, g.sword]) { q.applyMatrix4(k); s.bronze.push(q) } }
}

function runestone(city: City, group: THREE.Group, mat: Materials, s: Site) {
  // U 53, reused as building stone on the corner of Prästgatan and Kåkbrinken, beside an old cannon barrel
  const a: P2 = [-39.68, -28], b: P2 = [-36.76, -33.01], f = new Frame(a, b, city.ground(-39.6, -30.6)), cv = document.createElement('canvas'); cv.width = 384; cv.height = 512; const x = cv.getContext('2d')!
  x.fillStyle = '#7f7a74'; x.fillRect(0, 0, 384, 512); for (let i = 0; i < 5200; i++) { const v = 95 + hash(i) * 70; x.fillStyle = `rgba(${v},${v * 0.96},${v * 0.92},.35)`; x.fillRect(hash(i + 9000) * 384, hash(i + 19000) * 512, 2 + hash(i) * 4, 2 + hash(i + 3) * 3) }
  const band = (w: number, col: string) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(86, 470); x.bezierCurveTo(30, 260, 60, 60, 190, 52); x.bezierCurveTo(330, 60, 360, 260, 300, 440); x.bezierCurveTo(270, 500, 190, 440, 180, 330); x.bezierCurveTo(176, 240, 250, 210, 240, 150); x.stroke() }; band(46, '#5a2c22'); band(38, '#7f7a74')
  x.strokeStyle = '#64301f'; x.lineWidth = 4.5; const along = (t: number) => { const B = (p: number[], u: number) => (1 - u) ** 3 * p[0] + 3 * (1 - u) ** 2 * u * p[1] + 3 * (1 - u) * u * u * p[2] + u ** 3 * p[3], q = t < 0.5 ? [[86, 30, 60, 190], [470, 260, 60, 52]] : [[190, 330, 360, 300], [52, 60, 260, 440]], u = t < 0.5 ? t * 2 : t * 2 - 1; return [B(q[0], u), B(q[1], u), B(q[0], u + 0.02), B(q[1], u + 0.02)] }
  for (let i = 1; i < 34; i++) { const [px, py, qx, qy] = along(i / 34), an = Math.atan2(qy - py, qx - px); x.save(); x.translate(px, py); x.rotate(an); x.beginPath(); x.moveTo(0, -17); x.lineTo(0, 17); const k = Math.floor(hash(i * 5) * 5); if (k < 4) { x.moveTo(0, -14 + k * 5); x.lineTo(9, -6 + k * 5) } if (k % 2) { x.moveTo(0, -4); x.lineTo(9, 5) } if (k === 2) { x.moveTo(-8, 4); x.lineTo(8, -4) } x.stroke(); x.restore() }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = mat.plain(t), sh = new THREE.Shape(); sh.moveTo(-0.55, 0); sh.lineTo(0.52, 0.05); sh.lineTo(0.60, 0.9); sh.quadraticCurveTo(0.45, 1.5, 0.05, 1.52); sh.quadraticCurveTo(-0.48, 1.42, -0.60, 0.8); sh.lineTo(-0.55, 0)
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.10, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), p = g.getAttribute('position'), uv: number[] = []; for (let i = 0; i < p.count; i++) uv.push((p.getX(i) + 0.62) / 1.24, p.getY(i) / 1.54); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const q = new THREE.Mesh(g, m); q.applyMatrix4(f.at(0.72, 0.25, 0.0).multiply(new THREE.Matrix4().makeScale(0.62, 0.70, 0.8))); q.receiveShadow = true; group.add(q)
  const can = new THREE.LatheGeometry([[0.0, 0], [0.17, 0], [0.17, 0.12], [0.145, 0.16], [0.12, 0.9], [0.145, 0.95], [0.11, 1.0], [0.09, 1.5], [0.12, 1.55], [0.0, 1.55]].map(v => new THREE.Vector2(v[0], v[1])), 16); can.applyMatrix4(f.at(0.02, 0, 0.14).multiply(new THREE.Matrix4().makeScale(0.8, 0.72, 0.8))); s.iron.push(can)
}

/** Church towers and the City Hall on the horizon, at their real positions and heights. */
function skyline(s: Site, city: City) {
  const tower = (p: P2, g: number, w: number, h: number, col: string, kind = 1, r = 0.3) => { const c = Math.cos(r) * w / 2, d = Math.sin(r) * w / 2, T: P2[] = [[p[0] - c + d, p[1] - d - c], [p[0] + c + d, p[1] + d - c], [p[0] + c - d, p[1] + d + c], [p[0] - c - d, p[1] - d + c]]; ringWalls(s, T, city, { base: g, eave: h, col: C(col), seed: 71, kind, ground: () => g }); for (const [a, b] of edges(T)) { const f = new Frame(a, b, g); s.arch(f, f.L / 2, h - w * 0.75, w * 0.24, w * 0.55, { trim: STONE, bars: 1 }) } return T3(p[0], g + h, -p[1], r) }
  const spike = (m: THREE.Matrix4, r: number, h: number, col = COPPER) => s.spire([r, r * 0.8, r * 0.44, r * 0.2, 0.05], [0, h * 0.08, h * 0.42, h * 0.75, h], m, 8, col)
  { const m = tower([-556, 684], 9.6, 13, 58, '#8f4a35'); spike(m, 8.6, 52); }                                   // Klara
  { const m = tower([-215, -676], 24, 10, 26, '#D9A765', 0); s.spire([7, 6.4, 5, 3, 2.6, 2.6, 3, 1.6, 0.1], [0, 1.6, 3.4, 4.6, 5, 9, 9.4, 12, 19], m, 8) }                       // Maria Magdalena
  { const g = 35.4, m = T3(423, g + 24, 884, 0.2); s.ring(s.t, [11, 11], [-4, 9], m, 8, { color: C('#E4C27E') }); s.spire([12, 11.8, 10.6, 8, 4.6, 2.6, 2.4, 2.4, 3, 1.4, 0.1], [9, 10.5, 15, 19.5, 22.5, 23.6, 24, 28.4, 28.8, 31.5, 38], m, 8, C('#3b3f42')) } // Katarina
  { const m = tower([-36, 602], 7, 10, 30, '#A8452F', 0); s.spire([7, 6.2, 4.6, 2.8, 2.4, 2.4, 2.8, 1.2, 0.1], [0, 1.4, 3.2, 4.4, 4.8, 9, 9.4, 12, 20], m, 8) }                      // Jakob
  { const m = T3(550, 15.3 + 26, -1144, 0.2); s.ring(s.t, [13, 13], [-10, 3], m, 8, { color: C('#E3C48C') }); s.spire([14, 13.4, 11, 7.4, 3, 2.6, 2.6, 0.1], [3, 5, 12, 17.5, 20.5, 21, 25, 33], m, 8) } // Hedvig Eleonora
  { const g = 33, m = T3(1006, g + 38, 1415, 0.3); s.ring(s.t, [9, 9], [-24, 4], m, 8, { color: C('#B5795A') }); s.spire([10, 9, 6.6, 3, 2.4, 2.4, 0.1], [4, 8, 14, 18, 18.6, 24, 40], m, 8) }                  // Sofia
  { const g = 2.2, p: P2 = [-868, 262], m = tower(p, g, 15.5, 84, '#8E4331', 1, 0.42); s.ring(s.t, [8.4, 8.4], [0, 1.4], m, 4, { color: C('#7a3a2b') }); s.spire([7.4, 6.6, 5.2, 4.6], [1.4, 4, 6.4, 7], m, 8); s.ring(s.t, [3.6, 3.6], [7, 12.4], m, 8, { color: COPPER }); s.spire([4.6, 4.2, 2.6, 0.6, 0.3], [12.4, 13.2, 15, 16.6, 20], m, 8); const c = new THREE.SphereGeometry(1.1, 12, 9); c.translate(p[0], g + 84 + 20.6, -p[1]); s.gold.push(c) }       // Stadshuset
}

export function buildLandmarks(city: City, mat: Materials, colors: Map<string, [number, number, number]>) {
  const group = new THREE.Group(), palaceHill = new THREE.Group(), church = new THREE.Group(), rest = new THREE.Group(), anims: ((t: number) => void)[] = [], circles: [number, number, number][] = [], seats: Seat[] = [], s = new Site(mat), hill = new Site(mat), kirk = new Site(mat), by = (k: string) => city.d.buildings.find(b => b.lm === k)!
  storkyrkan(kirk, by('storkyrkan'), city); palace(hill, by('slottet'), city.d.parts.slottet, city, anims, palaceHill); tyska(s, by('tyska'), city); riddarholm(s, by('riddarholm'), city); borshuset(s, by('borshuset'))
  gableHouse(s, city, [-17.5, -14.17], [-19.45, -7.03], '#A5402A', 'step', true, 61, 4); gableHouse(s, city, [-19.45, -7.03], [-21.9, -0.77], '#C98A3F', 'curve', false, 62, 4)
  skyline(s, city); square(s, city, circles, seats); monuments(s, hill, city, circles); runestone(city, rest, mat, s)
  for (const [k, c] of [['storkyrkan', '#E3BF92'], ['slottet', '#B58E70'], ['tyska', '#9B4F38'], ['riddarholm', '#A35F48']]) colors.set(by(k).id, C(c) as P3)
  void WHITE; void GRANITE; s.build(rest); hill.build(palaceHill); kirk.build(church); group.add(palaceHill, church, rest)
  return { group, palaceHill, church, rest, anims, circles, seats, ranged: [] as THREE.Object3D[] }
}
