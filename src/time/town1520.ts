// Stortorget and the streets around it in November 1520, during the days when Christian II was crowned king of Sweden.
// Known: the street plan, the town hall on the north side, the pillory, a well, the church behind. Interpreted: the look of every single house.
import * as THREE from 'three'
import { hash, type City } from '../core/data'
import { makeFields } from '../render/lighting'
import { T3 } from '../world/builder'
import { box, WINGS } from '../world/buildings'
import { finial, Frame } from '../world/landmarks'
import type { Materials } from '../world/materials'
import { BRICK, medievalChurch } from './church'
import type { Past } from './era'
import { C, cut, IRON, LIME, OAK, Old, type P2, skyLight, TAR, tone } from './old'
import { Smoke } from './smoke'

export const SQUARE = { pillory: [-3.2, 3.4] as P2, well: [10.4, 3.2] as P2, door: [2.0, 15.6] as P2 }
export const BOOTHS: [number, number, number, string, 'bread' | 'fish' | 'pots' | 'cloth' | 'greens' | 'hides'][] = [
  [22.0, 15.2, Math.PI + 0.25, '#b9a882', 'bread'], [27.6, 8.0, -Math.PI / 2 - 0.1, '#8c4a34', 'cloth'], [28.3, 2.6, -Math.PI / 2 - 0.1, '#a5956f', 'pots'], [-13.6, 9.4, Math.PI / 2 + 0.35, '#94835c', 'fish'], [-15.6, 4.2, Math.PI / 2 + 0.3, '#a8674a', 'greens'], [-10.2, -10.6, 0.55, '#8f8262', 'hides'],
]
export async function town1520(city: City, mat: Materials, colour: THREE.Texture, wait: () => Promise<void>): Promise<Past> {
  const group = new THREE.Group(), roof = city.terrain.slice(), k = new Old(mat, city, roof), B = city.d.buildings, mid = (r: number[][]) => r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0])
  // ---- the houses
  let n = 0; for (const [i, b] of B.entries()) {
    if (b.lm === 'slottet' || b.lm === 'storkyrkan' || b.lm === 'borshuset' || [...WINGS, 98, 99].includes(i)) continue; const c = mid(b.rings[0]), d = Math.hypot(c[0] - 4, c[1]); if (d > 178) continue
    k.plots(b.rings[0] as P2[], b.seed % 100000 + 17, d < 62 ? [5, 0] : null, { tall: d < 60 ? 0.9 : 0.4, brick: d < 60 ? 0.50 : 0.42, wide: b.lm === 'tyska' ? 13 : d < 60 ? 6.8 : 7.6 }); if (++n % 40 === 0) await wait()
  }
  townHall(k, B.find(b => b.lm === 'borshuset')!.rings[0] as P2[]); medievalChurch(k, city, true); castle(k); await wait()
  // ---- the square
  pillory(k); well(k); for (const s of BOOTHS) k.booth(...s)
  k.cart(3.4, -13.6, 0.55, 'wood'); k.cart(25.6, -3.4, 1.9, 'hay'); k.cart(-15.4, -4.6, -1.15, 'barrels')
  for (const [x, y, s] of [[-6.6, 15.6, 1], [-7.4, 15.2, 1.05], [-7.0, 14.6, 0.9], [15.4, 19.4, 1], [16.3, 19.7, 0.95], [21.4, -9.6, 1], [-17.8, 1.2, 1]]) { k.barrel(k.at(x, y), s); k.circles.push([x, y, 0.36]) }
  for (const [x, y, r, c] of [[24.8, 13.6, 0.34, '#70492b'], [-12.4, 6.6, 0.32, '#8a9a5a'], [20.4, 13.6, 0.3, '#b98a4c']] as [number, number, number, string][]) k.basket(k.at(x, y), r, C(c), x); for (const [x, y] of [[26.6, 5.4], [27.1, 5.0], [26.3, 4.8], [-14.6, 6.8]]) k.sack(k.at(x, y, x), 0.95)
  // straw, dropped and trodden in
  for (let i = 0; i < 700; i++) { const a = hash(i) * 6.28, r = 24 * Math.sqrt(hash(i + 999)), x = 5 + Math.cos(a) * r, y = Math.sin(a) * r; if (Math.sin(x * 0.7) * Math.cos(y * 0.6) < 0.15) continue; box(k.t, k.at(x, y, hash(i + 77) * 3.14, 0.012), 0.16 + 0.14 * hash(i + 5), 0.006, 0.008, { color: tone(C('#b39a55'), 0.7 + 0.5 * hash(i + 8)) }) }
  // flags for the coronation: red with a white cross, for Denmark
  for (const [x, y, z, r] of [[-12.6, 15.5, 6.4, 0], [8.2, 20.1, 6.4, 0]]) { const f = new Frame([x, y], [x + 0.976, y + 0.2176], k.gnd(x, y)); flag(k, f, z); void r }
  k.build(group); const smoke = new Smoke(k.smoke.filter(q => Math.hypot(q.x - 5, q.z) < 80).slice(0, 26), { size: 1.6, rise: 0.9, life: 9, dark: 0.55 }); group.add(smoke.mesh)
  for (const o of group.children) o.matrixAutoUpdate = false
  await wait()
  const was = city.layer(), empty = new Uint8Array(city.n * city.n), layer = { roof, svf: skyLight(city, roof, was.svf, -125, -125, 135, 135), lamp: empty, asphalt: empty, slab: empty, grass: was.grass }; city.use(layer); const fields = makeFields(city); city.use(was)
  const past: Past = { group, houses: false, layer, fields, facade: colour, segs: k.segs, circles: k.circles, fence: { x: 3, y: 0, r: 58 }, mood: { decl: -19.2, noon: 11.75, sun: 0.62, grey: 0.62, cover: 0.09, fog: 2.6, mist: 1.0, tint: '#eceef2' }, hour: 12.1, act: 0, moods: { 1: { mood: { decl: -19.4, noon: 11.75, sun: 0.05, grey: 1.0, cover: 0.12, fog: 5.2, mist: 1.6, tint: '#d3d9e2' }, hour: 9.6 } }, setAct(a) { past.act = a }, update(dt, t) { smoke.update(dt, t); return 0 } }
  return past
}

function flag(k: Old, f: Frame, y: number) {
  box(k.t, f.at(0, y + 1.0, 0.75), 0.06, 0.06, 1.6, { color: TAR }, true); const g = new THREE.PlaneGeometry(1.25, 2.6, 15, 26), p = g.getAttribute('position'), red = C('#8c1a1c'), white = C('#d8d0bd'); for (let i = 0; i < p.count; i++) p.setZ(i, 0.07 * Math.sin(p.getX(i) * 4 + p.getY(i) * 1.3) * (1.3 - p.getY(i)) * 0.6)
  const q = g.toNonIndexed(); q.computeVertexNormals(); const pp = q.getAttribute('position'), nn = q.getAttribute('normal'), m = f.at(0, y - 0.30, 0.95), nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3(); for (const s of [1, -1]) for (let i = 0; i < pp.count; i += 3) { const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cy = (pp.getY(i) + pp.getY(i + 1) + pp.getY(i + 2)) / 3, c = Math.abs(cx) < 0.13 || Math.abs(cy - 0.35) < 0.15 ? white : red, j0 = k.t.count; for (const j of s > 0 ? [0, 1, 2] : [0, 2, 1]) { v.fromBufferAttribute(pp, i + j).applyMatrix4(m); const w = new THREE.Vector3().fromBufferAttribute(nn, i + j).applyMatrix3(nm).multiplyScalar(s).normalize(); k.t.vert([v.x, v.y, v.z], [w.x, w.y, w.z], { color: c }) } k.t.idx.push(j0, j0 + 1, j0 + 2) }
}
/** The council room upstairs, the town's wine cellar below. Written sources mention both, but no picture shows the house. */
function townHall(k: Old, ring: P2[]) {
  const A: P2 = [-18.4, 14.1], Z: P2 = [12.6, 21.0], L = Math.hypot(Z[0] - A[0], Z[1] - A[1]), d: P2 = [(Z[0] - A[0]) / L, (Z[1] - A[1]) / L], b: P2 = [-d[1], d[0]], D = 11.5, at = (s: number, o: number): P2 => [A[0] + d[0] * s + b[0] * o, A[1] + d[1] * s + b[1] * o], brick = C('#874a35'), eave = 8.4
  k.house([at(0, 0), at(L, 0), at(L, D), at(0, D)], d, { seed: 41, eave, pitch: 0.93, col: brick, kind: 1, roof: 'tile', roofCol: C('#75432f'), gable: 'step', bare: true })
  const y0 = k.gnd(...at(L / 2, 0)), f = new Frame(at(0, 0), at(L, 0), y0), g = (s: number) => k.gnd(...at(s, -0.4)) - y0, tr = tone(brick, 0.76)
  box(k.t, f.at(L / 2, 3.55, 0.03), L, 0.26, 0.2, { color: tr }, true); const fr = new THREE.Shape(); fr.moveTo(0.3, 0); fr.lineTo(L - 0.3, 0); fr.lineTo(L - 0.3, 0.62); fr.lineTo(0.3, 0.62); k.plate(f, fr, 7.45, 0.05, LIME, 0, 3, 0)
  for (let i = 0; i < 9; i++) { const s = (i + 0.5) * L / 9; k.arch(f, s, 4.35, 1.25, 2.55, { trim: LIME, bars: 2, surround: 0.16, frame: OAK }); if (i === 1 || i === 7) k.arch(f, s, g(s), 1.7, 2.3, { trim: tr, door: C('#4c3422'), rise: 0.6, surround: 0.26 }); else if (i !== 4 && i !== 5) k.panes.add(f.at(s, 1.9 + g(s) * 0.5, 0).multiply(new THREE.Matrix4().makeScale(1.1, 0.95, 1)), { iTrim: OAK, iFrame: C('#5a3b26') }) }
  // outer stairs to the council room
  { const s0 = L * 4.5 / 9, g0 = g(s0), up = 3.6 - g0, c = { color: C('#9c9184') }, n = 14; for (let i = 0; i < n; i++) box(k.t, f.at(s0 + 1.2 + (i + 0.5) * 0.34, g(s0 + 3) - 0.3, 0.75), 0.36, 0.3 + (up - 0.15) * (1 - i / n), 1.5, c); box(k.t, f.at(s0, g0 - 0.3, 0.8), 2.4, 3.9 - g0, 1.6, c); k.arch(f, s0, 3.62, 1.35, 2.6, { trim: LIME, door: C('#5a2f20'), rise: 0.6, surround: 0.24 })
    for (const [u, v] of [[-1.1, 1.5], [1.1, 1.5]]) box(k.t, f.at(s0 + u, 3.6, v), 0.16, 2.9, 0.16, { color: OAK }); const M = f.at(s0, 6.45, 0.85); for (const s of [-1, 1]) { const q = new THREE.BoxGeometry(1.75, 0.10, 2.1); q.rotateZ(-s * 0.72); q.translate(s * 0.66, 0.35, 0); k.add(k.t, q, M, { color: C('#5e4f40') }) }
    box(k.t, f.at(s0 + 3.4, 4.35, 1.45).multiply(new THREE.Matrix4().makeRotationZ(-0.62)), 5.4, 0.09, 0.09, { color: OAK }, true); for (let i = 0; i < 6; i++) box(k.t, f.at(s0 + 1.3 + i * 0.85, 3.45 - i * 0.60, 1.45), 0.07, 1.25, 0.07, { color: OAK }); const a = f.at(s0, 0, 0.8), b2 = f.at(s0 + 3.4, 0, 0.8); k.circles.push([a.elements[12], -a.elements[14], 1.15], [b2.elements[12], -b2.elements[14], 0.9]); const c2 = f.at(s0 + 5, 0, 0.8), c3 = f.at(s0 + 1.7, 0, 0.8); k.circles.push([c2.elements[12], -c2.elements[14], 0.9], [c3.elements[12], -c3.elements[14], 0.95]) }
  // a green bush over the cellar door: here is wine
  { const s = L * 1.5 / 9, o = f.at(s, 3.1, 0.75); box(k.t, f.at(s, 3.35, 0.4), 0.06, 0.06, 0.9, { color: TAR }, true); for (let i = 0; i < 26; i++) { const q = new THREE.ConeGeometry(0.07, 0.42, 4); q.rotateX(hash(i) * 6.3); q.rotateZ(hash(i + 40) * 6.3); q.translate((hash(i + 1) - 0.5) * 0.35, (hash(i + 2) - 0.5) * 0.35, (hash(i + 3) - 0.5) * 0.35); k.add(k.t, q, o, { color: tone(C('#3c5530'), 0.7 + 0.6 * hash(i + 9)) }) } }
  // the bell turret on the ridge
  { const c = at(L * 0.5, D / 2), z = y0 + eave + (D / 2) * Math.tan(0.93), m = T3(c[0], z, -c[1], Math.atan2(d[1], d[0]) + Math.PI / 4); k.ring(k.t, [1.5, 1.5], [-1.4, 1.2], m, 4, { color: C('#4b3a2c') }); for (let i = 0; i < 4; i++) { const a = Math.atan2(d[1], d[0]) + Math.PI / 4 + i * Math.PI / 2; box(k.t, T3(c[0] + Math.cos(a) * 1.35, z + 1.2, -(c[1] + Math.sin(a) * 1.35), a), 0.2, 1.7, 0.2, { color: C('#4b3a2c') }) } const bell = new THREE.LatheGeometry([[0.0, 0.75], [0.18, 0.72], [0.24, 0.5], [0.30, 0.2], [0.42, 0]].map(v => new THREE.Vector2(v[0], v[1])), 16); bell.translate(c[0], z + 1.75, -c[1]); k.bronze.push(bell); k.cone([1.95, 1.1, 0.45, 0.05], [2.9, 4.4, 7.2, 10.5], m, 4, 'shingle', C('#4f463d')); finial(k, c[0], c[1], z + 10.3, 1.3) }
  // yards and houses behind it
  const back = cut(ring, d[0] * 0 - b[0], d[1] * 0 - b[1], -(at(0, D)[0] * b[0] + at(0, D)[1] * b[1])); k.plots(back, 4177, [-4, 90], { wide: 8.2, brick: 0.8 })
}
/** The pillory stood on a low platform. (The copper man on top of it came in 1602.) */
function pillory(k: Old) {
  const [x, y] = SQUARE.pillory, m = k.at(x, y, 0.4), st = { color: C('#8d8477') }; k.ring(k.t, [1.75, 1.75, 0.01], [-0.4, 0.78, 0.78], m, 8, st); k.ring(k.t, [1.86, 1.86, 1.70], [0.70, 0.84, 0.84], m, 8, { color: tone(C('#8d8477'), 1.1) }); for (let i = 0; i < 3; i++) box(k.t, m.clone().multiply(T3(0, -0.3, 2.35 - i * 0.28)), 1.0, 0.5 + i * 0.24, 0.32, st)
  k.ring(k.t, [0.20, 0.17, 0.15, 0.24, 0.24, 0.10, 0.02], [0.8, 1.0, 3.9, 3.95, 4.1, 4.25, 4.6], m, 10, { color: OAK }, true); for (const s of [-1, 1]) { const g = new THREE.TorusGeometry(0.10, 0.018, 6, 14); g.applyMatrix4(m.clone().multiply(T3(s * 0.21, 2.35, 0, Math.PI / 2))); k.iron.push(g); for (let i = 0; i < 7; i++) { const c = new THREE.TorusGeometry(0.032, 0.009, 5, 8); c.applyMatrix4(m.clone().multiply(T3(s * 0.20, 2.20 - i * 0.055, 0.02, i % 2 ? 0 : Math.PI / 2))); k.iron.push(c) } } k.circles.push([x, y, 1.95]); void IRON
}
function well(k: Old) {
  const [x, y] = SQUARE.well, m = k.at(x, y, 0.3), st = { color: C('#8a8073') }; k.ring(k.st, [1.05, 1.05, 1.12, 1.12, 0.78, 0.78], [-0.3, 0.72, 0.72, 0.90, 0.90, 0.1], m, 10, st); k.ring(k.t, [0.80, 0.01], [0.35, 0.35], m, 10, { color: C('#0c1012') })
  for (const s of [-1, 1]) { box(k.t, m.clone().multiply(T3(s * 1.0, 0, 0)), 0.16, 2.5, 0.16, { color: OAK }); const q = new THREE.BoxGeometry(2.7, 0.07, 1.15); q.rotateX(s * 0.72); q.translate(0, 2.72, s * 0.42); k.add(k.t, q, m, { color: C('#5f5346') }) } const r = new THREE.CylinderGeometry(0.11, 0.11, 1.9, 10); r.rotateZ(Math.PI / 2); r.translate(0, 1.95, 0); k.add(k.t, r, m, { color: C('#7d6344') }); box(k.t, m.clone().multiply(T3(0.05, 1.0, 0)), 0.025, 0.95, 0.025, { color: C('#a08a62') }); box(k.t, m.clone().multiply(T3(1.18, 1.78, 0)), 0.05, 0.42, 0.05, { color: IRON })
  k.ring(k.t, [0.13, 0.17, 0.16, 0.01], [0.72, 1.02, 1.02, 0.80], m.clone().multiply(T3(0.05, 0, 0)), 10, { color: C('#7b5c3c') }); k.circles.push([x, y, 1.25]); k.barrel(k.at(x + 1.75, y - 0.7), 0.8); k.circles.push([x + 1.75, y - 0.7, 0.3])
}
/** The castle over the roofs: the round keep and the ring wall around it. */
function castle(k: Old) {
  const m = T3(50, 11, -165), st = C('#A89B88'); k.drum(m, [8.6, 8.1, 8.1, 8.7, 8.7, 8.2], [-3, 6, 33, 34, 37, 37], st, 2, 36); for (let i = 0; i < 18; i++) k.block(m.clone().multiply(new THREE.Matrix4().makeRotationY(i / 18 * 6.283)).multiply(T3(8.45, 37, 0)), 0.6, 1.3, 1.5, st, 2); k.cone([7.6, 5.0, 2.6, 0.1], [37.6, 42, 47, 56], m, 24, 'shingle', C('#55504a'))
  for (const [i, r] of [[0, 1], [1, 1], [2, 1]]) finial(k, 50 + (i - 1) * 1.4, 165 + (i % 2) * 0.8, 11 + (i === 1 ? 56 : 46), 2.2 * r); const R: P2[] = [[28, 116], [104, 162], [72, 214], [-4, 168]]; for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4], e: P2 = [(b[0] - a[0]), (b[1] - a[1])], L = Math.hypot(...e), u: P2 = [e[0] / L, e[1] / L], v: P2 = [-u[1], u[0]]; k.house([a, b, [b[0] + v[0] * 10, b[1] + v[1] * 10], [a[0] + v[0] * 10, a[1] + v[1] * 10]], u, { seed: 90 + i, eave: 13, pitch: 0.85, col: st, kind: 2, roof: 'shingle', gable: 'step', bare: true, free: true }) }
  k.raise([[42, 157], [58, 157], [58, 173], [42, 173]], () => 50); void BRICK
}
