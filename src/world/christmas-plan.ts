// Where everything stands at Christmas: the market on Stortorget, the trees, the straw goat and the garlands over the streets.
// Worked out before the town is lit, so that the warm light of the stalls can be baked into the streets with the lanterns.
import type { City } from '../core/data'
import { hash, smooth } from '../core/data'

export interface Stall { x: number; y: number; yaw: number; goods: number }
export interface Fir { x: number; y: number; h: number; r: number; seed: number }
export interface Span { x0: number; y0: number; x1: number; y1: number; z: number; seed: number }
export interface Plan { stalls: Stall[]; firs: Fir[]; barrels: [number, number][]; goat: { x: number; y: number; yaw: number }; choir: { x: number; y: number; yaw: number }; tomte: { x: number; y: number; yaw: number }; spans: Span[]; circles: [number, number, number][] }

/** What the stalls sell, in the order the signs are painted. */
export const GOODS = ['Pepparkakor', 'Karameller', 'Glögg', 'Ljus', 'Vantar', 'Halmbockar', 'Korv & ost', 'Julpynt']
/** A stall is 2.6 m wide and 1.9 m deep; its front looks along yaw (0 = north, turning right). */
export const SW = 2.6, SD = 1.9
const D = Math.PI / 180

export function planChristmas(city: City): Plan {
  const stalls: Stall[] = [], add = (x: number, y: number, yaw: number, goods: number) => stalls.push({ x, y, yaw: yaw * D, goods })
  // two rows with a lane between them on the east side of the square
  for (let i = 0; i < 5; i++) { add(20.6, 1.6 + i * 3.15, 90, [7, 0, 4, 2, 5][i]); add(27.4, 1.9 + i * 3.15, -90, [1, 3, 6, 0, 7][i]) }
  // in front of Börshuset, with the way to its door left open
  add(9.2, 10.4, 199, 3); add(12.3, 11.45, 199, 1); add(15.4, 12.5, 199, 4); add(-3.6, 9.9, 170, 2); add(-7.0, 9.4, 170, 6)
  // along the houses to the south
  add(-7.4, -15.9, -32, 5); add(-4.6, -14.15, -32, 0); add(-1.8, -12.4, -32, 2)
  // Järntorget, where the market has spread to
  for (let i = 0; i < 3; i++) { add(135.4, -258.4 + i * 3.2, 90, [0, 2, 4][i]); add(142.4, -258.4 + i * 3.2, -90, [1, 7, 3][i]) }
  const firs: Fir[] = [{ x: -3, y: -1.6, h: 9.8, r: 2.35, seed: 3 }, { x: 148.2, y: -254, h: 8.4, r: 2.1, seed: 11 }, { x: 68, y: 90, h: 12, r: 2.9, seed: 23 }, { x: 312, y: 13, h: 31, r: 6.4, seed: 41 }]
  const goat = { x: 5.4, y: -11.6, yaw: 62 * D }, barrels: [number, number][] = [[-5.2, 6.6], [-1.9, 7.0], [23.9, 13.4], [0.4, -9.4], [138.9, -254.9]]
  const circles: [number, number, number][] = []
  for (const s of stalls) for (const u of [-0.86, 0, 0.86]) circles.push([s.x + Math.cos(s.yaw) * u, s.y - Math.sin(s.yaw) * u, 0.96])
  for (const f of firs) circles.push([f.x, f.y, f.r * 0.82]); for (const [x, y] of barrels) circles.push([x, y, 0.42])
  for (const u of [-0.55, 0.55]) circles.push([goat.x + Math.sin(goat.yaw) * u, goat.y + Math.cos(goat.yaw) * u, 0.62])

  const choir = { x: 0.2, y: -5.9, yaw: 108 * D }; for (const [f, u, r] of [[0.15, 0, 1.0], [-0.55, -1.25, 1.0], [-0.55, 1.25, 1.0]]) circles.push([choir.x + Math.sin(choir.yaw) * f + Math.cos(choir.yaw) * u, choir.y + Math.cos(choir.yaw) * f - Math.sin(choir.yaw) * u, r])

  // ---- garlands from house to house
  const spans: Span[] = [], wall = (x: number, y: number) => { const k = city.cell(x, y); return k >= 0 && city.roof[k] - city.terrain[k] >= 150 }
  const cast = (x: number, y: number, dx: number, dy: number) => { for (let d = 0.4; d < 7; d += 0.2) if (wall(x + dx * d, y + dy * d)) return d; return 0 }
  for (const [name, every] of [['Västerlånggatan', 13], ['Österlånggatan', 19], ['Stora Nygatan', 18], ['Köpmangatan', 12], ['Storkyrkobrinken', 14], ['Svartmangatan', 16], ['Kåkbrinken', 13], ['Kindstugatan', 15]] as [string, number][]) for (const s of city.d.streets) {
    if (s.name !== name) continue
    for (const l of s.l) { let left = every * 0.45; for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L
      for (let t = left; t < L; t += every) {
        const x = a[0] + ux * t, y = a[1] + uy * t, r = cast(x, y, uy, -ux), q = cast(x, y, -uy, ux); if (!r || !q || r + q < 2.4 || r + q > 11 || spans.some(o => Math.hypot((o.x0 + o.x1) / 2 - x, (o.y0 + o.y1) / 2 - y) < every * 0.6)) continue
        const g = city.ground(x, y), top = Math.min(city.roofAt(x + uy * (r + 1), y - ux * (r + 1)), city.roofAt(x - uy * (q + 1), y + ux * (q + 1))); if (top - g < 7) continue
        spans.push({ x0: x + uy * (r + 0.7), y0: y - ux * (r + 0.7), x1: x - uy * (q + 0.7), y1: y + ux * (q + 0.7), z: g + 5.7 + hash(spans.length) * 0.5, seed: spans.length })
      }
      left = left - L; while (left < 0) left += every } }
  }

  // ---- their light, added to the lanterns'
  const n = city.n, shine = (x: number, y: number, p: number, r: number) => {
    const i0 = Math.floor(x - city.x0), j0 = Math.floor(y - city.y0), R = Math.ceil(r)
    for (let j = j0 - R; j <= j0 + R; j++) for (let i = i0 - R; i <= i0 + R; i++) {
      if (i < 0 || j < 0 || i >= n || j >= n) continue; const X = city.x0 + i + 0.5, Y = city.y0 + j + 0.5, d = Math.hypot(X - x, Y - y); if (d > r) continue
      let hid = false; for (let t = 1; t < d - 1.2 && !hid; t++) hid = wall(x + (X - x) * t / d, y + (Y - y) * t / d); if (hid) continue
      const k = j * n + i, e = (city.lamp[k] / 255) ** 2 * 3 + p * smooth(r, 0, d) ** 1.5; city.lamp[k] = Math.min(255, Math.round(Math.sqrt(e / 3) * 255))
    }
  }
  for (const s of stalls) shine(s.x + Math.sin(s.yaw) * 1.5, s.y + Math.cos(s.yaw) * 1.5, 0.40, 6)
  shine(0.9, -6.1, 0.30, 5)
  for (const f of firs) shine(f.x, f.y, 0.55, f.r + 6); for (const s of spans) shine((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, 0.42, 7)
  return { stalls, firs, barrels, goat, choir, tomte: { x: 11, y: 5.8, yaw: 172 * D }, spans, circles }
}
