import * as THREE from 'three'
import { hash, type City, type RoofFace } from '../core/data'
import { HAND } from '../core/device'
import { archPath, Geo, Kit, Scatter, T3 } from './builder'
import type { DoorSpot } from './christmas'
import type { Materials } from './materials'

const C = (h: string) => { const c = new THREE.Color(h); return [c.r, c.g, c.b] as [number, number, number] }
const WALLS = ['#D9A552', '#CE9546', '#DDB064', '#C98B43', '#C77A45', '#B7653D', '#AE5538', '#A2472F', '#CB9A80', '#C08870', '#E0CB9C', '#D8BD88', '#CABB9C', '#BDAE94', '#A5764F', '#E2C27E', '#D2A05A', '#C98350'].map(C)
const FRAMES = ['#4a2f20', '#5d2a1d', '#2f3d33', '#c9bfa8', '#74532f', '#33291f', '#6f3324'].map(C)
const DOORS = ['#3a2618', '#24362c', '#521f16', '#5f3f22', '#1f2c3a', '#2c2019', '#6a3a1c'].map(C)
const ROOF = { tile: ['#8A4A34', '#94533B', '#7D4232', '#865040'].map(C), metal: ['#2B2B2E', '#343336', '#26282B', '#3B3634'].map(C), copper: ['#6FA08C', '#7BAA94', '#649583'].map(C) }
export const pick = <T,>(a: T[], r: number) => a[Math.min(a.length - 1, Math.floor(r * a.length))]
const mul = (c: number[], f: number) => c.map(v => Math.min(1, v * f)) as [number, number, number]
const mixc = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t) as [number, number, number]

export const wallGeo = () => new Geo({ color: 3, aA: 4, aWin: 4, aSt: 4, aSz: 3 })
export const roofGeo = () => new Geo({ color: 3, aR: 4 })
export const trimGeo = () => new Geo({ color: 3 })

export interface WallOpts { base: number; eave: number; col: number[]; seed: number; kind?: number; margin?: number; bay?: number; n?: number; always?: boolean; gh?: number; sh?: number; k?: number; w?: number; h?: number; bottom?: number; ground?: (x: number, n: number) => number }
/** One façade plane from a to b (map coordinates, outside on the right-hand side). */
export function addWall(g: Geo, a: ArrayLike<number>, b: ArrayLike<number>, o: WallOpts) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.02) return
  const dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L, n = [dy, 0, dx], seg = o.ground ? Math.max(1, Math.ceil(L / 4)) : 1
  const win = [o.margin ?? 0, o.bay ?? 1, o.n ?? 0, o.always ? 1 : 0], st = [o.gh ?? 4, o.sh ?? 3.2, o.k ?? 0, o.seed % 997], sz = [o.w ?? 1.1, o.h ?? 1.7, o.kind ?? 0]
  let p0 = -1, p1 = -1
  for (let i = 0; i <= seg; i++) {
    const s = L * i / seg, x = a[0] + dx * s, y = a[1] + dy * s, gr = o.ground ? o.ground(x + dy * 0.4, y - dx * 0.4) : o.base, bot = o.bottom ?? gr - 0.8
    const at = (h: number) => ({ color: o.col, aA: [s, h - o.base, gr - o.base, o.eave], aWin: win, aSt: st, aSz: sz })
    const q0 = g.vert([x, bot, -y], n, at(bot)), q1 = g.vert([x, o.base + o.eave, -y], n, at(o.base + o.eave))
    if (i) g.quad(p0, q0, q1, p1)
    p0 = q0; p1 = q1
  }
}
export function addRoof(g: Geo, faces: RoofFace[], z0: number, col: number[], kind: number, seed: number) {
  for (const f of faces) {
    const [dx, dy] = f.d, l = Math.hypot(f.s, 1), n = [f.s * dy / l, 1 / l, f.s * dx / l], i0 = g.count
    for (let i = 0; i < f.v.length; i += 3) { const x = f.v[i], y = f.v[i + 1]; g.vert([x, z0 + f.v[i + 2], -y], n, { color: col, aR: [x * dx + y * dy, (-x * dy + y * dx) * l, kind, seed % 97] }) }
    for (let i = 0; i < f.t.length; i += 3) {
      const [a, b, c] = [f.t[i], f.t[i + 1], f.t[i + 2]], s = (f.v[b * 3] - f.v[a * 3]) * (f.v[c * 3 + 1] - f.v[a * 3 + 1]) - (f.v[b * 3 + 1] - f.v[a * 3 + 1]) * (f.v[c * 3] - f.v[a * 3])
      if (s > 0) g.idx.push(i0 + a, i0 + b, i0 + c); else g.idx.push(i0 + a, i0 + c, i0 + b)
    }
  }
}
/** Offsets a ring outwards by d (per edge), with mitred corners. */
export function offsetRing(r: number[][], d: number[]): number[][] {
  const m = r.length
  return r.map((p, i) => {
    const a = r[(i + m - 1) % m], b = r[(i + 1) % m], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1
    const n1 = [(p[1] - a[1]) / l1, -(p[0] - a[0]) / l1], n2 = [(b[1] - p[1]) / l2, -(b[0] - p[0]) / l2], d1 = d[(i + m - 1) % m], d2 = d[i]
    const cr = n1[0] * n2[1] - n1[1] * n2[0]
    if (Math.abs(cr) < 0.2) { const e = Math.max(d1, d2); return [p[0] + (n1[0] + n2[0]) / 2 * e, p[1] + (n1[1] + n2[1]) / 2 * e] }
    const x = (d1 * n2[1] - d2 * n1[1]) / cr, y = (n1[0] * d2 - n2[0] * d1) / cr, q = Math.hypot(x, y), mx = Math.max(d1, d2) * 2.2
    return q > mx ? [p[0] + x / q * mx, p[1] + y / q * mx] : [p[0] + x, p[1] + y]
  })
}
/** Sweeps a moulding [out, up] along a ring; flag 1 edges (party walls) are left out. */
export function moulding(g: Geo, ring: number[][], skip: (i: number) => boolean, y: number, prof: [number, number][], col: number[]) {
  const rings = prof.map(([o]) => offsetRing(ring, ring.map((_, i) => skip(i) ? 0.001 : o)))
  for (let i = 0; i < ring.length; i++) {
    if (skip(i)) continue
    const j = (i + 1) % ring.length
    for (let k = 0; k + 1 < prof.length; k++) { const a = rings[k][i], b = rings[k][j], c = rings[k + 1][j], d = rings[k + 1][i]; g.face([[a[0], y + prof[k][1], -a[1]], [b[0], y + prof[k][1], -b[1]], [c[0], y + prof[k + 1][1], -c[1]], [d[0], y + prof[k + 1][1], -d[1]]], { color: col }) }
  }
}
export function box(g: Geo, m: THREE.Matrix4, w: number, h: number, d: number, attrs: Record<string, ArrayLike<number>>, bottom = false) {
  const v = new THREE.Vector3(), p = (x: number, y: number, z: number) => { v.set(x * w / 2, y * h, z * d / 2).applyMatrix4(m); return [v.x, v.y, v.z] }
  g.face([p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1)], attrs); g.face([p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1)], attrs); g.face([p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1)], attrs)
  g.face([p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1)], attrs); g.face([p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)], attrs); if (bottom) g.face([p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1)], attrs)
}

// ---------------------------------------------------------------- joinery kits (unit size, scaled per instance)
export const WW = 1.15, WH = 1.75
export function windowKit() {
  const k = new Kit(), w = WW, h = WH
  if (HAND) {
    for (const s of [-1, 1]) k.box(0.13, h + 0.26, 0.05, s * (w / 2 + 0.065), 0, 0.02, 0, false, 'xz')
    k.box(w, 0.13, 0.05, 0, h / 2 + 0.065, 0.02, 0, false, 'z'); k.box(w + 0.34, 0.07, 0.12, 0, -h / 2 - 0.085, 0.05, 0)
    for (const s of [-1, 1]) k.box(0.065, h, 0.03, s * (w / 2 - 0.032), 0, 0.022, 1, false, 'z')
    k.box(w, 0.065, 0.03, 0, h / 2 - 0.032, 0.022, 1, false, 'z'); k.box(w, 0.07, 0.03, 0, -h / 2 + 0.035, 0.022, 1, false, 'z'); k.box(0.085, h, 0.034, 0, 0, 0.022, 1, false, 'z')
    for (const y of [h / 6, -h / 6]) k.box(w - 0.1, 0.03, 0.03, 0, y, 0.02, 1, false, 'z')
    return k.build()
  }
  for (const s of [-1, 1]) k.box(0.13, h + 0.26, 0.05, s * (w / 2 + 0.065), 0, 0.02, 0)
  k.box(w, 0.13, 0.05, 0, h / 2 + 0.065, 0.02, 0); k.box(w + 0.34, 0.07, 0.12, 0, -h / 2 - 0.085, 0.05, 0)
  for (const s of [-1, 1]) k.box(0.065, h, 0.055, s * (w / 2 - 0.032), 0, 0.022, 1)
  k.box(w, 0.065, 0.055, 0, h / 2 - 0.032, 0.022, 1); k.box(w, 0.07, 0.06, 0, -h / 2 + 0.035, 0.022, 1); k.box(0.085, h, 0.065, 0, 0, 0.022, 1)
  for (const y of [h / 6, -h / 6]) for (const s of [-1, 1]) k.box(w / 2 - 0.1, 0.03, 0.04, s * (w / 4), y, 0.02, 1)
  return k.build()
}
const SW = 1.9, SH = 2.75
function shopKit(door: boolean) {
  const k = new Kit(), o = archPath(SW + 0.44, SH + 0.24, 0.42), i = archPath(SW, SH, 0.36); o.holes.push(i)
  k.shape(o, 0.10, 0)
  const f = archPath(SW, SH, 0.36), fi = archPath(SW - 0.16, SH - 0.09, 0.32); f.holes.push(fi); k.shape(f, 0.05, 1, 0.005)
  k.box(SW, 0.09, 0.06, 0, SH - 0.72, 0.03, 1)
  if (door) { k.box(0.09, SH - 0.7, 0.06, -0.45, (SH - 0.7) / 2, 0.03, 1); k.box(0.09, SH - 0.7, 0.06, 0.45, (SH - 0.7) / 2, 0.03, 1); k.box(0.82, 0.62, 0.05, 0, 0.36, 0.03, 1); for (const s of [-1, 1]) k.box(0.42, 0.55, 0.05, s * 0.72, 0.30, 0.03, 1); k.box(0.03, 0.34, 0.05, 0.34, 1.15, 0.07, 2) }
  else { k.box(SW, 0.62, 0.06, 0, 0.31, 0.025, 1); for (const s of [-1, 1]) k.box(0.05, SH - 0.7, 0.05, s * 0.32, (SH - 0.7) / 2 + 0.2, 0.03, 1); k.box(SW + 0.1, 0.06, 0.14, 0, 0.64, 0.06, 0) }
  return k.build()
}
const DW = 1.42, DH = 2.95
function doorKit() {
  const k = new Kit(), o = archPath(DW + 0.62, DH + 0.34, 0.62), i = archPath(DW, DH, 0.5); o.holes.push(i); k.shape(o, 0.13, 0)
  for (const s of [-1, 1]) { k.box(0.40, 0.30, 0.18, s * (DW / 2 + 0.16), 0.15, 0.09, 3); k.box(0.40, 0.14, 0.18, s * (DW / 2 + 0.155), DH - 0.62, 0.09, 0) }
  k.add(new THREE.CylinderGeometry(0.16, 0.11, 0.42, 4, 1), 0, new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(0, DH + 0.12, 0.10))
  k.box(DW, DH - 0.62, 0.03, 0, (DH - 0.62) / 2, 0.012, 1)
  for (const s of [-1, 1]) { for (const [y, h] of [[0.48, 0.62], [1.12, 0.46], [1.80, 0.70]]) { k.box(0.50, h, 0.03, s * 0.35, y, 0.035, 1); k.box(0.36, h - 0.14, 0.03, s * 0.35, y, 0.055, 1) } k.box(0.035, 0.16, 0.06, s * 0.08, 1.18, 0.07, 2) }
  k.box(0.05, DH - 0.62, 0.05, 0, (DH - 0.62) / 2, 0.035, 1); k.box(DW, 0.09, 0.08, 0, DH - 0.60, 0.03, 1); for (const a of [-0.5, 0, 0.5]) k.add(new THREE.BoxGeometry(0.03, 0.55, 0.04), 1, new THREE.Matrix4().makeRotationZ(a).setPosition(-a * 0.55, DH - 0.36, 0.03))
  k.box(DW + 0.5, 0.17, 0.55, 0, -0.03, 0.22, 3); return k.build()
}
export function dormerKit() {
  const k = new Kit(), w = 1.25, h = 1.45
  k.box(w + 0.22, h, 2.6, 0, h / 2, -1.3, 0)
  const s = new THREE.Shape(); s.moveTo(-w / 2 - 0.24, 0); s.lineTo(w / 2 + 0.24, 0); s.lineTo(0, 0.55); s.lineTo(-w / 2 - 0.24, 0)
  k.shape(s, 2.9, 2, -2.75, h)
  for (const q of [-1, 1]) k.box(0.07, 1.1, 0.06, q * 0.40, 0.76, 0.02, 1)
  k.box(0.87, 0.07, 0.06, 0, 1.30, 0.02, 1); k.box(0.87, 0.07, 0.06, 0, 0.22, 0.02, 1); k.box(0.05, 1.1, 0.06, 0, 0.76, 0.02, 1); k.box(0.8, 0.03, 0.05, 0, 0.86, 0.02, 1)
  return k.build()
}
const SIGNS = ['pretzel', 'key', 'crown', 'boot', 'fish'] as const
function signKit(t: typeof SIGNS[number]) {
  const k = new Kit(), M = (x: number, y: number, rz = 0) => new THREE.Matrix4().makeRotationZ(rz).setPosition(x, y, 0), tor = (r: number, a = 6.284, tube = 0.032) => new THREE.TorusGeometry(r, tube, 6, 18, a)
  if (t === 'pretzel') { k.add(tor(0.15), 0, M(-0.13, 0)); k.add(tor(0.15), 0, M(0.13, 0)); k.add(tor(0.22, 3.4), 0, M(0, -0.02, -0.13)); k.add(new THREE.BoxGeometry(0.42, 0.05, 0.05), 0, M(0, -0.13, 0.5)) }
  else if (t === 'key') { k.add(tor(0.12), 0, M(0, 0.18)); k.add(new THREE.BoxGeometry(0.05, 0.46, 0.05), 0, M(0, -0.16)); k.add(new THREE.BoxGeometry(0.15, 0.05, 0.05), 0, M(0.08, -0.36)); k.add(new THREE.BoxGeometry(0.11, 0.05, 0.05), 0, M(0.06, -0.26)) }
  else if (t === 'crown') { k.add(tor(0.2, 6.284, 0.045), 0, new THREE.Matrix4().makeRotationX(1.57).setPosition(0, -0.12, 0)); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.284; k.add(new THREE.ConeGeometry(0.055, 0.26, 5), 0, new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.2, 0.05, Math.sin(a) * 0.2)) } }
  else if (t === 'boot') { k.add(new THREE.BoxGeometry(0.17, 0.42, 0.11), 0, M(-0.05, 0.06)); k.add(new THREE.BoxGeometry(0.36, 0.13, 0.11), 0, M(0.05, -0.20)); k.add(new THREE.BoxGeometry(0.09, 0.07, 0.11), 0, M(-0.09, -0.29)) }
  else { const s = new THREE.SphereGeometry(0.17, 12, 8); s.scale(1.6, 0.75, 0.4); k.add(s, 0, M(0, 0)); k.add(new THREE.ConeGeometry(0.15, 0.2, 4), 0, M(-0.32, 0, -1.57)) }
  k.add(new THREE.BoxGeometry(0.012, 0.3, 0.012), 0, M(0, 0.42)); return k.build()
}
function bracketKit() { const k = new Kit(); k.box(0.03, 0.03, 0.95, 0, 0, 0.475, 0, true); k.add(new THREE.TorusGeometry(0.3, 0.012, 5, 14, 1.6), 0, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(0, -0.32, 0.34)); k.box(0.07, 0.42, 0.03, 0, -0.12, 0.015, 0); return k.build() }

export interface CityMeshes { group: THREE.Group; ranged: THREE.Object3D[]; anims: ((t: number) => void)[]; spots: DoorSpot[] }

/** Wings of the palace that were not there yet when the old castle stood. */
export const WINGS = [5, 7, 8]
export function buildCity(city: City, mat: Materials, colors: Map<string, [number, number, number]>, wings = false): CityMeshes {
  const group = new THREE.Group(), ranged: THREE.Object3D[] = [], spots: DoorSpot[] = []
  const cell = 88, cells = new Map<string, { w: Geo; r: Geo; t: Geo }>()
  const at = (x: number, y: number) => { const k = Math.floor(x / cell) + ',' + Math.floor(y / cell); let c = cells.get(k); if (!c) cells.set(k, c = { w: wallGeo(), r: roofGeo(), t: trimGeo() }); return c }
  const J = { iTrim: 3, iFrame: 3 }, wins = new Scatter(72, J), glass = new Scatter(72, { iCell: 4, iSize: 2 }), shops = new Scatter(72, J), shopDoors = new Scatter(72, J), doors = new Scatter(72, J), dorm = new Scatter(110, J), anchors = new Scatter(72, {}), pipes = new Scatter(72, {}), brackets = new Scatter(72, {}), signs = SIGNS.map(() => new Scatter(72, {}))
  const custom = new Set(['slottet', 'storkyrkan', 'tyska', 'riddarholm', 'schantz', 'seyfridtz']), gnd = (x: number, y: number) => city.ground(x, y)
  const M = new THREE.Matrix4(), vx = new THREE.Vector3(), vy = new THREE.Vector3(0, 1, 0), vz = new THREE.Vector3()

  for (const [bi, b] of city.d.buildings.entries()) {
    if (WINGS.includes(bi) !== wings) continue; const h = (i: number) => hash(b.seed * 7 + i * 131), s0 = b.seed
    const col = b.lm === 'schantz' ? C('#A33A25') : b.lm === 'seyfridtz' ? C('#C9803C') : b.lm === 'borshuset' ? C('#DDC09C') : b.lm === 'riddarhuset' ? C('#A4553C') : b.id === 'w1097711779' ? C('#7F8A5E') : b.id === 'w170139121' ? C('#93A5B0') : b.col ? mixc(C(b.col), pick(WALLS, h(1)), 0.25) : pick(WALLS, h(1))
    colors.set(b.id, col)
    if (custom.has(b.lm ?? '')) continue
    const g = at(b.rings[0][0][0], b.rings[0][0][1])
    const light = h(2) < 0.7 ? mixc(col, C('#EFE4CC'), 0.62) : mul(col, 0.82), frame = pick(FRAMES, h(3)), doorC = pick(DOORS, h(4)), stoneC = h(5) < 0.6 ? C('#B7A88F') : C('#9A938A')
    const small = b.eave < 5
    const gh = small ? b.eave : Math.min(b.eave - 2.6, b.lm === 'borshuset' ? 5.4 : 3.55 + h(6) * 0.75), k = small ? 0 : Math.max(1, Math.round((b.eave - 0.3 - gh) / (b.lm === 'borshuset' ? 5.0 : 3.12))), sh = small ? 3 : (b.eave - 0.35 - gh) / k
    const ww0 = 1.0 + h(7) * 0.24, wh0 = Math.min(sh * 0.60, 1.62 + h(8) * 0.35), s = 2.15 + h(9) * 0.95
    const roofC = pick(ROOF[b.roof], h(10)), rk = b.roof === 'tile' ? 0 : b.roof === 'metal' ? 1 : 2, eaveY = b.base + b.eave
    const shopE = new Map<string, number[]>(), doorE = new Map<string, number[]>()
    for (const [r, i, a] of b.shops) { const q = r + ',' + i; shopE.set(q, [...shopE.get(q) ?? [], a]) }
    for (const [r, i, a] of b.doors) { const q = r + ',' + i; doorE.set(q, [...doorE.get(q) ?? [], a]) }

    b.rings.forEach((ring, ri) => ring.forEach((a, i) => {
      const c = ring[(i + 1) % ring.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), fl = b.flags[ri][i]; if (L < 0.05) return
      const dx = (c[0] - a[0]) / L, dy = (c[1] - a[1]) / L, nx = dy, ny = -dx
      const midRoof = city.roofAt((a[0] + c[0]) / 2 + nx * 1.4, (a[1] + c[1]) / 2 + ny * 1.4)
      if (fl === 1 && midRoof > eaveY + 1.5) return
      const marg = L < 5 ? 0.3 : 0.55, n = fl === 1 || L < 1.9 || (b.lm === 'borshuset' && fl === 0) ? 0 : Math.max(1, Math.round((L - marg * 2) / (b.lm === 'borshuset' ? 3.4 : s))), bay = n ? (L - marg * 2) / n : 1
      const ww = Math.min(ww0, bay * 0.58), wh = wh0
      addWall(g.w, a, c, { base: b.base, eave: b.eave, col, seed: s0, margin: marg, bay, n: small ? 0 : n, gh, sh, k, w: ww, h: wh, ground: gnd })
      if (!n || fl === 1) return
      vx.set(dx, 0, -dy); vz.set(nx, 0, -ny)
      const put = (al: number, y: number, sx = 1, sy = 1, sz = 1, out = 0) => { M.makeBasis(vx, vy, vz); M.scale(new THREE.Vector3(sx, sy, sz)); M.setPosition(a[0] + dx * al + nx * out, y, -(a[1] + dy * al + ny * out)); return M }
      const J0 = { iTrim: light, iFrame: frame }
      // upper storeys
      for (let q = 0; q < n; q++) {
        const al = marg + (q + 0.5) * bay, px = a[0] + dx * al + nx * 1.6, py = a[1] + dy * al + ny * 1.6, other = city.roofAt(px, py)
        if (!small) for (let t = 1; t <= k; t++) {
          const y = b.base + gh + (t - 0.5) * sh; if (y + 0.4 < other) continue
          const hh = b.lm === 'borshuset' ? (t === 1 ? 2.5 : 1.8) : t === k && k > 2 ? wh * 0.86 : wh
          wins.add(put(al, y, ww / WW, hh / WH), J0)
          glass.add(put(al, y, ww, hh, 1, 0.014), { iCell: [q, t, s0 % 997, 0], iSize: [ww, hh] })
          if (fl === 0 && t > 1 && q % 2 === 0 && h(11) < 0.42 && q + 1 < n) anchors.add(put(al + bay / 2, b.base + gh + (t - 1) * sh, 1, 1, 1, 0.03))
        }
      }
      // ground floor
      const key = ri + ',' + i, sp = shopE.get(key) ?? [], de = (doorE.get(key) ?? []).slice()
      const used: number[] = []
      const rune = b.id === 'w1097711779' && i === 2 // the runestone corner stays bare
      for (const p of de) {
        if (rune && p < 2.6) continue
        const al = Math.max(1.05, Math.min(L - 1.05, p)); if (L < 2.2 || used.some(u => Math.abs(u - al) < 2.2)) continue
        const gy = city.ground(a[0] + dx * al + nx * 0.5, a[1] + dy * al + ny * 0.5), isShop = sp.some(q => Math.abs(q - p) < 4)
        const room = Math.max(1.6, (small ? b.eave : b.base + gh - gy) - 0.35)
        if (isShop) { const f = Math.min(1, room / (SH + 0.25)); shopDoors.add(put(al, gy + 0.05, 1, f), { iTrim: stoneC, iFrame: doorC }); glass.add(put(al, gy + 0.05 + SH * f / 2, SW - 0.1, SH * f - 0.12, 1, 0.012), { iCell: [used.length, 0, s0 % 997, 1], iSize: [SW, SH * f] }) }
        else { const f = Math.min(1, room / (DH + 0.35)); doors.add(put(al, gy + 0.05, Math.min(1, L / 2.6), f), { iTrim: stoneC, iFrame: doorC }); glass.add(put(al, gy + 0.05 + (DH - 0.36) * f, DW * 0.94, 0.46 * f, 1, 0.012), { iCell: [used.length, 0, s0 % 997 + 3, 0], iSize: [DW, 0.5] }) }
        used.push(al); spots.push({ x: a[0] + dx * al, z: -(a[1] + dy * al), h: gy + 0.05, nx, nz: -ny, f: Math.min(1, room / ((isShop ? SH + 0.25 : DH + 0.35))), shop: isShop })
      }
      if (small) { if (L > 3) for (let q = 0; q < n; q++) { const al = marg + (q + 0.5) * bay; if (used.some(u => Math.abs(u - al) < 1.5)) continue; const y = b.base + b.eave * 0.55, hh = Math.min(1.2, b.eave * 0.4); if (y + 0.3 < city.roofAt(a[0] + dx * al + nx * 1.6, a[1] + dy * al + ny * 1.6)) continue; wins.add(put(al, y, 0.9, hh / WH), J0); glass.add(put(al, y, WW * 0.9, hh, 1, 0.014), { iCell: [q, 0, s0 % 997, 0], iSize: [1, hh] }) } return }
      for (let q = 0; q < n; q++) {
        const al = marg + (q + 0.5) * bay; if (used.some(u => Math.abs(u - al) < (sp.length ? 2.15 : 1.75)) || (rune && al < 2.6)) continue
        const px = a[0] + dx * al + nx * 1.6, py = a[1] + dy * al + ny * 1.6; if (city.roofAt(px, py) > b.base + 2.5) continue
        const gy = city.ground(a[0] + dx * al + nx * 0.5, a[1] + dy * al + ny * 0.5), top = b.base + gh - 0.3, room = top - gy
        const near = sp.some(p => Math.abs(p - al) < Math.max(4.5, bay * 1.6))
        if (near && fl === 0 && room > 2.5 && bay > 2.0 && al > 1.25 && al < L - 1.25) {
          const f = Math.min(1, room / (SH + 0.25)), sw = Math.min(1, (bay - 0.35) / (SW + 0.44)); shops.add(put(al, gy + 0.04, sw, f), { iTrim: stoneC, iFrame: doorC })
          glass.add(put(al, gy + 0.04 + (SH * f + 0.6) / 2, (SW - 0.1) * sw, SH * f - 0.72, 1, 0.012), { iCell: [q, 0, s0 % 997, 1], iSize: [SW * sw, SH * f - 0.7] }); used.push(al)
          if (hash(s0 + q * 17 + i) < 0.34) { const y = Math.min(top + 0.05, gy + 3.25), o = al + bay / 2 < L - 0.4 ? al + bay / 2 : al - bay / 2; brackets.add(put(o, y)); signs[Math.floor(hash(s0 + q) * SIGNS.length)].add(T3(a[0] + dx * o + nx * 0.8, y - 0.58, -(a[1] + dy * o + ny * 0.8), Math.atan2(nx, -ny) + Math.PI / 2)) }
          continue
        }
        const hh = Math.min(1.5, room - 1.45); if (hh < 0.6) continue
        const y = gy + 1.25 + hh / 2 + Math.max(0, room - 1.45 - hh - 0.35) * 0.5
        wins.add(put(al, y, ww / WW, hh / WH), { iTrim: light, iFrame: frame }); glass.add(put(al, y, ww, hh, 1, 0.014), { iCell: [q, 0, s0 % 997, 0], iSize: [ww, hh] })
      }
      if (fl === 0 && L > 4.5 && h(12) < 0.8) { const y0 = city.ground(a[0] + dx * 0.25 + nx * 0.3, a[1] + dy * 0.25 + ny * 0.3) + 0.3; if (b.flags[ri][(i + ring.length - 1) % ring.length] === 1 || h(13) < 0.4) pipes.add(put(0.22, y0, 1, eaveY - 0.5 - y0, 1, 0.09)) }
    }))
    // gables, roof, cornice
    for (let i = 0; i < b.gab.length; i += 6) { const [x1, y1, z1, x2, y2, z2] = b.gab.slice(i, i + 6); const A = { color: col, aA: [0, b.eave, -20, b.eave + 30], aWin: [0, 1, 0, 0], aSt: [4, 3, 0, s0 % 997], aSz: [1, 1, 0] }; const L = Math.hypot(x2 - x1, y2 - y1); g.w.face([[x1, eaveY - 0.05, -y1], [x2, eaveY - 0.05, -y2], [x2, eaveY + z2, -y2], [x1, eaveY + z1, -y1]], A); for (let q = 0; q < 4; q++) { const d = g.w.att.aA.d, o = d.length - 16 + q * 4; d[o] = q === 0 || q === 3 ? 0 : L; d[o + 1] = q < 2 ? b.eave : b.eave + (q === 2 ? z2 : z1) } }
    addRoof(g.r, b.rf, eaveY, roofC, rk, s0)
    b.rings.forEach((ring, ri) => {
      const sk = (i: number) => b.flags[ri][i] === 1; if (ring.length < 3) return
      const big = small ? 0.5 : 1, tc = h(14) < 0.55 ? light : mul(col, 0.92)
      moulding(g.t, ring, sk, eaveY, [[0.0, -0.52 * big], [0.09, -0.48 * big], [0.09, -0.36 * big], [0.19, -0.28 * big], [0.33 * big, -0.2 * big], [0.33 * big, -0.03]], tc)
      moulding(g.t, ring, sk, eaveY, [[0.33 * big, -0.03], [0.41 * big, -0.03], [0.41 * big, 0.05], [0.0, 0.10]], rk === 2 ? ROOF.copper[0] : ROOF.metal[1])
      if (!small && h(15) < 0.5) moulding(g.t, ring, i => sk(i) || b.flags[ri][i] === 2, b.base + gh, [[0.0, -0.10], [0.07, -0.07], [0.07, 0.05], [0.0, 0.10]], tc)
    })
    for (let i = 0; i < b.chim.length; i += 4) { const [x, y, z, r] = b.chim.slice(i, i + 4), q = hash(s0 + i), w = 0.95 + q * 0.8, cc = q < 0.45 ? C('#8A4632') : mixc(col, C('#C9BCA2'), 0.4), m = T3(x, eaveY + z - 1.2, -y, r); box(g.t, m, w, 2.7, 0.68, { color: cc }); box(g.t, m.clone().multiply(T3(0, 2.6, 0)), w + 0.16, 0.16, 0.84, { color: mul(cc, 0.8) }, true); const np = Math.round(w / 0.45); for (let p = 0; p < np; p++) box(g.t, m.clone().multiply(T3((p + 0.5) / np * w - w / 2, 2.75, 0)), 0.2, 0.3, 0.2, { color: C('#6d3a28') }) }
    for (let i = 0; i < b.dorm.length; i += 4) { const [x, y, z, r] = b.dorm.slice(i, i + 4), ox = -Math.cos(r), oy = -Math.sin(r), ry = Math.atan2(ox, -oy); dorm.add(T3(x, eaveY + z - 0.12, -y, ry), { iTrim: mixc(roofC, [0.05, 0.05, 0.05], 0.2), iFrame: h(3) < 0.5 ? frame : C('#C9BFA8') }); glass.add(T3(x + ox * 0.02, eaveY + z - 0.12 + 0.76, -(y + oy * 0.02), ry, 0.8, 1.08, 1), { iCell: [i, 9, s0 % 997, 0], iSize: [0.8, 1.05] }) }
  }
  for (const c of cells.values()) for (const [geo, m] of [[c.w, mat.wall], [c.r, mat.roof], [c.t, mat.trim]] as [Geo, THREE.Material][]) { const g = geo.build(); if (!g) continue; const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; me.matrixAutoUpdate = false; group.add(me) }
  const quad = new THREE.PlaneGeometry(1, 1), one = (g: THREE.BufferGeometry) => { g.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count), 1)); return g }
  const near = (list: THREE.InstancedMesh[]) => { for (const m of list) { group.add(m); ranged.push(m) } }
  near(wins.build(windowKit(), mat.joinery, { range: 150 })); near(glass.build(quad, mat.glass, { range: 150 })); near(shops.build(shopKit(false), mat.joinery, { range: 150 })); near(shopDoors.build(shopKit(true), mat.joinery, { range: 150 })); near(doors.build(doorKit(), mat.joinery, { range: 150 }))
  for (const m of dorm.build(dormerKit(), mat.joinery, { cast: true })) group.add(m)
  const pipe = new THREE.CylinderGeometry(0.05, 0.05, 1, 7, 1, true); pipe.translate(0, 0.5, 0); near(pipes.build(one(pipe), mat.iron, { range: 90 }))
  near(anchors.build(one(new THREE.BoxGeometry(0.045, 0.62, 0.04)), mat.iron, { range: 80 })); near(brackets.build(bracketKit(), mat.iron, { range: 90 })); signs.forEach((q, i) => near(q.build(signKit(SIGNS[i]), mat.gold, { range: 90 })))
  return { group, ranged, anims: [], spots }
}

/** The districts across the water, simpler but lit by the same sun and with the same evening windows. */
export function buildBackdrop(city: City, mat: Materials) {
  const group = new THREE.Group(), cells = new Map<string, { w: Geo; r: Geo }>()
  for (const [g, H, r, ring, mesh] of city.d.backdrop) {
    const cx = ring[0], cy = ring[1], k = Math.floor(cx / 700) + ',' + Math.floor(cy / 700); let c = cells.get(k); if (!c) cells.set(k, c = { w: wallGeo(), r: roofGeo() })
    const h = (i: number) => hash(r * 13 + i * 7), col = mixc(pick(WALLS, h(1)), C('#CFC3AE'), h(2) * 0.5), n = ring.length / 2, kk = Math.max(1, Math.round((H - 4) / 3.4)), sh = Math.max(2.4, (H - 4.2) / kk)
    for (let i = 0; i < n; i++) { const a = [ring[i * 2], ring[i * 2 + 1]], b = [ring[(i + 1) % n * 2], ring[(i + 1) % n * 2 + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(0, Math.floor((L - 1) / 3)); addWall(c.w, a, b, { base: g, eave: H, col, seed: r, margin: 0.5, bay: m ? (L - 1) / m : 1, n: m, always: true, gh: 4, sh, k: kk, w: 1.25, h: 1.9, bottom: g - 6 }) }
    const rc = h(3) < 0.4 ? pick(ROOF.tile, h(4)) : h(3) < 0.85 ? pick(ROOF.metal, h(4)) : pick(ROOF.copper, h(4))
    if (mesh) for (const [v, t] of mesh) { const i0 = c.r.count, p = (i: number) => new THREE.Vector3(v[t[i] * 3], v[t[i] * 3 + 2], -v[t[i] * 3 + 1]), nn = p(1).sub(p(0)).cross(p(2).sub(p(0))).normalize(); if (nn.y < 0) nn.negate(); for (let i = 0; i < v.length; i += 3) c.r.vert([v[i], g + H + v[i + 2], -v[i + 1]], [nn.x, nn.y, nn.z], { color: rc, aR: [v[i], v[i + 1], 1, r % 97] }); for (const i of t) c.r.idx.push(i0 + i) }
    else { const pts = Array.from({ length: n }, (_, i) => new THREE.Vector2(ring[i * 2], ring[i * 2 + 1])), i0 = c.r.count; for (const p of pts) c.r.vert([p.x, g + H, -p.y], [0, 1, 0], { color: rc, aR: [p.x, p.y, 1, r % 97] }); for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) c.r.idx.push(i0 + t[0], i0 + t[1], i0 + t[2]) }
  }
  for (const c of cells.values()) for (const [geo, m] of [[c.w, mat.wall], [c.r, mat.roof]] as [Geo, THREE.Material][]) { const g = geo.build(); if (g) { const me = new THREE.Mesh(g, m); me.matrixAutoUpdate = false; group.add(me) } }
  return group
}
