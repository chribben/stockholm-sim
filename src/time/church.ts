// Storkyrkan before it was given its plastered baroque coat in 1736–42: a wide brick hall with a tall roof, chapels under gables of their own and a tower with a spire.
// That it was a five-aisled brick hall with a west tower is known. The height of the spire and the look of the gables are not, and are interpretation.
import * as THREE from 'three'
import type { City } from '../core/data'
import { T3 } from '../world/builder'
import { box } from '../world/buildings'
import { centre, edges, finial, Frame, ringWalls } from '../world/landmarks'
import { C, LIME, type Old, type P2, tone } from './old'

export const BRICK = C('#8d5138')
export function medievalChurch(k: Old, city: City, choir: boolean) {
  const e: P2 = [0.9641, 0.2655], O: P2 = [-34.6, 62.0], p = (u: number, v: number): P2 => [O[0] + e[0] * u - e[1] * v, O[1] + e[1] * u + e[0] * v], n: P2 = [-e[1], e[0]], ne: P2 = [-n[0], -n[1]], base = 13.8, dark = C('#574c42'), stone = C('#cfc2a6'), W = 51.5
  // the high middle: three aisles under one roof
  const body = [p(0, 6), p(W, 6), p(W, 31), p(0, 31)]; k.house(body, e, { seed: 11, eave: 12.6, pitch: 0.90, col: BRICK, kind: 1, roof: 'shingle', roofCol: dark, gable: 'plain', bare: true })
  // chapels along both sides
  for (let i = 0; i < 6; i++) for (const north of [false, true]) {
    const u0 = i * W / 6, u1 = (i + 1) * W / 6, q = north ? [p(u0, 30), p(u1, 30), p(u1, 37), p(u0, 37)] : [p(u0, 0), p(u1, 0), p(u1, 7), p(u0, 7)]; k.house(q, n, { seed: 200 + i + (north ? 50 : 0), eave: 7.9, pitch: 0.92, col: tone(BRICK, 0.94 + 0.03 * (i % 4)), kind: 1, roof: 'tile', gable: i % 2 ? 'step' : 'plain', bare: true })
    const f = north ? new Frame(p(u1, 37), p(u0, 37), base) : new Frame(p(u0, 0), p(u1, 0), base); if (!north || i > 0) k.arch(f, f.L / 2, 1.9, 2.1, 5.4, { trim: tone(BRICK, 0.8), bars: 3, surround: 0.30 }); for (const s of [0, f.L]) if (i || s) { box(k.t, f.at(s, -0.6, 0.28), 0.72, 6.8, 0.62, { color: tone(BRICK, 0.84) }); box(k.t, f.at(s, 6.2, 0.20), 0.80, 0.22, 0.78, { color: stone }, true) }
  }
  if (!choir) for (const v of [12, 18.5, 25]) k.arch(new Frame(p(W, v - 2), p(W, v + 2), base), 2, 2.6, 2.3, v === 18.5 ? 9.4 : 7.2, { trim: tone(BRICK, 0.8), bars: 3, surround: 0.32 })
  else { // the long choir, which Gustav Vasa later had cut off to make room for the guns of the castle
    const c = [p(W, 11.5), p(W + 9, 11.5), p(W + 14, 15), p(W + 14, 22), p(W + 9, 25.5), p(W, 25.5)]; ringWalls(k, c, city, { base, eave: 12.6, col: BRICK, seed: 12, kind: 1 }); k.tent(c, p(W - 2, 18.5), p(W + 8.5, 18.5), base + 12.6, 11.5, 'shingle', dark); k.wall(c); k.raise(c, () => base + 17)
    for (const [a, b] of edges(c).slice(0, 5)) { const f = new Frame(a, b, base); k.arch(f, f.L / 2, 2.4, 1.9, 8.2, { trim: tone(BRICK, 0.8), bars: 2, surround: 0.28 }); for (const s of [0, f.L]) box(k.t, f.at(s, -0.8, 0.30), 0.8, 10.4, 0.8, { color: tone(BRICK, 0.84) }) }
  }
  // the tower
  const T: P2[] = [[-51.4, 86.4], [-47.6, 70.4], [-34.6, 73.5], [-38.5, 89.6]], tc = centre(T), H = 35, top = base + H; ringWalls(k, T, city, { base, eave: H, col: tone(BRICK, 0.97), seed: 14, kind: 1 }); k.wall(T); k.raise(T, () => top)
  for (const [a, b] of edges(T)) {
    const f = new Frame(a, b, base); for (const y of [11.5, 21.5, 31]) box(k.t, f.at(f.L / 2, y, 0.02), f.L + 0.1, 0.32, 0.22, { color: tone(BRICK, 0.78) }, true)
    for (const [y, h, w, m] of [[13.2, 6.6, 1.15, 5], [23.0, 6.8, 1.15, 5]]) for (let i = 0; i < m; i++) { const s = f.L * (i + 0.7) / (m + 0.4), sh = new THREE.Shape(); sh.moveTo(s - w / 2, 0); sh.lineTo(s + w / 2, 0); sh.lineTo(s + w / 2, h - w / 2); sh.absarc(s, h - w / 2, w / 2, 0, Math.PI, false); k.plate(f, sh, y, 0.04, LIME, 0, 20 + i, 0) }
    for (const s of [f.L / 2 - 2.6, f.L / 2 + 2.6]) k.arch(f, s, 23.6, 1.5, 5.4, { trim: tone(BRICK, 0.8), bars: 1, surround: 0.22 }); k.arch(f, f.L / 2, 2.6, 1.8, 6.4, { trim: tone(BRICK, 0.8), bars: 2 })
    const g = new THREE.Shape(); g.moveTo(-0.1, 0); g.lineTo(f.L + 0.1, 0); g.lineTo(f.L / 2, 8.2); k.plate(f, g, H, 0.5, tone(BRICK, 0.97), 1, 15, -0.42); for (const [q, d] of [[f.L * 0.25, 1], [f.L * 0.75, -1]]) box(k.t, f.at(q, H + 4.1, -0.12).multiply(new THREE.Matrix4().makeRotationZ(d * Math.atan2(8.2, f.L / 2))), Math.hypot(8.2, f.L / 2) + 0.2, 0.2, 0.62, { color: stone }, true)
  }
  const rot = Math.atan2(T[1][1] - T[0][1], T[1][0] - T[0][0]), M = T3(tc[0], top, -tc[1], rot + Math.PI / 8); k.tent(T, tc, tc, top, 9.5, 'shingle', dark); k.cone([6.6, 5.2, 4.2, 2.9, 1.5, 0.12], [1.0, 5.2, 9.5, 17.5, 27, 37], M, 8, 'shingle', dark)
  for (const q of T) { const m = T3(q[0] + (tc[0] - q[0]) * 0.13, top, -(q[1] + (tc[1] - q[1]) * 0.13), rot + Math.PI / 8); k.drum(m, [1.35, 1.35], [-2.2, 2.4], BRICK, 1, 8); k.cone([1.65, 0.9, 0.05], [2.4, 4.4, 8.6], m, 8, 'shingle', dark) }
  finial(k, tc[0], tc[1], top + 36.6, 3.2, true); void ne
}
