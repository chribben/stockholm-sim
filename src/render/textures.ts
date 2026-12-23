// All surface textures are generated here at start-up: no downloads, no licences, no visible seams.
import * as THREE from 'three'

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

/** Tiling value noise with `f` cells across. */
function noiseGrid(f: number, seed: number) {
  const r = rng(seed), g = Float32Array.from({ length: f * f }, r)
  return (u: number, v: number) => {
    const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b)
    const at = (p: number, q: number) => g[(((q % f) + f) % f) * f + (((p % f) + f) % f)]
    return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t
  }
}
function fbm(f: number, oct: number, seed: number, gain = 0.5) {
  const n = Array.from({ length: oct }, (_, i) => noiseGrid(f << i, seed + i * 17))
  return (u: number, v: number) => { let s = 0, a = 1, w = 0; for (const k of n) { s += k(u, v) * a; w += a; a *= gain } return s / w }
}
function finish(data: Uint8Array, n: number, aniso: number) {
  const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, n, n, THREE.RGBAFormat, THREE.UnsignedByteType)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true
  return t
}
/** height (0..1) → RG normal, B height, A id */
function pack(h: Float32Array, id: Float32Array, n: number, strength: number, aniso: number) {
  const d = new Uint8Array(n * n * 4)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, l = h[j * n + ((i + n - 1) % n)], r = h[j * n + ((i + 1) % n)], b = h[((j + n - 1) % n) * n + i], t = h[((j + 1) % n) * n + i]
    const nx = (l - r) * strength, ny = (b - t) * strength, q = 1 / Math.sqrt(nx * nx + ny * ny + 1)
    d[k * 4] = (nx * q * 0.5 + 0.5) * 255; d[k * 4 + 1] = (ny * q * 0.5 + 0.5) * 255; d[k * 4 + 2] = Math.max(0, Math.min(1, h[k])) * 255; d[k * 4 + 3] = id[k] * 255
  }
  return finish(d, n, aniso)
}

/** Rows of hand-cut stones. rows/cols are counts per tile; round = how domed each stone is. */
function stones(n: number, rows: number, cols: number, gap: number, jitter: number, round: number, rough: number, seed: number, strength: number, aniso: number) {
  const r = rng(seed), H = new Float32Array(n * n), I = new Float32Array(n * n), detail = fbm(32, 4, seed + 5), wav = fbm(4, 2, seed + 9)
  const row = Array.from({ length: rows }, () => {
    let w = Array.from({ length: cols }, () => 1 + (r() - 0.5) * jitter * 1.5); const s = w.reduce((a, b) => a + b, 0); w = w.map(v => v / s)
    const off = r(), st: { a: number; b: number; id: number; h: number; tx: number; ty: number; c: number }[] = []; let a = 0
    for (const x of w) { st.push({ a, b: a + x, id: r(), h: 0.82 + r() * 0.18, tx: (r() - 0.5) * 0.22, ty: (r() - 0.5) * 0.22, c: 0.5 + r() * 0.5 }); a += x }
    return { off, st, dy: (r() - 0.5) * jitter * 0.12 }
  })
  const asp = rows / cols
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / n, v = j / n, k = j * n + i
    const vv = (v * rows + (wav(u, v) - 0.5) * jitter * 0.9 + rows) % rows, ri = Math.floor(vv), R = row[ri], y = vv - ri - 0.5
    const uu = (u + R.off + (wav(v, u) - 0.5) * jitter * 0.02 + 1) % 1
    let s = R.st[0]; for (const q of R.st) if (uu >= q.a && uu < q.b) { s = q; break }
    const w = (s.b - s.a) * cols * asp / 1, x = ((uu - s.a) / (s.b - s.a) - 0.5) * w            // in row-height units
    const hx = w / 2 - gap, hy = 0.5 - gap, rad = Math.min(hx, hy) * (0.28 + s.c * 0.35)
    const qx = Math.abs(x) - hx + rad, qy = Math.abs(y - R.dy) - hy + rad
    const sd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad + (detail(u, v) - 0.5) * rough * 0.22
    const e = Math.max(0, Math.min(1, -sd / (round * 0.5))), dome = Math.sqrt(1 - (1 - e) * (1 - e))
    const g = detail(u * 1, v * 1)
    H[k] = sd < 0 ? 0.18 + dome * 0.72 * s.h + x * s.tx * 0.3 + y * s.ty * 0.3 + (g - 0.5) * rough * 0.32 : 0.05 + g * 0.12
    I[k] = sd < 0.01 ? s.id : 0.5
  }
  return pack(H, I, n, strength, aniso)
}

export interface Textures { sett: THREE.Texture; slab: THREE.Texture; noise: THREE.Texture; plaster: THREE.Texture; leaf: THREE.Texture; water: THREE.Texture }
export function makeTextures(aniso: number): Textures {
  const sett = stones(1024, 26, 20, 0.055, 0.55, 0.62, 0.6, 11, 7.5, aniso)          // 3.4 m tile
  const slab = stones(512, 6, 5, 0.018, 0.7, 0.10, 0.35, 23, 3.0, aniso)             // 3.6 m tile
  const n = 256, d = new Uint8Array(n * n * 4), a = fbm(4, 6, 3), b = fbm(5, 6, 71, 0.6), c = fbm(16, 4, 131), r = rng(9)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4, u = i / n, v = j / n; d[k] = a(u, v) * 255; d[k + 1] = b(u, v) * 255; d[k + 2] = c(u, v) * 255; d[k + 3] = r() * 255 }
  const noise = finish(d, n, 4)
  const pn = 512, ph = new Float32Array(pn * pn), pi = new Float32Array(pn * pn), p1 = fbm(12, 5, 201, 0.62), p2 = fbm(5, 3, 301)
  for (let j = 0; j < pn; j++) for (let i = 0; i < pn; i++) { const u = i / pn, v = j / pn, k = j * pn + i; ph[k] = p1(u, v) * 0.6 + p2(u, v) * 0.4; pi[k] = p2(v, u) }
  const plaster = pack(ph, pi, pn, 5, aniso)
  const wh = new Float32Array(pn * pn), wv = Array.from({ length: 26 }, (_, i) => { const q = rng(500 + i), f = 2 + Math.floor(q() * 15), g = Math.floor((q() - 0.5) * 22); return { f, g, p: q() * 6.28, a: 1 / (1 + Math.hypot(f, g) * 0.35) } })
  let mn = 1e9, mx = -1e9
  for (let j = 0; j < pn; j++) for (let i = 0; i < pn; i++) { let s = 0; for (const w of wv) s += Math.sin((i * w.f + j * w.g) / pn * 6.28318 + w.p) * w.a; wh[j * pn + i] = s; mn = Math.min(mn, s); mx = Math.max(mx, s) }
  for (let k = 0; k < pn * pn; k++) wh[k] = Math.pow((wh[k] - mn) / (mx - mn), 1.25)
  const water = pack(wh, pi, pn, 22, aniso)
  return { sett, slab, noise, plaster, water, leaf: leafTexture() }
}

function leafTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const x = c.getContext('2d')!, r = rng(77)
  for (let i = 0; i < 95; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 98, px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d, s = 9 + r() * 10, l = 120 + r() * 110
    x.save(); x.translate(px, py); x.rotate(r() * 6.28); x.fillStyle = `rgb(${l * 0.86 | 0},${l | 0},${l * 0.55 | 0})`
    x.beginPath(); x.moveTo(0, -s); x.quadraticCurveTo(s * 0.72, -s * 0.2, 0, s); x.quadraticCurveTo(-s * 0.72, -s * 0.2, 0, -s); x.fill(); x.restore()
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
