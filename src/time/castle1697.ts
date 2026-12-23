// Tre Kronor, the castle that stood where the royal palace stands now, on the afternoon it burned: 7 May 1697.
// Known from paintings, drawings and accounts: the main castle round a small yard, the hall with its great gable in the west, the round keep with three gilded crowns,
// spires on the towers, a lower yard to the north, and a new north wing by Tessin. Exact sizes, windows and the wall in front are interpretation.
import * as THREE from 'three'
import { clamp, hash, smooth, type City } from '../core/data'
import { G, makeFields } from '../render/lighting'
import { T3 } from '../world/builder'
import { box, WINGS } from '../world/buildings'
import { edges, finial, Frame } from '../world/landmarks'
import type { Materials } from '../world/materials'
import { medievalChurch } from './church'
import type { Past } from './era'
import { Blaze, Books, Sparks } from './fire'
import { C, LIME, OAK, Old, type P2, skyLight, tone } from './old'
import { Smoke } from './smoke'

const O: P2 = [28, 114], U: P2 = [0.857, 0.515], V: P2 = [-0.515, 0.857]
/** A place in the castle: metres along its south front, and metres north from it. */
export const inCastle = (u: number, v: number): P2 => [O[0] + U[0] * u + V[0] * v, O[1] + U[1] * u + V[1] * v]
const rect = (u0: number, v0: number, u1: number, v1: number): P2[] => [inCastle(u0, v0), inCastle(u1, v0), inCastle(u1, v1), inCastle(u0, v1)]
const PLASTER = C('#bdb29c'), PALE = C('#c9bfaa'), GREEN = C('#4b5b51'), DARK = C('#363d39'), OCHRE = C('#978c77'), TILE = C('#83503c'), BASE = 12.4, ANGLE = Math.atan2(U[1], U[0])

export async function castle1697(city: City, mat: Materials, wait: () => Promise<void>): Promise<Past> {
  const group = new THREE.Group(), now = city.layer(), roof = now.roof.slice(), T = city.terrain
  // today's palace, church and wings are taken off the map first
  const clear = (ring: number[][]) => { const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]); for (let y = Math.floor(Math.min(...ys)) - 1; y <= Math.max(...ys) + 1; y++) for (let x = Math.floor(Math.min(...xs)) - 1; x <= Math.max(...xs) + 1; x++) { const k = city.cell(x + 0.5, y + 0.5); if (k >= 0) roof[k] = T[k] } }
  const gone = city.d.buildings.map((b, i) => b.lm === 'slottet' || b.lm === 'storkyrkan' || WINGS.includes(i)); city.d.buildings.forEach((b, i) => { if (gone[i]) clear(b.rings[0]) })
  const k = new Old(mat, city, roof); medievalChurch(k, city, false); await wait()

  // ---- the main castle
  const range = (u0: number, v0: number, u1: number, v1: number, eave: number, o: { along?: boolean; pitch?: number; col?: number[]; kind?: number; roof?: 'copper' | 'tile' | 'lead'; rc?: number[]; gable?: 'step' | 'plain'; seed: number }) => { const p = rect(u0, v0, u1, v1), g = p.reduce((s, q) => s + k.gnd(...q) / 4, 0); k.house(p, o.along === false ? V : U, { seed: o.seed, eave: eave + BASE - g, pitch: o.pitch ?? 0.86, col: o.col ?? PLASTER, kind: o.kind ?? 0, roof: o.roof ?? 'copper', roofCol: o.rc ?? GREEN, gable: o.gable ?? 'plain', bare: true, free: true }); k.wall(p) }
  /** Rows of windows on one side. `side`: 0 south, 1 east, 2 north, 3 west. */
  const face = (u0: number, v0: number, u1: number, v1: number, side: number) => { const p = rect(u0, v0, u1, v1), e = edges(p)[side]; return new Frame(e[0], e[1], BASE) }
  const rows = (f: Frame, ys: number[], step: number, o: { w?: number; h?: number[]; from?: number; to?: number; skip?: (s: number, i: number) => boolean; ped?: number } = {}) => { const a = o.from ?? 1.2, b = o.to ?? f.L - 1.2, n = Math.max(1, Math.round((b - a) / step)); for (let i = 0; i < n; i++) ys.forEach((y, j) => { const s = a + (i + 0.5) * (b - a) / n; if (o.skip?.(s, j)) return; k.window(f, s, y, o.w ?? 1.25, o.h?.[j] ?? 2.0, { trim: C('#b9a98c'), frame: OAK, pediment: j === o.ped ? 1 : 0, id: Math.round(s * 3 + y) }) }) }
  const S = 17, W = 20.5
  range(13, 0, 75, 13, S, { seed: 501 }); range(0, 0, 14, 60, W, { along: false, pitch: 1.0, gable: 'step', seed: 502, col: PALE }); range(62, 13, 75, 60, 15.5, { along: false, seed: 503 }); range(14, 48, 62, 60, 14.5, { seed: 504 }); await wait()
  { const f = face(13, 0, 75, 13, 0); rows(f, [3.0, 7.4, 12.2], 4.1, { h: [1.5, 2.0, 2.7], from: 3, to: 56, ped: 2 }); for (const y of [5.3, 9.7]) box(k.t, f.at(f.L / 2, y, 0.05), f.L, 0.28, 0.22, { color: tone(PLASTER, 0.86) }, true); box(k.t, f.at(f.L / 2, S - 0.5, 0.12), f.L, 0.5, 0.36, { color: tone(PLASTER, 0.92) }, true); for (let i = 0; i < 9; i++) lucarne(k, f, 5 + i * 6.1, S, 0.86, i) }
  // the great gable of the Hall of State
  { const f = face(0, 0, 14, 60, 0); for (const [y, h] of [[3.0, 1.5], [7.4, 2.0]]) for (const s of [3.4, 7, 10.6]) k.window(f, s, y, 1.25, h, { trim: C('#b9a98c'), frame: OAK, id: 3 }); for (const s of [3.5, 10.5]) k.arch(f, s, 11.6, 1.9, 6.4, { trim: C('#b9a98c'), bars: 3 }); k.arch(f, 7, 11.6, 2.3, 7.6, { trim: C('#b9a98c'), bars: 3 }); k.arch(f, 7, 22.4, 1.7, 3.2, { trim: C('#b9a98c'), bars: 2 }); for (const s of [3.9, 10.1]) k.window(f, s, 23.2, 1.0, 1.5, { trim: C('#b9a98c'), frame: OAK, id: 5 }); k.window(f, 7, 28.6, 0.9, 1.4, { trim: C('#b9a98c'), frame: OAK, id: 6 }); for (const y of [9.9, W + 0.2]) box(k.t, f.at(f.L / 2, y, 0.05), f.L, 0.32, 0.26, { color: tone(PALE, 0.86) }, true); finial(k, ...inCastle(7, 0.1), BASE + W + 11.2, 1.6, true) }
  { const f = face(0, 0, 14, 60, 3); rows(f, [3.0, 7.4], 4.6, { h: [1.5, 2.0] }); for (let i = 0; i < 9; i++) k.arch(f, 4 + i * 6.5, 11.6, 1.9, 6.4, { trim: C('#b9a98c'), bars: 3 }) }
  { const f = face(62, 0, 75, 60, 1); rows(f, [3.0, 7.0, 11.4], 4.3, { h: [1.5, 2.0, 2.4], from: 14 }) }
  // towers with dark onion spires
  tower(k, -9, 1, 9, 27, 0); tower(k, -8, 50, 10, 25, 1); tower(k, 68, 54, 11, 24, 1); tower(k, 69, -5, 13, 27, 2); await wait()
  // ---- lower down: the great yard to the north, Tessin's new wing, and the long kitchen range towards the water
  range(0, 62, 11, 148, 10, { along: false, seed: 505, roof: 'tile', rc: TILE }); range(98, 14, 109, 148, 10, { along: false, seed: 506, roof: 'tile', rc: TILE }); range(-6, 148, 112, 163, 17, { seed: 507, pitch: 0.22, roof: 'lead', col: C('#c2ad86') }); range(84, 1, 168, 12, 9, { seed: 508, roof: 'tile', rc: TILE, pitch: 0.95 })
  { const f = face(84, 1, 168, 12, 0); rows(f, [2.4, 6.2], 4.4, { h: [1.4, 1.8] }); for (let i = 0; i < 10; i++) lucarne(k, f, 5 + i * 8, 9, 0.95, i + 20) } { const f = face(-6, 148, 112, 163, 0); rows(f, [4, 9, 13.5], 5.2) } await wait()

  // ---- the keep, with the three crowns
  const kc = inCastle(39, 31), KM = T3(kc[0], BASE, -kc[1]); k.drum(KM, [8.4, 8.1, 7.9, 7.9, 9.4, 9.4, 9.0], [-3, 4, 12, 34.6, 36, 42.4, 42.6], PALE, 0, 48, 9)
  for (const [y, r] of [[12, 8.15], [24, 8.05], [34.3, 8.2], [42.4, 9.75]]) k.ring(k.t, [r - 0.4, r, r, r - 0.4], [y - 0.05, y, y + 0.4, y + 0.45], KM, 48, { color: tone(PALE, 0.86) }); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + 0.1, at = (r: number, y: number) => KM.clone().multiply(new THREE.Matrix4().makeRotationY(a)).multiply(T3(0, y, r)); const F = { at: (_s: number, y: number, o = 0) => at(9.42 + o, y) } as Frame; k.window(F, 0, 39.4, 1.5, 2.6, { trim: C('#b9a98c'), frame: OAK, id: i }); if (i % 2) for (const [y, r] of [[8, 8.0], [16, 7.9], [28, 7.9]]) { const F2 = { at: (_s: number, y2: number, o = 0) => at(r + 0.03 + o, y2) } as Frame; k.window(F2, 0, y, 0.95, 1.5, { trim: C('#b9a98c'), frame: OAK, id: i + 30 }) } }
  for (let i = 0; i < 24; i++) k.block(KM.clone().multiply(new THREE.Matrix4().makeRotationY(i / 24 * 6.283)).multiply(T3(0, 42.6, 9.1)), 1.3, 1.1, 0.5, PALE, 0)
  k.raise(circle(kc, 8), () => BASE + 43)
  // everything above the gallery can fall
  const top = new Old(mat, city, roof), TM = T3(kc[0], BASE, -kc[1]); top.cone([8.6, 8.3, 7.2, 4.9, 3.5, 3.0], [42.6, 44.4, 47.2, 50.2, 51.6, 52.4], TM, 32, 'copper', GREEN); top.drum(TM, [2.9, 2.9], [52.2, 57], PALE, 0, 12); for (let i = 0; i < 6; i++) box(top.t, TM.clone().multiply(new THREE.Matrix4().makeRotationY(i / 6 * 6.283)).multiply(T3(0, 53, 2.86)), 0.9, 2.7, 0.12, { color: C('#2a2622') }); top.cone([3.7, 4.0, 3.5, 2.0, 1.15, 1.0, 0.7, 0.12], [57, 58.6, 60.4, 62.8, 64.4, 66, 71, 85], TM, 24, 'copper', DARK)
  for (const [y, r] of [[67.5, 1.7], [73.5, 1.45], [79.0, 1.25]]) crownAt(top, kc[0], kc[1], BASE + y, r); finial(top, kc[0], kc[1], BASE + 84.4, 1.4)

  // ---- the wall in front, its round bastion and the gate between two small towers
  const wall = (a: P2, b: P2, h: number) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = T3((a[0] + b[0]) / 2, 0, -(a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0])), g = Math.min(k.gnd(...a), k.gnd(...b)); k.block(m.clone().multiply(T3(0, g - 1, 0)), L + 0.2, h + 1 + BASE - g, 1.5, OCHRE, 2); box(k.t, m.clone().multiply(T3(0, BASE + h, 0)), L + 0.3, 0.3, 1.8, { color: tone(OCHRE, 0.9) }, true); const n = Math.round(L / 3.2); for (let i = 0; i < n; i++) box(k.t, m.clone().multiply(T3((i + 0.5) / n * L - L / 2, BASE + h - 1.6, 0.77)), 0.75, 0.5, 0.06, { color: C('#1c1815') }); const nx = -(b[1] - a[1]) / L * 0.75, ny = (b[0] - a[0]) / L * 0.75; k.segs.push([a[0] + nx, a[1] + ny, b[0] + nx, b[1] + ny], [a[0] - nx, a[1] - ny, b[0] - nx, b[1] - ny]); k.raise([[a[0] + nx, a[1] + ny], [a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny]], () => BASE + h) }
  const GATE = 26, wv = -15; wall(inCastle(5, wv), inCastle(GATE - 4.6, wv), 4.4); wall(inCastle(GATE + 4.6, wv), inCastle(86, wv), 4.4); wall(inCastle(86, wv), inCastle(86, 1), 3.4)
  const bc = inCastle(-3.5, -9), BM = T3(bc[0], 0, -bc[1]), bg = k.gnd(...bc); k.drum(BM, [11.4, 10.8, 10.5, 10.5, 9.4], [bg - 2, bg, BASE + 6.6, BASE + 7.6, BASE + 7.6], OCHRE, 2, 48, 11); k.ring(k.t, [10.4, 10.85, 10.85, 10.4], [BASE + 5.9, BASE + 6.0, BASE + 6.35, BASE + 6.45], BM, 48, { color: tone(OCHRE, 0.88) }); k.ring(k.t, [9.45, 0.01], [BASE + 6.7, BASE + 6.7], BM, 32, { color: C('#8c806a') }); for (let i = 0; i < 26; i++) box(k.t, BM.clone().multiply(new THREE.Matrix4().makeRotationY(i / 26 * 6.283)).multiply(T3(0, BASE + 4.2, 10.52)), 0.8, 0.55, 0.1, { color: C('#1c1815') }); k.raise(circle(bc, 10.5), () => BASE + 7.6); k.circles.push([bc[0], bc[1], 10.8])
  { const f = new Frame(inCastle(GATE - 4, wv - 1.2), inCastle(GATE + 4, wv - 1.2), k.gnd(...inCastle(GATE, wv - 2))); k.house(rect(GATE - 4, wv - 1.2, GATE + 4, wv + 4), U, { seed: 512, eave: BASE + 7.4 - k.gnd(...inCastle(GATE, wv)), pitch: 0.9, col: OCHRE, kind: 0, roof: 'copper', roofCol: DARK, gable: 'plain', bare: true, free: true }); k.arch(f, 4, 0, 3.0, 4.2, { trim: C('#9a8a70'), door: C('#4a3424'), rise: 1.2, surround: 0.45 }); k.window(f, 4, 6.4, 1.0, 1.3, { trim: C('#9a8a70'), frame: OAK }); box(k.t, f.at(4, 7.6, 0.1), 1.9, 1.5, 0.12, { color: C('#8d7f66') }, true); box(k.t, f.at(4, 7.6, 0.18), 1.6, 1.2, 0.08, { color: C('#24426e') }, true); for (const [s, y] of [[3.6, 7.86], [4.4, 7.86], [4, 7.36]]) { const e = f.at(s, y, 0.24).elements; crownAt(k, e[12], -e[14], e[13], 0.19) } for (const s of [-1, 9]) { const q = [f.a[0] + f.dx * s + f.nx * 0.2, f.a[1] + f.dy * s + f.ny * 0.2], m = T3(q[0], f.y0, -q[1]); k.drum(m, [2.3, 2.1, 2.1, 2.35, 2.35], [-1.5, 0, 8.2, 8.7, 10], OCHRE, 0, 24, 13); k.cone([2.8, 1.5, 0.75, 0.06], [9.9, 12.4, 14.6, 18.4], m, 20, 'copper', DARK); finial(k, q[0], q[1], f.y0 + 18, 1.0); for (const a of [-0.5, 0.5]) box(k.t, m.clone().multiply(new THREE.Matrix4().makeRotationY(Math.atan2(f.nx, -f.ny) + a)).multiply(T3(0, 5, 2.1)), 0.25, 1.1, 0.1, { color: C('#1c1815') }); k.circles.push([q[0], q[1], 2.35]) } k.segs.push([...f.a, ...f.b]) }
  // things on the slope: carts, barrels, guns
  k.cart(...inCastle(47, -34), 0.9, 'hay'); k.cart(...inCastle(31.5, -30.5), 2.5, null); for (const [u, v] of [[17, -18.2], [16, -18.4], [16.6, -19.2], [58, -18]]) { const p = inCastle(u, v); k.barrel(k.at(...p)); k.circles.push([p[0], p[1], 0.36]) } gun(k, ...inCastle(10, -19), 0.2); gun(k, ...inCastle(13.5, -19.4), 0.1)
  k.build(group); const crown = new THREE.Group(), pivot = new THREE.Vector3(kc[0], BASE + 44, -kc[1]); top.build(crown); for (const o of crown.children) { o.matrixAutoUpdate = false } group.add(crown); await wait()

  // ---- the fire. It began in the attic over the Hall of State, about two in the afternoon
  const o = inCastle(7, 26), start = new THREE.Vector3(o[0], BASE + W + 6, -o[1]), line = (u0: number, v0: number, u1: number, v1: number, y: number, n: number, wide: number) => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n, side = (hash(i * 7 + u0 * 3 + v1) - 0.5) * 2, w = side * wide, p = inCastle(u0 + (u1 - u0) * t + (v1 > v0 + 1 ? w : 0), v0 + (v1 - v0) * t + (v1 > v0 + 1 ? 0 : w)); return new THREE.Vector3(p[0], y + (1 - Math.abs(side)) * wide * 1.15, -p[1]) })
  const ridges = [...line(7, 2, 7, 58, BASE + W - 0.5, 46, 5.2), ...line(15, 6.5, 74, 6.5, BASE + S - 0.5, 46, 4.8), ...line(15.5, 6.5, 74, 6.5, BASE + S - 0.5, 40, 4.8), ...line(68, 14, 68, 58, BASE + 15, 22, 4.6), ...line(16, 54, 60, 54, BASE + 14, 22, 4.2), ...[0, 1, 2, 3, 4, 5].map(i => new THREE.Vector3(kc[0] + Math.cos(i) * 5, BASE + 43 + i, -kc[1] + Math.sin(i) * 5)), ...[[-4.5, 5.5], [-3, 55], [73.5, 59.5], [75.5, 1.5]].map(([u, v]) => { const p = inCastle(u, v); return new THREE.Vector3(p[0], BASE + 28, -p[1]) })]
  const blaze = new Blaze(ridges), sparks = new Sparks(ridges.filter((_, i) => i % 2 === 0)), column = new Smoke(ridges.filter((_, i) => i % 5 === 0), { size: 19, rise: 5.6, life: 15, dark: 0.95, each: 13, spread: 6, wind: 2.8, burn: true, thick: 2.1 }), chimneys = new Smoke(k.smoke, { size: 1.6, rise: 0.9, life: 9, dark: 0.5 })
  const w0 = inCastle(29, -1.2), books = new Books([0, 1, 2].map(i => { const p = inCastle(37.6 + i * 3.4, -0.5); return new THREE.Vector3(p[0], BASE + 12.4, -p[1]) }), (x, z) => city.ground(x, -z), new THREE.Vector3(-V[0], 0, V[1])); void w0
  group.add(column.mesh, blaze.mesh, sparks.mesh, books.mesh, chimneys.mesh); for (const q of group.children) if (q !== crown && q !== books.mesh) q.matrixAutoUpdate = false
  const layer = { ...now, roof, svf: skyLight(city, roof, now.svf, -90, 40, 215, 330), lamp: new Uint8Array(city.n * city.n), asphalt: new Uint8Array(city.n * city.n) }; await wait(); city.use(layer); const fields = makeFields(city); city.use(now)
  // walls of the houses that already stood there
  city.d.buildings.forEach((b, i) => { if (!gone[i]) for (const r of b.rings) for (let j = 0; j < r.length; j++) { const p = r[j], q = r[(j + 1) % r.length]; if (Math.hypot(p[0] - 60, p[1] - 80) < 170) k.segs.push([p[0], p[1], q[0], q[1]]) } })

  let clock = 0, fell = 0; const place = (t: number) => { // the hood and spire sink through the burnt floors of the keep
    const e = Math.max(0, t - 1.4), drop = Math.min(52, 0.25 * smooth(0, 1.4, t) + 0.5 * 7.5 * e * e), lean = 0.04 * smooth(0, 1.6, t) + 0.11 * smooth(1.2, 4.4, t); crown.visible = drop < 51; crown.position.set(0, 0, 0); crown.quaternion.setFromAxisAngle(new THREE.Vector3(0.6, 0, 0.8).normalize(), lean); const q = pivot.clone().applyQuaternion(crown.quaternion); crown.position.copy(pivot).sub(q); crown.position.y -= drop; crown.updateMatrix(); crown.updateMatrixWorld(true) }
  const spot = inCastle(22, 4), past: Past = {
    group, houses: true, layer, fields, facade: G.uFacade.value as THREE.Texture, segs: k.segs, circles: k.circles, fence: { x: 60, y: 86, r: 46 }, mood: { decl: 17.0, noon: 11.8, sun: 0.92, grey: 0.10, cover: 0.0, fog: 1.6, mist: 1.0 }, hour: 14, act: 0,
    setAct(a, first) { if (first) { clock = 0; fell = 0; place(0); books.reset() } if (a >= 1 && past.act < 1) clock = Math.max(clock, 8); if (a >= 2) clock = Math.max(clock, 46); if (a === 0) clock = 0; past.act = a },
    update(dt, t) {
      if (past.act >= 1) clock += dt; if (past.act === 1 && past.hold) clock = Math.min(clock, 76); if (past.act === 1 && clock > 78) past.act = 2; if (past.act >= 2) fell += dt
      const r = past.act < 1 ? 0 : Math.min(96, 1.5 + clock * 1.55 + Math.max(0, clock - 20) * 0.5); G.uBurn.value.set(start.x, start.y, start.z, r); if (past.act >= 2) place(fell)
      const f = smooth(2, 45, r) * (0.93 + 0.07 * Math.sin(t * 9.1) * Math.sin(t * 5.3)); G.uFire.value.set(lerp3(start.x, spot[0], smooth(20, 60, r)), BASE + 24, lerp3(start.z, -spot[1], smooth(20, 60, r)), f * 1.05)
      const crash = clamp(1 - Math.abs(fell - 2.8) / 2.6) * (past.act >= 2 ? 1 : 0); sparks.boost.value = 1 + crash * 3; blaze.update(dt); sparks.update(dt); column.update(dt, t); chimneys.update(dt, t); books.update(dt, past.act >= 1 && clock > 15); return f + crash * 0.6
    },
  }
  place(0); return past
}
const lerp3 = (a: number, b: number, t: number) => a + (b - a) * t
const circle = (c: P2, r: number): P2[] => Array.from({ length: 20 }, (_, i) => [c[0] + Math.cos(i / 20 * 6.2832) * r, c[1] + Math.sin(i / 20 * 6.2832) * r])

function lucarne(k: Old, f: Frame, s: number, eave: number, pitch: number, seed: number) {
  const up = 1.0, back = up / Math.tan(pitch), m = f.at(s, eave + up, -back), c = tone(PLASTER, 0.97); k.block(m.clone().multiply(T3(0, -0.6, -1.0)), 1.7, 2.7, 2.2, c, 0); const F = { at: (_: number, y: number, o = 0) => m.clone().multiply(T3(0, y, 0.11 + o)) } as Frame; k.window(F, 0, 1.0, 0.85, 1.25, { trim: C('#b9a98c'), frame: OAK, id: seed })
  for (const d of [-1, 1]) { const q = new THREE.BoxGeometry(1.45, 0.10, 2.9); q.rotateZ(-d * 0.75); q.translate(d * 0.52, 2.5, -1.15); k.add(k.t, q, m, { color: tone(GREEN, 0.9) }) } const g = new THREE.Shape(); g.moveTo(-0.85, 0); g.lineTo(0.85, 0); g.lineTo(0, 0.8); k.add(k.t, new THREE.ShapeGeometry(g), m.clone().multiply(T3(0, 2.1, 0.105)), { color: c })
}
/** A square tower: `hat` 0 = onion and lantern, 1 = tall onion, 2 = the great south-east tower with its dome. */
function tower(k: Old, u: number, v: number, w: number, h: number, hat: number) {
  const p = rect(u, v, u + w, v + w), c = inCastle(u + w / 2, v + w / 2), top = BASE + h; for (const [a, b] of edges(p)) { const g = Math.min(k.gnd(...a), k.gnd(...b)), f = new Frame(a, b, BASE); k.slab(a, b, top, top, g, PALE, 0, 31 + hat); for (const y of [9.9, h - 5.4, h - 0.5]) box(k.t, f.at(f.L / 2, y, 0.08), f.L + 0.3, 0.42, 0.36, { color: tone(PALE, 0.84) }, true); const n = w > 11 ? 3 : 2; for (let i = 0; i < n; i++) for (const [y, q] of [[4, 1.5], [7.6, 1.8], [13, 2.4], [h - 2.9, 2.2]]) k.window(f, f.L * (i + 0.5) / n, y, 1.15, q, { trim: C('#b9a98c'), frame: OAK, id: i + 40 }) }
  k.wall(p); k.raise(p, () => top + 3); const M = T3(c[0], top, -c[1], ANGLE + Math.PI / 4), R = w * 0.7071, r = w / 2
  if (hat === 2) { k.cone([R + 0.5, R * 0.98, R * 0.80], [0, 0.8, 2.6], M, 4, 'copper', GREEN); const m = T3(c[0], top, -c[1]); k.cone([r * 0.98, r * 1.0, r * 0.90, r * 0.62, r * 0.34, r * 0.30], [2.2, 4.0, 6.4, 8.6, 9.6, 9.8], m, 28, 'copper', GREEN); k.drum(m, [r * 0.28, r * 0.28], [9.6, 13.0], PALE, 0, 12); k.cone([r * 0.40, r * 0.38, r * 0.22, 0.45, 0.10], [12.9, 14.2, 15.6, 17.0, 23.0], m, 16, 'copper', DARK); finial(k, c[0], c[1], top + 22.6, 1.8, true) }
  else { k.cone([R + 0.5, R * 0.95, R * 0.62], [0, 0.9, 3.4], M, 4, 'copper', DARK); const m = T3(c[0], top, -c[1]); k.cone([r * 0.66, r * 0.86, r * 0.80, r * 0.46, r * 0.26, r * 0.24], [3.0, 4.6, 6.2, 8.2, 9.2, 9.6], m, 24, 'copper', DARK); k.drum(m, [r * 0.24, r * 0.24], [9.4, 11.8], C('#6a5f50'), 0, 8); k.cone([r * 0.36, r * 0.40, r * 0.26, 0.42, 0.08], [11.7, 12.8, 14.2, 15.6, hat ? 25 : 23], m, 16, 'copper', DARK); finial(k, c[0], c[1], top + (hat ? 24.6 : 22.6), 1.5) }
}
/** One of the three gilded crowns. */
function crownAt(k: Old, x: number, y: number, z: number, r: number) { const g = new THREE.CylinderGeometry(r, r * 0.84, r * 0.42, 20, 1, true); g.translate(x, z, -y); k.gold.push(g); const q = new THREE.CylinderGeometry(r * 0.985, r * 0.825, r * 0.42, 20, 1, true); q.index!.array.reverse(); q.translate(x, z, -y); q.computeVertexNormals(); k.gold.push(q); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, c = new THREE.ConeGeometry(r * 0.17, r * 0.62, 5); c.translate(x + Math.cos(a) * r * 0.98, z + r * 0.46, -y + Math.sin(a) * r * 0.98); const s = new THREE.SphereGeometry(r * 0.10, 8, 6); s.translate(x + Math.cos(a) * r * 0.98, z + r * 0.82, -y + Math.sin(a) * r * 0.98); k.gold.push(c, s) } const b = new THREE.SphereGeometry(r * 0.30, 14, 10); b.translate(x, z - r * 0.1, -y); k.gold.push(b) }
function gun(k: Old, x: number, y: number, ry: number) { const m = k.at(x, y, ry), b = new THREE.CylinderGeometry(0.13, 0.19, 2.3, 14); b.rotateZ(Math.PI / 2 - 0.08); k.add(k.t, b, m.clone().multiply(T3(-0.35, 0.86, 0)), { color: C('#38332b') }); for (const s of [-1, 1]) k.wheel(m.clone().multiply(T3(0, 0.55, s * 0.55)), 0.54); box(k.t, m.clone().multiply(T3(0.55, 0.35, 0)).multiply(new THREE.Matrix4().makeRotationZ(-0.2)), 2.2, 0.2, 0.42, { color: C('#5a4129') }, true); k.circles.push([x, y, 1.1]); void LIME }
