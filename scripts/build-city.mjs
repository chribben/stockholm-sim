// Turns the raw OpenStreetMap extracts into the compact city the browser loads:
//   public/data/city.json   buildings with roofs, lamps, trees, stairs, streets, backdrop
//   public/data/fields.bin  1 m rasters: terrain, roof heights, sky view, lamp light, shoreline, paving
// Local coordinates are metres from Stortorget: x = east, y = north (the renderer uses z = -north).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import earcutMod from 'earcut'
import pcMod from 'polygon-clipping'

const earcut = earcutMod.default ?? earcutMod
const pc = pcMod.default ?? pcMod
globalThis.self = globalThis.window = globalThis               // straight-skeleton's wasm wrapper only starts in a browser-like scope
const skeletonPkg = await import('straight-skeleton')
const { SkeletonBuilder } = skeletonPkg.default ?? skeletonPkg
const root = new URL('../', import.meta.url)
const load = n => JSON.parse(readFileSync(new URL(`data/raw/${n}.json`, root)))
const t0 = Date.now()
const log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s`, ...a)

const ORIGIN = [59.3250, 18.0707], MX = 56924, MY = 111407
const px = p => [(p.lon - ORIGIN[1]) * MX, (p.lat - ORIGIN[0]) * MY]
const r2 = v => Math.round(v * 100) / 100
const hash = n => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) / 4294967296 }

const core = load('core').elements, wide = load('backdrop').elements, dem = load('elevation')

// ---------------------------------------------------------------- raster frames
const N = 1024, X0 = -552, Y0 = -512                     // core raster, 1 m cells, row 0 = south
const WN = 1200, WC = 3, WX0 = -1800, WY0 = -1800         // wide raster, 3 m cells
const ci = (x, y) => { const i = Math.floor(x - X0), j = Math.floor(y - Y0); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i }

// even-odd scanline fill; the first ring sets the vertical range
function fillPoly(rings, frame, cb) {
  const { n, x0, y0, c } = frame
  let ymin = Infinity, ymax = -Infinity
  for (const p of rings[0]) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]) }
  const j0 = Math.max(0, Math.floor((ymin - y0) / c)), j1 = Math.min(n - 1, Math.ceil((ymax - y0) / c))
  for (let j = j0; j <= j1; j++) {
    const y = y0 + (j + 0.5) * c, xs = []
    for (const r of rings) for (let k = 0, m = r.length; k < m; k++) {
      const a = r[k], b = r[(k + 1) % m]
      if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]))
    }
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - x0) / c - 0.5)), i1 = Math.min(n - 1, Math.floor((xs[k + 1] - x0) / c - 0.5))
      for (let i = i0; i <= i1; i++) cb(j * n + i, x0 + (i + 0.5) * c, y)
    }
  }
}
const CORE = { n: N, x0: X0, y0: Y0, c: 1 }, HALF = { n: 2 * N, x0: X0, y0: Y0, c: 0.5 }, WIDE = { n: WN, x0: WX0, y0: WY0, c: WC }

// ---------------------------------------------------------------- geometry helpers
const area = r => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1] } return s / 2 }
const inRing = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c } return c }
const inPoly = (rs, x, y) => inRing(rs[0], x, y) && !rs.slice(1).some(r => inRing(r, x, y))
function clean(ring, tol = 0.09) {
  let r = ring.slice()
  if (r.length > 1 && Math.hypot(r[0][0] - r.at(-1)[0], r[0][1] - r.at(-1)[1]) < 0.02) r.pop()
  for (let changed = true; changed && r.length > 3;) {
    changed = false
    for (let i = 0; i < r.length && r.length > 3; i++) {
      const a = r[(i + r.length - 1) % r.length], b = r[i], c = r[(i + 1) % r.length]
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-6
      const d = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / L
      if (d < tol || Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.15) { r.splice(i, 1); changed = true; i-- }
    }
  }
  return r
}
function assemble(ways) {
  const segs = ways.map(w => w.slice()), out = []
  while (segs.length) {
    let cur = segs.shift()
    const same = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01
    for (let go = true; go && !same(cur[0], cur.at(-1));) {
      go = false
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i]
        if (same(cur.at(-1), s[0])) cur = cur.concat(s.slice(1))
        else if (same(cur.at(-1), s.at(-1))) cur = cur.concat(s.slice(0, -1).reverse())
        else continue
        segs.splice(i, 1); go = true; break
      }
    }
    out.push(cur)
  }
  return out
}
function polysOf(e) {                                       // → [[outer, ...holes], ...] outer CCW, holes CW
  let outers, inners = []
  if (e.type === 'way') outers = [e.geometry.map(px)]
  else {
    const g = role => assemble(e.members.filter(m => m.geometry && (role === 'outer' ? m.role !== 'inner' && m.role !== 'part' : m.role === 'inner')).map(m => m.geometry.map(px)))
    outers = g('outer'); inners = g('inner')
  }
  return outers.map(o => clean(o)).filter(o => o.length >= 3 && Math.abs(area(o)) > 3).map(o => {
    if (area(o) < 0) o.reverse()
    const holes = inners.map(h => clean(h)).filter(h => h.length >= 3 && Math.abs(area(h)) > 4 && inRing(o, h[0][0], h[0][1]))
    holes.forEach(h => { if (area(h) > 0) h.reverse() })
    return [o, ...holes]
  })
}
const num = v => { const f = parseFloat(v); return Number.isFinite(f) ? f : undefined }

// ---------------------------------------------------------------- shoreline and land
const shoreSegs = []
for (const e of [...wide, ...core]) {
  const t = e.tags ?? {}
  if (!(t.natural === 'coastline' || t.natural === 'water' || /^(island|islet)$/.test(t.place ?? ''))) continue
  if (t.natural === 'water' && e.type === 'way' && !/kanal|Mälaren|ström|fjärd/i.test(t.name ?? '')) continue
  if (t.place && e.type === 'relation' && /Djurg|Beck/.test(t.name)) continue
  const lines = e.type === 'way' ? [e.geometry] : e.members.filter(m => m.geometry).map(m => m.geometry)
  for (const l of lines) for (let i = 0; i + 1 < l.length; i++) {
    const a = px(l[i]), b = px(l[i + 1])
    if (Math.min(a[0], b[0]) < 2000 && Math.max(a[0], b[0]) > -2000 && Math.min(a[1], b[1]) < 2000 && Math.max(a[1], b[1]) > -2000) shoreSegs.push([a, b])
  }
}
// open water: Riddarfjärden and Strömmen, plus every mapped water surface that touches the area
const seeds = [[59.3225, 18.0550], [59.3262, 18.0790], [59.3280, 18.0745], [59.3246, 18.0790]].map(([lat, lon]) => px({ lat, lon }))
const waterPolys = wide.filter(e => e.tags?.natural === 'water' && (e.type === 'relation' || /kanal/i.test(e.tags.name ?? ''))).flatMap(e => {
  if (e.type === 'way') return [[e.geometry.map(px)]]
  const g = r => assemble(e.members.filter(m => m.geometry && m.role === r).map(m => m.geometry.map(px)))
  return [[...g('outer'), ...g('inner')]]
})
const islands = [...wide, ...core].filter(e => /^(island|islet)$/.test(e.tags?.place ?? '')).map(e => e.type === 'way' ? [e.geometry.map(px)] : assemble(e.members.filter(m => m.geometry && m.role !== 'inner').map(m => m.geometry.map(px))))
const closed = r => Math.hypot(r[0][0] - r.at(-1)[0], r[0][1] - r.at(-1)[1]) < 1
function landMask(f) {
  const { n, x0, y0, c } = f, g = new Uint8Array(n * n)      // 0 land, 1 shoreline, 2 water
  for (const [a, b] of shoreSegs) {
    const steps = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / c * 1.5) + 1
    for (let s = 0; s <= steps; s++) {
      const i = Math.floor((a[0] + (b[0] - a[0]) * s / steps - x0) / c), j = Math.floor((a[1] + (b[1] - a[1]) * s / steps - y0) / c)
      if (i >= 0 && j >= 0 && i < n && j < n) g[j * n + i] = 1
    }
  }
  // nothing is known outside the downloaded area, so the flood must not leave it
  for (let k = 0; k < n * n; k++) { const x = x0 + (k % n + .5) * c, y = y0 + ((k / n | 0) + .5) * c; if (x < -1740 || x > 1775 || y < -1440 || y > 1330) g[k] = 3 }
  const evenOdd = (rings, v) => { const r = rings.filter(closed); if (!r.length) return; const all = r.flat(); let lo = Infinity, hi = -Infinity; for (const p of all) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1] } fillPoly([[[0, lo], [0, hi]], ...r], f, k => { if (g[k] !== 1) g[k] = v }) }
  for (const w of waterPolys) evenOdd(w, 2)
  const stack = []
  for (const [x, y] of seeds) { const i = Math.floor((x - x0) / c), j = Math.floor((y - y0) / c); if (i >= 0 && j >= 0 && i < n && j < n && g[j * n + i] === 0) stack.push(j * n + i) }
  while (stack.length) {
    const k = stack.pop(); if (g[k]) continue
    g[k] = 2
    const i = k % n; if (i > 0) stack.push(k - 1); if (i < n - 1) stack.push(k + 1); if (k >= n) stack.push(k - n); if (k < n * (n - 1)) stack.push(k + n)
  }
  for (const i of islands) evenOdd(i, 0)
  // outside the download: water where the nearest known cell is water
  for (let k = 0; k < n * n; k++) if (g[k] === 3) { const i = k % n, j = k / n | 0, ci2 = Math.max(Math.ceil((-1738 - x0) / c), Math.min(Math.floor((1772 - x0) / c), i)), cj = Math.max(Math.ceil((-1438 - y0) / c), Math.min(Math.floor((1328 - y0) / c), j)); g[k] = g[cj * n + ci2] === 2 ? 4 : 5 }
  const land = new Uint8Array(n * n)
  for (let k = 0; k < n * n; k++) {
    if (g[k] === 0 || g[k] === 5) land[k] = 1
    else if (g[k] === 1) {                                   // artificial boundaries across open water stay water
      const i = k % n, j = k / n | 0
      for (let dj = -2; dj <= 2 && !land[k]; dj++) for (let di = -2; di <= 2; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < n && b < n && g[b * n + a] === 0) { land[k] = 1; break } }
    }
  }
  return land
}
const land = landMask(CORE), landW = landMask(WIDE)
log('land', (land.reduce((a, b) => a + b, 0) / N / N * 100).toFixed(1) + '% core', (landW.reduce((a, b) => a + b, 0) / WN / WN * 100).toFixed(1) + '% wide')

// Signed distance to the shoreline (positive on land), exact near the edge.
const bin = 32, sb = new Map()
const realShore = shoreSegs.filter(([a, b]) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01) return false
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = -(b[1] - a[1]) / L * 2.5, ny = (b[0] - a[0]) / L * 2.5
  const l1 = ci(mx + nx, my + ny), l2 = ci(mx - nx, my - ny)
  if (l1 < 0 || l2 < 0) return false
  return land[l1] !== land[l2]
})
const segKey = new Set(), shore = []
for (const [a, b] of realShore) {
  const k = [a, b].map(p => p.map(v => v.toFixed(1)).join()).sort().join('|'); if (segKey.has(k)) continue
  segKey.add(k)
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L
  const leftLand = land[ci((a[0] + b[0]) / 2 + nx * 2.5, (a[1] + b[1]) / 2 + ny * 2.5)]
  shore.push(leftLand ? [a, b] : [b, a])                     // land always on the left
}
for (const s of shore) {
  const [a, b] = s
  for (let i = Math.floor((Math.min(a[0], b[0]) - 14) / bin); i <= Math.floor((Math.max(a[0], b[0]) + 14) / bin); i++)
    for (let j = Math.floor((Math.min(a[1], b[1]) - 14) / bin); j <= Math.floor((Math.max(a[1], b[1]) + 14) / bin); j++) {
      const k = i + ',' + j; (sb.get(k) ?? sb.set(k, []).get(k)).push(s)
    }
}
const segDist = (a, b, x, y) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1e-9))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) }
const shoreSdf = new Float32Array(N * N)
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = X0 + i + 0.5, y = Y0 + j + 0.5; let d = 12
  for (const s of sb.get(Math.floor(x / bin) + ',' + Math.floor(y / bin)) ?? []) d = Math.min(d, segDist(s[0], s[1], x, y))
  shoreSdf[j * N + i] = land[j * N + i] ? d : -d
}
log('shore', shore.length)

// ---------------------------------------------------------------- terrain: hand-set street levels, smoothly interpolated
const streets = {}
for (const e of core) if (e.type === 'way' && e.tags?.highway && e.tags.name) (streets[e.tags.name] ??= []).push(e.geometry.map(px))
const cross = (a, b) => {
  let best = [1e9]
  for (const s of streets[a] ?? []) for (const p of s) for (const l of streets[b] ?? []) for (let i = 0; i + 1 < l.length; i++) { const d = segDist(l[i], l[i + 1], p[0], p[1]); if (d < best[0]) best = [d, p] }
  if (!best[1]) throw new Error(`no crossing ${a} x ${b}`)
  return best[1]
}
const ctl = [
  // Stortorget and the church, the top of the island (the square falls gently to the west)
  [5, -5, 13.5], [-20, 10, 12.7], [-17, -22, 12.5], [32, -8, 14.0], [28, -28, 13.7], [-55, 75, 12.6], [-10, 62, 14.1], [24, 95, 14.2], [46, 97, 13.6], [30, 40, 14.1], [-22, 30, 13.0],
  // Slottsbacken runs down to the harbour
  [75, 112, 12.0], [102, 122, 10.0], [121, 137, 8.2], [160, 152, 5.4], [200, 170, 3.4], [217, 192, 2.8],
  // palace surroundings
  [-35, 185, 11.6], [-20, 150, 12.4], [55, 190, 11.5], [-60, 182, 11.3], [-78, 193, 3.6], [-100, 195, 3.6], [-83, 221, 3.3], [-115, 170, 4.2], [0, 335, 2.8], [60, 350, 2.7], [-60, 285, 3.0], [150, 225, 7.2], [120, 255, 7.2], [20, 300, 3.4],
  // eastern slope and Skeppsbron
  [157, 130, 5.8], [183, 47, 6.4], [186, -18, 6.3], [186, -39, 6.2], [178, -120, 5.8], [158, -237, 4.8], [168, 14, 9.2], [151, 9, 10.3], [100, 9, 12.5], [55, 11, 13.6],
  [130, 103, 9.0], [154, 40, 9.4], [160, -47, 9.6], [148, -141, 9.0], [109, 58, 10.4], [108, 97, 10.6], [60, 45, 12.8], [273, 165, 2.5], [290, 0, 2.4], [270, -180, 2.4], [225, -330, 2.6], [215, -389, 3.0], [240, 60, 3.0], [235, -90, 3.0],
  // southern ridge
  [126, -149, 10.0], [133, -60, 11.8], [128, -15, 12.3], [60, -74, 13.0], [34, -100, 12.3], [10, -65, 12.8], [118, -125, 10.6], [75, -95, 12.4], [143, -168, 9.2], [110, -204, 9.9], [162, -171, 8.6], [162, -156, 8.7], [167, -147, 6.1], [164, -209, 6.6], [164, -221, 5.2],
  [121, -207, 10.3], [116, -225, 5.0], [111, -240, 4.8], [130, -256, 4.5], [152, -240, 4.8],
  // western slope and Munkbron
  [-118, 192, 3.8], [-212, 91, 4.0], [-230, 60, 3.8], [-223, 82, 3.9], [17, -213, 3.4], [-188, -45, 2.7], [-23, -248, 2.9], [30, -262, 2.6], [94, -300, 2.6], [-60, -245, 2.6], [-228, -10, 2.7], [-192, -158, 2.5],
  // Riddarholmen and Helgeandsholmen
  [-452, 92, 11.4], [-389, 11, 9.6], [-345, -35, 8.6], [-400, 60, 9.8], [-310, 105, 4.2], [-300, 20, 3.4], [-430, -20, 8.0], [-150, 300, 3.8], [-210, 270, 4.0],
]
for (const [a, b, h] of [['Västerlånggatan', 'Storkyrkobrinken', 6.3], ['Västerlånggatan', 'Kåkbrinken', 8.0], ['Västerlånggatan', 'Tyska Brinken', 7.4], ['Prästgatan', 'Storkyrkobrinken', 9.6], ['Prästgatan', 'Kåkbrinken', 11.4],
  ['Prästgatan', 'Tyska Brinken', 11.0], ['Stora Nygatan', 'Kåkbrinken', 3.7], ['Stora Nygatan', 'Tyska Brinken', 3.5], ['Lilla Nygatan', 'Tyska Brinken', 2.9], ['Trångsund', 'Storkyrkobrinken', 12.2]]) ctl.push([...cross(a, b), h])
const Nshore = []
{ let acc = 0; for (const [a, b] of shore) { acc += Math.hypot(b[0] - a[0], b[1] - a[1]); if (acc > 26) { acc = 0; Nshore.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2.2]) } } }
const far = (p, d) => ctl.every(c => Math.hypot(c[0] - p[0], c[1] - p[1]) > d)
const pts = [...ctl, ...Nshore.filter(p => far(p, 14))]
// thin-plate spline
const phi = r2v => r2v < 1e-9 ? 0 : 0.5 * r2v * Math.log(r2v)
const n = pts.length, M = n + 3, A = Array.from({ length: M }, () => new Float64Array(M + 1))
for (let i = 0; i < n; i++) {
  for (let j = 0; j < n; j++) A[i][j] = phi(((pts[i][0] - pts[j][0]) ** 2 + (pts[i][1] - pts[j][1]) ** 2) / 1e4)
  A[i][i] += 0.004
  A[i][n] = A[n][i] = 1; A[i][n + 1] = A[n + 1][i] = pts[i][0] / 100; A[i][n + 2] = A[n + 2][i] = pts[i][1] / 100; A[i][M] = pts[i][2]
}
for (let c = 0; c < M; c++) {
  let p = c; for (let r = c + 1; r < M; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r
  ;[A[c], A[p]] = [A[p], A[c]]
  for (let r = c + 1; r < M; r++) { const f = A[r][c] / A[c][c]; if (f) for (let k = c; k <= M; k++) A[r][k] -= f * A[c][k] }
}
const W = new Float64Array(M)
for (let r = M - 1; r >= 0; r--) { let s = A[r][M]; for (let k = r + 1; k < M; k++) s -= A[r][k] * W[k]; W[r] = s / A[r][r] }
const tps = (x, y) => { let s = W[n] + W[n + 1] * x / 100 + W[n + 2] * y / 100; for (let i = 0; i < n; i++) s += W[i] * phi(((x - pts[i][0]) ** 2 + (y - pts[i][1]) ** 2) / 1e4); return s }
const terrain = new Float32Array(N * N)
{ // evaluate on a 4 m lattice, then interpolate
  const q = N / 4 + 1, g = new Float32Array(q * q)
  for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) g[j * q + i] = Math.max(2.0, Math.min(14.6, tps(X0 + i * 4, Y0 + j * 4)))
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / 4, v = (j + 0.5) / 4, a = u | 0, b = v | 0, f = u - a, h = v - b
    terrain[j * N + i] = (g[b * q + a] * (1 - f) + g[b * q + a + 1] * f) * (1 - h) + (g[(b + 1) * q + a] * (1 - f) + g[(b + 1) * q + a + 1] * f) * h
  }
}
const ground = (x, y) => {
  const u = Math.max(0, Math.min(N - 1.001, x - X0 - 0.5)), v = Math.max(0, Math.min(N - 1.001, y - Y0 - 0.5)), a = u | 0, b = v | 0, f = u - a, h = v - b
  return (terrain[b * N + a] * (1 - f) + terrain[b * N + a + 1] * f) * (1 - h) + (terrain[(b + 1) * N + a] * (1 - f) + terrain[(b + 1) * N + a + 1] * f) * h
}
// Mårten Trotzigs gränd: the mapped outlines leave 3.1 m between the houses, but the lane tapers to 90 cm.
// Both walls are moved in evenly, to 2 m at the foot and 0.95 m at the top, and the steps follow the middle.
const LANE = { walls: { w1097581360: [[[110.54, -236.29], [111.06, -236.46]], [[119.61, -208.68], [120.64, -209.02]]], w1097511200: [[[122.84, -208.82], [121.81, -208.48]], [[113.08, -238.47], [112.56, -238.30]]] }, top: [121.62, -207.54], foot: [115.65, -225.69], end: [111.81, -237.38] }

// stairs: make the ground under each flight an even ramp
const stairs = []
for (const e of core) {
  if (e.type !== 'way' || e.tags?.highway !== 'steps' || e.tags.tunnel || e.tags.covered) continue
  const g = /Trotzig/.test(e.tags.name ?? '') && num(e.tags['step_count']) === 36 ? [LANE.top, LANE.foot] : e.geometry.map(px), a = g[0], b = g.at(-1), k = ci(...a), m = ci(...b)
  if (k < 0 || m < 0 || !land[k] || !land[m]) continue
  const L = g.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - g[i][0], p[1] - g[i][1]), 0)
  let ha = ground(...a), hb = ground(...b), steps = num(e.tags['step_count'])
  if (Math.abs(ha - hb) < 0.35) continue
  if (steps && Math.abs(ha - hb) / steps > 0.2) steps = Math.round(Math.abs(ha - hb) / 0.17)
  steps ??= Math.max(2, Math.round(Math.abs(ha - hb) / 0.16))
  stairs.push({ p: g.map(q => q.map(r2)), a: r2(ha), b: r2(hb), n: steps, w: num(e.tags.width) ?? 2.4, name: e.tags.name, L: r2(L) })
}
for (const s of stairs) {
  const R = Math.max(1.6, s.w / 2 + 0.8); let acc = 0
  for (let i = 0; i + 1 < s.p.length; i++) {
    const [a, b] = [s.p[i], s.p[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (let y = Math.min(a[1], b[1]) - R - 2; y < Math.max(a[1], b[1]) + R + 2; y++) for (let x = Math.min(a[0], b[0]) - R - 2; x < Math.max(a[0], b[0]) + R + 2; x++) {
      const t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (l * l); if (t < -0.02 || t > 1.02) continue
      const d = segDist(a, b, x, y), w = 1 - Math.max(0, Math.min(1, (d - R) / 2)), k = ci(x, y); if (k < 0 || w <= 0) continue
      terrain[k] += (s.a + (s.b - s.a) * (acc + t * l) / s.L - terrain[k]) * w
    }
    acc += l
  }
}
log('terrain', pts.length, 'control points,', stairs.length, 'flights of stairs')

// ---------------------------------------------------------------- buildings
const LANDMARK = { w8049504: 'storkyrkan', w8049509: 'tyska', w23841420: 'riddarholm', w406181935: 'schantz', w406181936: 'seyfridtz', r255059: 'borshuset', r34394: 'slottet', w8049544: 'riddarhuset', r34395: 'riksdag' }
const inCore = p => p[0] > X0 + 20 && p[0] < X0 + N - 20 && p[1] > Y0 + 20 && p[1] < Y0 + N - 20
// "home" islands get full detail: everything between the shoreline of Stadsholmen, Riddarholmen and Helgeandsholmen
const home = (x, y) => x > -560 && x < 330 && y < 420 && y > -330 && !(y > 330 && x > -60 && x < 125 ? false : y > 385) && !(x < -60 && y > 372) && !(x < -230 && y < -140) && !(x > 330)
const skip = t => /^(roof|houseboat|boat|ship|bridge|service|carport|container|kiosk)$/.test(t.building) || t.location === 'underground' || num(t.layer) < 0
const buildings = [], seen = new Set()
for (const e of core) {
  const t = e.tags; if (!t?.building || skip(t) || seen.has(e.type + e.id)) continue
  seen.add(e.type + e.id)
  for (const rings of polysOf(e)) {
    const c = rings[0].reduce((s, p) => [s[0] + p[0] / rings[0].length, s[1] + p[1] / rings[0].length], [0, 0])
    if (!inCore(c) || !home(...c)) continue
    const k = ci(...c); if (k < 0 || (!land[k] && Math.abs(area(rings[0])) < 300)) continue
    buildings.push({ id: e.type[0] + e.id, seed: e.id, t, rings, c, ar: Math.abs(area(rings[0])) - rings.slice(1).reduce((s, r) => s + Math.abs(area(r)), 0) })
  }
}
// drop outlines that sit inside a bigger one (double-mapped)
for (const b of buildings) b.dup = buildings.some(o => o !== b && o.ar > b.ar * 1.02 && inPoly(o.rings, ...b.c) && b.rings[0].filter(p => inPoly(o.rings, p[0] * .98 + b.c[0] * .02, p[1] * .98 + b.c[1] * .02)).length > b.rings[0].length * .8)
const B = buildings.filter(b => !b.dup)
for (const [id, moves] of Object.entries(LANE.walls)) for (const [from, to] of moves) {
  const q = B.find(b => b.id === id)?.rings[0].find(p => Math.hypot(p[0] - from[0], p[1] - from[1]) < 0.05)
  if (q) { q[0] = to[0]; q[1] = to[1] } else console.warn('lane wall not found, the map has changed:', id, from)
}
log('buildings', B.length, 'dropped', buildings.length - B.length)

const idHalf = new Int32Array(4 * N * N).fill(-1)
B.forEach((b, i) => fillPoly(b.rings, HALF, k => { idHalf[k] = i }))
const hid = (x, y) => { const i = Math.floor((x - X0) * 2), j = Math.floor((y - Y0) * 2); return i < 0 || j < 0 || i >= 2 * N || j >= 2 * N ? -2 : idHalf[j * 2 * N + i] }

// where can you walk? flood from Stortorget over land that is not a building
const reach = new Uint8Array(4 * N * N)
{
  const n2 = 2 * N, st = [Math.floor((5 - X0) * 2) + Math.floor((-10 - Y0) * 2) * n2]
  while (st.length) {
    const k = st.pop(); if (reach[k]) continue
    const i = k % n2, j = k / n2 | 0
    if (idHalf[k] >= 0 || !land[(j >> 1) * N + (i >> 1)]) continue
    reach[k] = 1; if (i) st.push(k - 1); if (i < n2 - 1) st.push(k + 1); if (j) st.push(k - n2); if (j < n2 - 1) st.push(k + n2)
  }
}
const reachAt = (x, y) => { const i = Math.floor((x - X0) * 2), j = Math.floor((y - Y0) * 2); return i >= 0 && j >= 0 && i < 2 * N && j < 2 * N && reach[j * 2 * N + i] }

// ---------------------------------------------------------------- roofs
await SkeletonBuilder.init()
function skeleton(rings) {
  try {
    const s = SkeletonBuilder.buildFromPolygon(rings.map(r => [...r, r[0]]))
    return s && s.vertices.every(v => v.every(Number.isFinite)) ? s : null
  } catch { return null }
}
// Party walls are pushed far outwards before computing the skeleton, so roofs run straight through to a gable there.
function shifted(ring, flag, D) {
  const m = ring.length, L = ring.map((a, i) => { const b = ring[(i + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1]); const nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, o = flag[i] ? D : 0; return { p: [a[0] + nx * o, a[1] + ny * o], d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], q: [b[0] + nx * o, b[1] + ny * o], o } })
  const out = []
  for (let i = 0; i < m; i++) {
    const e = L[(i + m - 1) % m], f = L[i], cr = e.d[0] * f.d[1] - e.d[1] * f.d[0]
    if (e.o === f.o && !e.o) { out.push([f.p, i]); continue }
    if (Math.abs(cr) < 0.35) { if (e.o === f.o) out.push([f.p, i]); else { out.push([e.q, (i + m - 1) % m]); out.push([f.p, i]) } continue }
    const s = ((f.p[0] - e.p[0]) * f.d[1] - (f.p[1] - e.p[1]) * f.d[0]) / cr
    out.push([[e.p[0] + e.d[0] * s, e.p[1] + e.d[1] * s], i])
  }
  return out
}
const simple = r => { for (let i = 0; i < r.length; i++) for (let j = i + 2; j < r.length; j++) { if (!i && j === r.length - 1) continue; const [a, b, c, d] = [r[i], r[i + 1], r[j], r[(j + 1) % r.length]]; const o = (p, q, s) => (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]); if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return false } return true }

function facesOf(rings, party) {
  const inner = rings.slice(1)
  let use = rings, extended = false
  if (party?.some(Boolean) && !party.every(Boolean)) {
    for (const D of [22, 9]) {
      const s = shifted(rings[0], party, D).map(v => v[0]), cl = clean(s, 0.02)
      if (cl.length >= 3 && area(cl) > area(rings[0]) && simple(cl)) { use = [cl, ...inner]; extended = true; break }
    }
  }
  let sk = skeleton(use)
  if (!sk && extended) { extended = false; use = rings; sk = skeleton(rings) }
  if (!sk) return null
  const edges = use.flatMap(r => r.map((a, i) => [a, r[(i + 1) % r.length]]))
  const out = []
  for (const poly of sk.polygons) {
    const v = poly.map(i => sk.vertices[i]); if (v.length < 3) continue
    // the source edge is the side whose two ends have time 0
    let e = null
    for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length]; if (a[2] < 1e-4 && b[2] < 1e-4 && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.02) { e = [[a[0], a[1]], [b[0], b[1]]]; break } }
    if (!e) continue
    let best = null, bd = 1e9
    for (const s of edges) { const d = Math.hypot(s[0][0] - e[0][0], s[0][1] - e[0][1]) + Math.hypot(s[1][0] - e[1][0], s[1][1] - e[1][1]), d2 = Math.hypot(s[0][0] - e[1][0], s[0][1] - e[1][1]) + Math.hypot(s[1][0] - e[0][0], s[1][1] - e[0][1]); const m = Math.min(d, d2); if (m < bd) { bd = m; best = s } }
    let P = [v.map(q => [q[0], q[1]])]
    if (extended) {
      try { const c = pc.intersection([[...P[0], P[0][0]]], rings.map(r => [...r, r[0]])); P = c.map(m => m[0].slice(0, -1)) } catch { continue }
    }
    for (const p of P) if (p.length >= 3 && Math.abs(area(p)) > 0.02) { if (area(p) < 0) p.reverse(); out.push({ e: best, p }) }
  }
  return out
}
const lineT = (e, x, y) => { const dx = e[1][0] - e[0][0], dy = e[1][1] - e[0][1], l = Math.hypot(dx, dy); return (dx * (y - e[0][1]) - dy * (x - e[0][0])) / l }   // distance to the left of the edge
function clipT(e, p, t, keepBelow) {
  const out = [], s = keepBelow ? 1 : -1
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], da = (t - lineT(e, ...a)) * s, db = (t - lineT(e, ...b)) * s
    if (da >= 0) out.push(a)
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const f = da / (da - db); out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]) }
  }
  return out
}
// profile: [[t0, slope], [t1, slope], ...] piecewise linear height above the eaves
function roofMesh(rings, party, profile) {
  const faces = facesOf(rings, party); if (!faces) return null
  const zAt = t => { let z = 0; for (let i = 0; i < profile.length; i++) { const a = profile[i][0], b = profile[i + 1]?.[0] ?? 1e9; if (t <= a) break; z += (Math.min(t, b) - a) * profile[i][1] } return z }
  const f = []; let maxT = 0, maxZ = 0
  for (const { e, p } of faces) {
    for (const q of p) maxT = Math.max(maxT, lineT(e, ...q))
    for (let i = 0; i < profile.length; i++) {
      let c = p
      if (i > 0) c = clipT(e, c, profile[i][0], false)
      if (profile[i + 1]) c = clipT(e, c, profile[i + 1][0], true)
      if (c.length < 3 || Math.abs(area(c)) < 0.01) continue
      const tri = earcut(c.flat()); if (!tri.length) continue
      const z = c.map(q => zAt(Math.max(0, lineT(e, ...q)))); maxZ = Math.max(maxZ, ...z)
      const dx = e[1][0] - e[0][0], dy = e[1][1] - e[0][1], l = Math.hypot(dx, dy)
      f.push({ s: profile[i][1], d: [r2(dx / l), r2(dy / l)], v: c.flatMap((q, k) => [r2(q[0]), r2(q[1]), r2(z[k])]), t: tri, e, p: c })
    }
  }
  return { f, maxT, maxZ, zAt }
}

const COL = { yellow: '#D9A24E', brown: '#A56A42', white: '#E6DCC8', red: '#A9482F', orange: '#CB7A3C', lightyellow: '#E5C98C', beige: '#D8C19A', pink: '#D3A08A', lightgrey: '#C9C2B4', peachpuff: '#E2B78F', bisque: '#E3C3A0', grey: '#B5AEA1' }
const roofRaster = new Float32Array(4 * N * N)
function rasterRoof(mesh, eaveAbs) {
  for (const f of mesh.f) for (let i = 0; i < f.t.length; i += 3) {
    const [a, b, c] = [f.t[i], f.t[i + 1], f.t[i + 2]].map(k => [f.v[k * 3], f.v[k * 3 + 1], f.v[k * 3 + 2]])
    const D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(D) < 1e-6) continue
    fillPoly([[a, b, c]], HALF, (k, x, y) => { const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D; roofRaster[k] = Math.max(roofRaster[k], eaveAbs + u * a[2] + v * b[2] + (1 - u - v) * c[2]) })
  }
}
let failed = 0
const out = []
B.forEach((b, bi) => {
  const { t, rings, seed } = b, h1 = hash(seed), h2 = hash(seed + 7), h3 = hash(seed + 13)
  const lm = LANDMARK[b.id]
  const gs = []; for (const r of rings.slice(0, 1)) for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length]; for (const f of [0, 0.5]) gs.push(ground(a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f)) }
  gs.sort((x, y) => x - y)
  const base = gs[Math.floor(gs.length * 0.7)], low = gs[0], meanG = gs.reduce((s, v) => s + v, 0) / gs.length
  // edge flags per ring: 0 street, 1 party wall, 2 courtyard
  const flags = rings.map((r, ri) => r.map((a, i) => {
    const c = r[(i + 1) % r.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = (c[1] - a[1]) / l, ny = -(c[0] - a[0]) / l
    let pw = 0, st = 0; const S = 5
    for (let s = 0; s < S; s++) { const f = (s + 0.5) / S, x = a[0] + (c[0] - a[0]) * f, y = a[1] + (c[1] - a[1]) * f; if (hid(x + nx * 0.8, y + ny * 0.8) >= 0 && hid(x + nx * 0.8, y + ny * 0.8) !== bi) pw++; else if (reachAt(x + nx * 0.9, y + ny * 0.9)) st++ }
    return pw > S / 2 ? 1 : st ? 0 : 2
  }))
  let lv = num(t['building:levels']), H = num(t.height), rh = num(t['roof:height'])
  if (H && H > 45 && !lm) H = 24
  const shape = t['roof:shape']
  lv ??= H ? Math.max(1, Math.round((H - (rh ?? 4.5) - 0.6) / 3.3)) : b.ar < 45 ? 1 : b.ar < 110 ? 3 : 4
  // eaves height above the 'base' level
  let eave = H ? H - (rh ?? Math.min(5.5, H * 0.28)) : 3.9 + (lv - 1) * 3.2 + 0.35
  if (H) eave -= Math.max(0, base - meanG)
  if (lv >= 4 && !lm && !H) eave = Math.min(eave, 17.2)
  eave = Math.max(2.6, eave)
  if (lm === 'borshuset') eave = 16.8 // the mapped 29 m is to the top of the lantern
  const mans = /gambrel|mansard/.test(shape ?? '') || (!shape && lv >= 3 && h1 < 0.3)
  const flat = shape === 'flat' || (b.ar < 14)
  const tan = flat ? 0.04 : 0.62 + h2 * 0.28
  // probe the depth of the plan so roofs never get taller than they should
  const probe = roofMesh(rings, flags[0].map(f => f === 1 && !lm), [[0, 1]])
  let mesh = null
  if (probe) {
    const T = probe.maxT, cap = rh ?? (lm ? 7 : Math.min(6.6, 2.2 + T * 0.62))
    const slope = Math.min(tan, cap / Math.max(T, 0.1))
    const prof = mans && T > 3 ? [[0, 2.0], [1.35, Math.min(0.55, Math.max(0.12, (cap - 2.7) / Math.max(1, T - 1.35)))]] : T * tan > cap && T > 6 && !flat ? [[0, tan], [cap / tan * 0.86, 0.1]] : [[0, slope]]
    mesh = roofMesh(rings, flags[0].map(f => f === 1 && !lm), prof)
  }
  if (!mesh) { failed++; const tri = earcut(rings.flat(2), rings.slice(1).reduce((s, r) => [...s, (s.at(-1) ?? 0) + (s.length ? rings[s.length].length : rings[0].length)], [])); const all = rings.flat(); mesh = { f: [{ s: 0, d: [1, 0], v: all.flatMap(q => [r2(q[0]), r2(q[1]), 0.1]), t: tri, e: [rings[0][0], rings[0][1]], p: rings[0] }], maxT: 0, maxZ: 0.1 } }
  if (!['slottet', 'storkyrkan', 'tyska', 'riddarholm'].includes(lm)) rasterRoof(mesh, base + eave)
  // gables: where a roof face meets an outer edge above the eaves, a wall must close it
  const gables = []
  for (const f of mesh.f) for (let i = 0; i < f.p.length; i++) {
    const j = (i + 1) % f.p.length, z1 = f.v[i * 3 + 2], z2 = f.v[j * 3 + 2]; if (z1 < 0.05 && z2 < 0.05) continue
    const a = f.p[i], c = f.p[j]; if (Math.hypot(a[0] - c[0], a[1] - c[1]) < 0.05) continue
    if (rings.some(r => r.some((p, k) => { const q = r[(k + 1) % r.length]; return segDist(p, q, ...a) < 0.04 && segDist(p, q, ...c) < 0.04 }))) gables.push(r2(a[0]), r2(a[1]), z1, r2(c[0]), r2(c[1]), z2)
  }
  // chimneys near the ridge, dormers over the street
  const chim = [], dorm = []
  if (!lm && mesh.maxT > 2.2 && !flat) {
    const cand = []
    for (const f of mesh.f) for (let k = 0; k < 14; k++) {
      const u = hash(seed + k * 31 + f.t.length), v = hash(seed + k * 57 + 3), i = Math.floor(hash(seed + k) * f.t.length / 3) * 3
      const [p, q, r] = [f.t[i], f.t[i + 1], f.t[i + 2]].map(m => [f.v[m * 3], f.v[m * 3 + 1], f.v[m * 3 + 2]]), s = Math.sqrt(u)
      const pt = [0, 1, 2].map(m => p[m] * (1 - s) + q[m] * s * (1 - v) + r[m] * s * v)
      if (pt[2] > mesh.maxZ * 0.7) cand.push([...pt, Math.atan2(f.d[1], f.d[0])])
    }
    cand.sort((a, c) => c[2] - a[2])
    for (const c of cand) { if (chim.length / 4 >= Math.max(1, Math.min(7, b.ar / 75))) break; let ok = true; for (let i = 0; i < chim.length; i += 4) if (Math.hypot(chim[i] - c[0], chim[i + 1] - c[1]) < 5) ok = false; if (ok && inPoly(rings, c[0], c[1])) chim.push(...c.map(r2)) }
    if (lv >= 3 && h3 < 0.8) {
      const done = new Set()
      for (const f of mesh.f) {
        const [a, c] = f.e, key = a.join(); if (done.has(key)) continue
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 6.5) continue
        const nx = -(c[1] - a[1]) / L, ny = (c[0] - a[0]) / L, tt = mans ? 0.45 : 1.15
        if (!reachAt((a[0] + c[0]) / 2 - nx, (a[1] + c[1]) / 2 - ny)) continue
        done.add(key)
        const m = Math.floor((L - 2.4) / (3.6 + h2 * 1.8))
        for (let i = 0; i < m; i++) {
          const s = L * (i + 0.5) / m, x = a[0] + (c[0] - a[0]) * s / L + nx * tt, y = a[1] + (c[1] - a[1]) * s / L + ny * tt
          const far = [x + nx * 1.8, y + ny * 1.8]
          if (mesh.f.some(g => g.e === f.e && inRing(g.p, x, y)) && mesh.f.some(g => g.e === f.e && inRing(g.p, ...far))) dorm.push(r2(x), r2(y), r2(mesh.zAt?.(tt) ?? tt * tan), r2(Math.atan2(ny, nx)))
        }
      }
    }
  }
  const rc = t['roof:colour'], rm = t['roof:material']
  const roof = /copper/.test(rm) || /quamarine|green/.test(rc ?? '') ? 'copper' : /red|firebrick/.test(rc ?? '') || rm === 'roof_tiles' ? 'tile' : rc ? 'metal' : h2 < 0.42 ? 'tile' : 'metal'
  const bc = t['building:colour']
  out.push({
    id: b.id, seed: seed % 100000, name: t.name, lm, rings: rings.map(r => r.map(p => p.map(r2))), flags, base: r2(base), low: r2(low), eave: r2(eave), lv: Math.max(1, Math.round(lv)),
    col: bc ? (bc[0] === '#' ? bc : COL[bc]) : undefined, brick: /brick/.test(t['building:material'] ?? '') && !!lm, roof, mans: mans ? 1 : 0, rz: r2(mesh.maxZ),
    rf: mesh.f.map(f => ({ s: r2(f.s), d: f.d, v: f.v, t: f.t })), gab: gables, chim, dorm, year: t.start_date, doors: [], shops: [],
  })
})
log('roofs, fallback flat:', failed)

// ---------------------------------------------------------------- landmark parts
const partsOf = { slottet: [34394, -90, 100, 200, 330], storkyrkan: [0, -60, 40, 60, 130], tyska: [0, 10, -130, 80, -70], riddarholm: [0, -385, -70, -290, 0] }
const parts = {}
for (const [k, [, x0, y0, x1, y1]] of Object.entries(partsOf)) {
  parts[k] = []
  for (const e of core) {
    if (!e.tags?.['building:part'] || (e.type === 'way' && !e.geometry)) continue
    for (const rings of polysOf(e)) {
      if (!rings[0].every(p => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1)) continue
      const t = e.tags, T = roofMesh(rings, null, [[0, 1]])?.maxT ?? 1, rh = num(t['roof:height']) ?? 0
      const prof = /pyram|hip|dome/.test(t['roof:shape'] ?? '') && rh ? [[0, rh / T]] : [[0, 0.03]]
      parts[k].push({ id: e.id, rings: rings.map(r => r.map(p => p.map(r2))), h: num(t.height), min: num(t.min_height) ?? 0, rh, shape: t['roof:shape'], dir: num(t['roof:direction']), rf: (roofMesh(rings, null, prof)?.f ?? []).map(f => ({ s: r2(f.s), d: f.d, v: f.v, t: f.t })) })
    }
  }
}
// heights the shadows and sky-view need for landmarks
const PAL = 38.0
for (const p of parts.slottet) { const top = p.h >= 30 ? PAL : p.h >= 20 ? 28 : p.h; fillPoly(p.rings, HALF, k => { roofRaster[k] = Math.max(roofRaster[k], top) }) }
for (const [k, g] of [['storkyrkan', 13.6], ['tyska', 12], ['riddarholm', 8.6]]) {
  for (const p of parts[k]) if (p.min < 1) fillPoly(p.rings, HALF, q => { roofRaster[q] = Math.max(roofRaster[q], g + p.h - (p.rh ?? 0) * 0.5) })
  const b = out.find(o => o.lm === k); fillPoly(b.rings, HALF, q => { roofRaster[q] = Math.max(roofRaster[q], g + (k === 'tyska' ? 19 : k === 'riddarholm' ? 21 : 14)) })
}

// ---------------------------------------------------------------- doors and shops from map nodes
const edgeIndex = new Map()
out.forEach((b, bi) => b.rings.forEach((r, ri) => r.forEach((a, i) => {
  if (b.flags[ri][i]) return
  const c = r[(i + 1) % r.length]
  for (let x = Math.floor((Math.min(a[0], c[0]) - 8) / 16); x <= Math.floor((Math.max(a[0], c[0]) + 8) / 16); x++) for (let y = Math.floor((Math.min(a[1], c[1]) - 8) / 16); y <= Math.floor((Math.max(a[1], c[1]) + 8) / 16); y++) { const k = x + ',' + y; (edgeIndex.get(k) ?? edgeIndex.set(k, []).get(k)).push([bi, ri, i, a, c]) }
})))
const snap = (p, R) => { let best = null, bd = R; for (const s of edgeIndex.get(Math.floor(p[0] / 16) + ',' + Math.floor(p[1] / 16)) ?? []) { const d = segDist(s[3], s[4], ...p); if (d < bd) { bd = d; best = s } } if (!best) return null; const [bi, ri, i, a, c] = best, L = Math.hypot(c[0] - a[0], c[1] - a[1]); return { bi, ri, i, L, s: Math.max(0, Math.min(L, ((p[0] - a[0]) * (c[0] - a[0]) + (p[1] - a[1]) * (c[1] - a[1])) / L)), a, c, d: bd } }
let nd = 0, ns = 0
for (const e of core) {
  if (e.type !== 'node' || !e.tags) continue
  if (e.tags.entrance) { const s = snap(px(e), 1.2); if (s) { out[s.bi].doors.push([s.ri, s.i, r2(s.s), e.tags.entrance === 'main' ? 1 : 0]); nd++ } }
  else if (e.tags.shop || /^(cafe|restaurant|bar|pub|fast_food)$/.test(e.tags.amenity ?? '')) { const s = snap(px(e), 7.5); if (s) { out[s.bi].shops.push([s.ri, s.i, r2(s.s), e.tags.shop ? 0 : 1]); ns++ } }
}
log('doors', nd, 'shops', ns)

// ---------------------------------------------------------------- lamps: mapped ones plus wall lanterns along dark lanes
const lamps = []
const addLamp = (p, forceWall) => {
  const s = snap(p, forceWall ? 6 : 2.6)
  if (s) {
    const nx = (s.c[1] - s.a[1]) / s.L, ny = -(s.c[0] - s.a[0]) / s.L, t = Math.max(0.6, Math.min(s.L - 0.6, s.s)), x = s.a[0] + (s.c[0] - s.a[0]) * t / s.L, y = s.a[1] + (s.c[1] - s.a[1]) * t / s.L
    if (out[s.bi].eave < 4.6) return false
    lamps.push([r2(x + nx * 0.62), r2(y + ny * 0.62), r2(ground(x + nx, y + ny) + 3.7), 1, r2(Math.atan2(ny, nx))]); return true
  }
  if (forceWall) return false
  lamps.push([r2(p[0]), r2(p[1]), r2(ground(...p) + 3.9), 0, 0]); return true
}
for (const e of core) if (e.tags?.highway === 'street_lamp') { const p = px(e), k = ci(...p); if (k >= 0 && land[k] && home(...p) && hid(...p) < 0) addLamp(p) }
const mapped = lamps.length
for (const e of core) {
  if (e.type !== 'way' || !e.tags?.highway || !/pedestrian|footway|residential|unclassified|steps/.test(e.tags.highway) || !e.tags.name || e.tags.tunnel) continue
  const g = e.geometry.map(px); let acc = 9
  for (let i = 0; i + 1 < g.length; i++) {
    const [a, b] = [g[i], g[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (let s = 0; s < L; s += 1) { acc += 1; if (acc < 19) continue; const p = [a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L]; if (!home(...p) || !reachAt(...p) || lamps.some(l => Math.hypot(l[0] - p[0], l[1] - p[1]) < 15)) continue; if (addLamp(p, true)) acc = 0 }
  }
}
log('lamps', mapped, 'mapped +', lamps.length - mapped, 'wall lanterns')

// ---------------------------------------------------------------- 1 m rasters: roofs, sky view, lamp light, paving
const roofH = new Float32Array(N * N)
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let m = 0; for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) m = Math.max(m, roofRaster[(j * 2 + b) * 2 * N + i * 2 + a]); roofH[j * N + i] = m }
// a lane narrower than a cell still has to be open
for (const [a, b] of [[LANE.top, LANE.foot], [LANE.foot, LANE.end]]) for (let i = 0; i <= 200; i++) for (const o of [-0.3, 0, 0.3]) { const k = ci(a[0] + (b[0] - a[0]) * i / 200 + o, a[1] + (b[1] - a[1]) * i / 200 - o * 0.33); if (k >= 0) roofH[k] = 0 }
const solid = k => roofH[k] > terrain[k] + 1
const TOWERS = [[-43, 79.5, 5, 13.6 + 44], [44.5, -102.5, 5, 12 + 55], [-367, -42, 5, 8.6 + 50]]
for (const [x, y, r, h] of TOWERS) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= r * r) { const k = ci(x + a, y + b); roofH[k] = Math.max(roofH[k], h) }
const svf = new Float32Array(N * N).fill(1)
{
  const D = 24, R = [1, 2, 3, 4.5, 6.5, 9, 13, 18, 26, 38, 55]
  const off = Array.from({ length: D }, (_, d) => R.map(r => [Math.round(Math.cos(d / D * 2 * Math.PI) * r), Math.round(Math.sin(d / D * 2 * Math.PI) * r), r]))
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i; if (!land[k] || solid(k)) continue
    const g = terrain[k] + 0.2; let s = 0
    for (const o of off) { let t = 0; for (const [a, b, r] of o) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= N || y >= N) break; const h = roofH[y * N + x] - g; if (h > t * r) t = h / r } s += 1 / (1 + t * t) }
    svf[k] = s / D
  }
}
const lampE = new Float32Array(N * N)
for (const [x, y, z] of lamps) {
  const R = 24
  for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
    const d = Math.hypot(a, b); if (d > R) continue
    const tx = x + a, ty = y + b, k = ci(tx, ty); if (k < 0 || solid(k)) continue
    let vis = true; const st = Math.ceil(d * 1.5)
    for (let s = 1; s < st && vis; s++) { const q = ci(x + a * s / st, y + b * s / st); if (q >= 0 && roofH[q] > z) vis = false }
    if (vis) lampE[k] += (1 - (d / R) ** 2) ** 2 * 14 / (14 + d * d * 1.0)
  }
}
const spread = (f, passes) => { for (let p = 0; p < passes; p++) { const src = f.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (!solid(k)) continue; let s = 0, w = 0; for (const o of [-1, 1, -N, N, -N - 1, -N + 1, N - 1, N + 1]) if (!solid(k + o) || (p && spread.m[k + o])) { s += src[k + o]; w++ } if (w) { f[k] = s / w; spread.m2[k] = 1 } } spread.m.set(spread.m2) } }
for (const f of [svf, lampE]) { spread.m = new Uint8Array(N * N); spread.m2 = new Uint8Array(N * N); spread(f, 3) }
const blur = f => { const s = f.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; f[k] = s[k] * .36 + (s[k - 1] + s[k + 1] + s[k - N] + s[k + N]) * .11 + (s[k - N - 1] + s[k - N + 1] + s[k + N - 1] + s[k + N + 1]) * .05 } }
blur(svf); blur(lampE); blur(lampE)
log('sky view and lamp light')

const asph = new Float32Array(N * N), slab = new Float32Array(N * N), grass = new Float32Array(N * N)
const ribbon = (f, g, w, v = 1) => { for (let i = 0; i + 1 < g.length; i++) { const [a, b] = [g[i], g[i + 1]]; for (let y = Math.min(a[1], b[1]) - w; y <= Math.max(a[1], b[1]) + w + 1; y++) for (let x = Math.min(a[0], b[0]) - w; x <= Math.max(a[0], b[0]) + w + 1; x++) { const k = ci(x, y); if (k < 0) continue; const cx = X0 + k % N + .5, cy = Y0 + (k / N | 0) + .5, d = w / 2 - segDist(a, b, cx, cy) + 0.5; if (d > 0) f[k] = Math.max(f[k], Math.min(1, d) * v) } } }
const RW = { trunk: 12, secondary: 9, tertiary: 8, residential: 6, unclassified: 6, service: 4, trunk_link: 6, secondary_link: 5, tertiary_link: 5, cycleway: 2.5 }
for (const e of core) {
  const t = e.tags ?? {}
  if (e.type !== 'way' || !e.geometry) continue
  if (t.highway && !t.tunnel && t.area !== 'yes' && !(num(t.layer) > 0)) {
    const g = e.geometry.map(px)
    if (t.surface === 'asphalt' && (RW[t.highway] || t.highway === 'footway')) ribbon(asph, g, RW[t.highway] ?? 2.5)
    else if (/paving_stones|concrete/.test(t.surface ?? '')) ribbon(slab, g, t.highway === 'pedestrian' ? 5 : 2.6)
  }
  if (/^(park|garden)$/.test(t.leisure ?? '') || /^(grass|flowerbed)$/.test(t.landuse ?? '')) fillPoly([e.geometry.map(px)], CORE, k => { grass[k] = 1 })
}
blur(asph); blur(slab); blur(grass)

// ---------------------------------------------------------------- trees, street names, statues
const trees = core.filter(e => e.tags?.natural === 'tree').map(px).filter(p => { const k = ci(...p); return k >= 0 && land[k] && !solid(k) && home(...p) }).map(p => [r2(p[0]), r2(p[1]), r2(ground(...p))])
const names = Object.entries(streets).map(([name, ls]) => ({ name, l: ls.map(l => l.map(p => p.map(v => Math.round(v * 10) / 10))) })).filter(s => s.l.some(l => l.some(p => reachAt(...p))))

// ---------------------------------------------------------------- the city around: simpler buildings and bridges
const wfield = new Float32Array(400 * 400)                   // 9 m cells, ground level of the surroundings
const demAt = (x, y) => { const la = ORIGIN[0] + y / MY, lo = ORIGIN[1] + x / MX, u = Math.max(0, Math.min(dem.NX - 1.001, (lo - dem.W) / (dem.E - dem.W) * (dem.NX - 1))), v = Math.max(0, Math.min(dem.NY - 1.001, (la - dem.S) / (dem.N - dem.S) * (dem.NY - 1))), i = u | 0, j = v | 0, a = u - i, b = v - j, g = (p, q) => dem.ele[q * dem.NX + p]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b }
const wland = (x, y) => { const i = Math.floor((x - WX0) / WC), j = Math.floor((y - WY0) / WC); return i >= 0 && j >= 0 && i < WN && j < WN ? landW[j * WN + i] : 0 }
const wsdf = new Float32Array(WN * WN)
{ // two-pass chamfer distance
  const inf = 1e4, d1 = new Float32Array(WN * WN), d2 = new Float32Array(WN * WN)
  for (let k = 0; k < WN * WN; k++) { d1[k] = landW[k] ? inf : 0; d2[k] = landW[k] ? 0 : inf }
  for (const d of [d1, d2]) {
    for (let j = 1; j < WN; j++) for (let i = 1; i < WN - 1; i++) { const k = j * WN + i; d[k] = Math.min(d[k], d[k - 1] + 1, d[k - WN] + 1, d[k - WN - 1] + 1.414, d[k - WN + 1] + 1.414) }
    for (let j = WN - 2; j >= 0; j--) for (let i = WN - 2; i > 0; i--) { const k = j * WN + i; d[k] = Math.min(d[k], d[k + 1] + 1, d[k + WN] + 1, d[k + WN + 1] + 1.414, d[k + WN - 1] + 1.414) }
  }
  for (let k = 0; k < WN * WN; k++) wsdf[k] = (landW[k] ? d1[k] - .5 : .5 - d2[k]) * WC
}
const wsdfAt = (x, y) => { const i = Math.max(0, Math.min(WN - 1, Math.floor((x - WX0) / WC))), j = Math.max(0, Math.min(WN - 1, Math.floor((y - WY0) / WC))); return wsdf[j * WN + i] }
for (let j = 0; j < 400; j++) for (let i = 0; i < 400; i++) { const x = WX0 + (i + .5) * 9, y = WY0 + (j + .5) * 9; const s = wsdfAt(x, y), hi = Math.max(2.2, demAt(x, y) - 13); wfield[j * 400 + i] = 2.2 + (hi - 2.2) * Math.max(0, Math.min(1, (s - 25) / 90)) }
const wg = (x, y) => wfield[Math.max(0, Math.min(399, Math.floor((y - WY0) / 9))) * 400 + Math.max(0, Math.min(399, Math.floor((x - WX0) / 9)))]
const backdrop = [], tall = []
for (const e of wide) {
  const t = e.tags; if (!t?.building || skip(t) || seen.has(e.type + e.id) && B.some(b => b.id === e.type[0] + e.id)) continue
  for (const rings of polysOf(e)) {
    const c = rings[0].reduce((s, p) => [s[0] + p[0] / rings[0].length, s[1] + p[1] / rings[0].length], [0, 0]), ar = Math.abs(area(rings[0]))
    if (Math.abs(c[0]) > 1780 || Math.abs(c[1]) > 1780 || ar < 60 || !wland(...c)) continue
    if (inCore(c) && home(...c) && B.some(b => b.id === e.type[0] + e.id)) continue
    const lv = num(t['building:levels']); let H = num(t.height) ?? (lv ? lv * 3.3 + 3 : 9 + hash(e.id) * 12)
    if (H > 42) { tall.push([t.name, H, c.map(Math.round), Math.round(ar), t.building]); H = /church|cathedral/.test(t.building) || /kyrka/i.test(t.name ?? '') ? 20 : /Stadshus/.test(t.name ?? '') ? 24 : Math.min(H, 60) }
    const o = clean(rings[0], 0.5); if (o.length < 3) continue
    const T = ar < 2500 ? roofMesh([o], null, [[0, 1]]) : null, near = Math.hypot(...c) < 1300
    const rh = T && near ? Math.min(5.5, T.maxT * 0.7, H * 0.4) : 0
    const mesh = rh > 0.8 ? roofMesh([o], null, [[0, rh / T.maxT]]) : null
    const g = Math.min(...o.map(p => wg(...p)))
    backdrop.push([r2(g), r2(H - rh), hash(e.id) * 1000 | 0, o.flatMap(p => p.map(v => Math.round(v * 10) / 10)), mesh ? mesh.f.map(f => [f.v.map(v => Math.round(v * 10) / 10), f.t]) : 0])
  }
}
log('backdrop', backdrop.length); console.log(tall.map(t => t.join(' ')).join('\n'))
const bridges = []
for (const e of wide) if (e.type === 'way' && e.tags?.bridge && e.tags.highway && !/steps|cycleway|footway|path|service/.test(e.tags.highway)) { const g = e.geometry.map(px); if (g.every(p => Math.abs(p[0]) < 1500 && Math.abs(p[1]) < 1500)) bridges.push({ p: g.map(q => q.map(r2)), w: { trunk: 12, trunk_link: 7, secondary: 14, tertiary: 12, unclassified: 8, pedestrian: 14, residential: 9 }[e.tags.highway] ?? 8, l: num(e.tags.layer) ?? 1, name: e.tags.name }) }

// ---------------------------------------------------------------- write
mkdirSync(new URL('public/data/', root), { recursive: true })
const city = { origin: ORIGIN, raster: { n: N, x0: X0, y0: Y0 }, wide: { n: WN, c: WC, x0: WX0, y0: WY0, gn: 400, gc: 9 }, buildings: out, parts, lamps, trees, stairs, streets: names, shore: shore.map(s => s.flat().map(r2)), backdrop, bridges }
writeFileSync(new URL('public/data/city.json', root), JSON.stringify(city))
const i16 = (f, s) => Int16Array.from(f, v => Math.max(-32768, Math.min(32767, Math.round(v * s)))), u8 = (f, s = 255) => Uint8Array.from(f, v => Math.max(0, Math.min(255, Math.round(v * s))))
const chunks = [i16(terrain, 100), i16(roofH, 100), u8(svf), u8(lampE.map(v => Math.sqrt(v / 3))), u8(shoreSdf.map(v => (v + 12) / 24)), u8(asph), u8(slab), u8(grass), i16(wfield, 100), u8(wsdf.map(v => Math.max(0, Math.min(1, (v + 30) / 60))))]
writeFileSync(new URL('public/data/fields.bin', root), Buffer.concat(chunks.map(c => Buffer.from(c.buffer, c.byteOffset, c.byteLength))))
// overview image for checking (binary PPM)
if (process.argv.includes('--preview')) {
  { const m = Buffer.alloc(WN * WN); for (let j = 0; j < WN; j++) for (let i = 0; i < WN; i++) m[j * WN + i] = landW[(WN - 1 - j) * WN + i] * 200; writeFileSync(process.argv.at(-1) + '.wide.pgm', Buffer.concat([Buffer.from(`P5 ${WN} ${WN} 255\n`), m])) }
  const img = Buffer.alloc(N * N * 3)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (N - 1 - j) * N + i, o = (j * N + i) * 3
    let c = land[k] ? [90 + terrain[k] * 9, 90 + terrain[k] * 8, 80 + terrain[k] * 5] : [40, 70, 110]
    if (land[k] && !solid(k)) { const s = svf[k]; c = c.map(v => v * (.35 + .65 * s)); c = [c[0] + lampE[k] * 60, c[1] + lampE[k] * 40, c[2]]; if (asph[k] > .5) c = c.map(v => v * .6); if (grass[k] > .5) c = [60, 110, 50] }
    if (solid(k)) { const h = roofH[k]; const s = Math.max(-1, Math.min(1, (roofH[k] - (roofH[k - 1] || h)) * .5 + (roofH[k] - (roofH[k + N] || h)) * .5)); c = [150 + h + s * 60, 90 + h + s * 60, 70 + h + s * 50] }
    img[o] = Math.min(255, c[0]); img[o + 1] = Math.min(255, c[1]); img[o + 2] = Math.min(255, c[2])
  }
  writeFileSync(process.argv.at(-1), Buffer.concat([Buffer.from(`P6 ${N} ${N} 255\n`), img]))
}
log('done; Mårten Trotzig stairs', JSON.stringify(stairs.find(s => /Trotzig/.test(s.name ?? ''))))
