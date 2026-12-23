// The human head, sculpted in millimetres: skull, jaw, eyelids, nose, lips and ears, as a man's or a woman's.
// The mesh is coarse; its fine relief is kept in a picture of normals and shadowed hollows that every head shares.
import { clamp, lerp, smooth } from '../core/data'

type F = (x: number, y: number, z: number) => number
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const E = (x: number, y: number, z: number, cx: number, cy: number, cz: number, a: number, b: number, c: number) => { const X = (x - cx) / a, Y = (y - cy) / b, Z = (z - cz) / c, l = Math.sqrt(X * X + Y * Y + Z * Z), g = Math.sqrt(X * X / (a * a) + Y * Y / (b * b) + Z * Z / (c * c)); return g > 1e-6 ? l * (l - 1) / g : -Math.min(a, b, c) }
const L = (x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r0: number, r1: number) => { const vx = bx - ax, vy = by - ay, vz = bz - az, wx = x - ax, wy = y - ay, wz = z - az, t = clamp((wx * vx + wy * vy + wz * vz) / (vx * vx + vy * vy + vz * vz)); const X = wx - vx * t, Y = wy - vy * t, Z = wz - vz * t; return Math.sqrt(X * X + Y * Y + Z * Z) - (r0 + (r1 - r0) * t) }

/** Middle of the eye, and the edges of the lids at a distance u from it (-1 at the nose, 1 at the temple). */
export const EYE = { x: 0.0318, y: 1.6500, z: 0.0655, r: 0.0122, w: 0.0158, up: 0.0055, low: 0.0043, tilt: 0.0012 }
const bell = (v: number, w: number) => Math.exp(-(v * v) / (w * w))
/** m is 1 for a man and 0 for a woman; old runs from 0 to 1. */
export function headForm(m: number, old = 0): F {
  const q = (w: number, v: number) => lerp(w, v, m), jaw = q(0.0345, 0.0405), chin = q(0.0115, 0.0165), brow = q(0.0045, 0.0075), nose = q(0.88, 1.0), lips = q(1.18, 0.98) * lerp(1, 0.78, old), neck = q(0.0440, 0.0520), eye = q(1.08, 1.0) * lerp(1, 0.90, old), fat = q(1.06, 0.98) * lerp(1, 0.94, old)
  return (x, y, z) => {
    const a = Math.sqrt(x * x + 2.2e-6)
    // ---- skull and neck
    let d = E(a, y, z, 0, 1.675, -0.014, 0.0750, 0.0870, 0.0915); d = smin(d, E(a, y, z, 0, 1.660, -0.040, 0.0660, 0.0640, 0.0620), 0.03); d = smin(d, E(a, y, z, 0, 1.695, 0.014, 0.0610, 0.0560, q(0.0730, 0.0710)), 0.03)
    if (y < 1.65) {
      d = smin(d, L(a, y, z, 0, 1.40, -0.034, 0, 1.590, -0.022, neck + 0.004, neck - 0.003), 0.030); d = smin(d, L(a, y, z, 0.050, 1.605, -0.030, 0.012, 1.425, 0.010, 0.0090, 0.0085), 0.024)
    }
    if (z < -0.06) return d
    // ---- face
    if (y > 1.48 && y < 1.77) {
      d = smin(d, E(a, y, z, 0, 1.612, 0.022, 0.0520, 0.0700, 0.0570), 0.030)
      d = smin(d, E(a, y, z, 0.0400, 1.6290, 0.0400, 0.0240, 0.0170, 0.0280), 0.030)
      d = smin(d, E(a, y, z, 0.0280, 1.6060, 0.0440, 0.0240 * fat, 0.0280, 0.0255 * fat), 0.026)
      d = smin(d, E(a, y, z, 0, 1.5860, 0.0490, 0.0330, 0.0330, 0.0350), 0.022)
      d = smin(d, L(a, y, z, jaw + 0.007, 1.612, -0.010, jaw, 1.5740, 0.002, 0.0120, 0.0125), 0.030); d = smin(d, L(a, y, z, jaw, 1.5740, 0.002, chin * 0.8, 1.5490, 0.0600, 0.0125, 0.0120), 0.026)
      d = smin(d, E(a, y, z, 0, 1.576, 0.028, 0.0360, 0.0250, 0.0440), 0.030); d = smin(d, E(a, y, z, 0, 1.5500, 0.0675, chin, 0.0145, 0.0170), 0.022)
      d = smax(d, -E(a, y, z, 0.0870, 1.6790, 0.0480, 0.0130, 0.0270, 0.0300), 0.030)
      if (z > 0.015) {
        // brow and eyes
        d = smin(d, L(a, y, z, 0.0080, 1.6690, 0.0800, 0.0420, 1.6735, 0.0635, brow, brow * 0.8), 0.022)
        d = smax(d, -E(a, y, z, 0.0300, 1.6520, 0.0985, 0.0205, 0.0140, 0.0185), 0.016)
        const ex = a - EYE.x, ey = y - EYE.y, ez = z - EYE.z, er = Math.sqrt(ex * ex + ey * ey + ez * ez)
        if (er < 0.05) {
          const u = ex / EYE.w, v = clamp(1 - u * u, -0.5, 1), up = v * (1 - 0.22 * u), t = EYE.tilt * u, open = Math.max(ey - t - EYE.up * eye * up, t - EYE.low * eye * v - ey)
          d = smin(d, er - 0.0142, 0.0060)
          // the fold above the upper lid, and the soft pouch under the lower one
          const near = smooth(0.030, 0.020, er) * smooth(1.10, 0.78, Math.abs(u)), over = ey - t - (EYE.up * eye + 0.0034) * Math.max(0.12, up)
          d += near * (0.0016 * bell(over, 0.0011) - 0.0011 * bell(over - 0.0040, 0.0036) * (1 + old) + (0.0004 + 0.0011 * old) * bell(ey + 0.0125 + 0.003 * (u + 0.4) * (u + 0.4), 0.0022) - 0.0012 * old * bell(ey + 0.0085, 0.0035))
          d = smax(d, -Math.max(open, 0.0085 - er), 0.0014); d = Math.min(d, er - EYE.r)
        }
        // nose
        if (y > 1.575 && y < 1.70 && a < 0.055) {
          const Z = 0.072 + (z - 0.072) / nose, X = a / lerp(1, nose, 0.7)
          let n = L(X, y, Z, 0, 1.6620, 0.0730, 0, 1.6200, 0.0980, 0.0066, 0.0080); n = smin(n, E(X, y, Z, 0.0028, 1.6158, 0.0968, 0.0092, 0.0090, 0.0096), 0.010); n = smin(n, E(X, y, Z, 0.0122, 1.6120, 0.0862, 0.0068, 0.0074, 0.0104), 0.0075); n = smin(n, L(X, y, Z, 0, 1.6080, 0.0965, 0, 1.6030, 0.0860, 0.0044, 0.0052), 0.007)
          n = smin(n, E(X, y, Z, 0.0105, 1.6330, 0.0720, 0.0105, 0.0220, 0.0125), 0.014); d = smin(d, n, 0.0100); d = smax(d, -E(X, y, Z, 0.0070, 1.6028, 0.0895, 0.0036, 0.0040, 0.0060), 0.0034)
        }
        // mouth
        if (y > 1.53 && y < 1.65 && a < 0.06) {
          const line = 1.5842 + 0.0011 * Math.cos(Math.min(a / 0.0125, 1.4) * 2.2) + 0.012 * Math.max(0, a - 0.018), mid = smooth(0.0275, 0.0215, a), front = smooth(0.045, 0.062, z)
          d = smin(d, L(a, y, z, 0.0035, 1.5888, 0.0846, 0.0240, 1.5852, 0.0715, 0.0050 * lips, 0.0018), 0.0032); d = smin(d, L(a, y, z, 0.0020, 1.5783, 0.0834, 0.0215, 1.5822, 0.0722, 0.0058 * lips, 0.0018), 0.0036)
          d += front * (0.0024 * mid * bell(y - line, 0.0011) - 0.0016 * lips * bell(y - line - 0.0036, 0.0026) * smooth(0.024, 0.008, a) - 0.0024 * lips * bell(y - line + 0.0050, 0.0036) * smooth(0.022, 0.006, a) + 0.0007 * bell(y - line - 0.0082 + a * 0.18, 0.0012) * smooth(0.020, 0.012, a) + 0.0008 * bell(y - line + 0.0108 - a * 0.16, 0.0020) * smooth(0.018, 0.010, a) + 0.0012 * bell(a, 0.0032) * smooth(1.5905, 1.5945, y) * smooth(1.606, 1.602, y) - 0.0007 * bell(a - 0.0058, 0.0024) * smooth(1.589, 1.594, y) * smooth(1.606, 1.600, y) + 0.0020 * bell(y - 1.5668 + a * a * 6, 0.0048) * smooth(0.026, 0.008, a) + 0.0009 * bell(Math.hypot(a - 0.0268, y - 1.5842), 0.0034))
          // from the wing of the nose down past the corner of the mouth
          const t = clamp((1.6120 - y) / 0.036), nl = a - lerp(0.0195, 0.0345, t ** 0.8); d += front * (0.0003 + 0.0018 * old) * bell(nl, 0.0034) * smooth(0, 0.18, t) * smooth(1, 0.55, t) - front * (0.0004 + 0.0014 * old) * bell(nl - 0.008, 0.0070) * smooth(0, 0.3, t) * smooth(1, 0.6, t)
          if (old > 0) d += front * 0.0012 * old * bell(a - 0.0290 - (1.580 - y) * 0.15, 0.0024) * smooth(1.584, 1.576, y) * smooth(1.553, 1.562, y)
        }
        if (old > 0 && y > 1.66) { const v = y + a * a * 2.4 + 0.0010 * Math.sin(x * 130 + 1) + 0.0006 * Math.sin(x * 310), k = (v - 1.6895) / 0.0098; if (k > -0.5 && k < 3.5) { const i = Math.round(k); d += old * [0.0006, 0.0008, 0.0005, 0.0003][i] * bell((k - i) * 0.0098, 0.0016) * smooth(0.046 - i * 0.004, 0.022, Math.abs(x - 0.004 * Math.sin(i * 2.3))) } d += old * 0.0009 * bell(a - 0.0065 - (y - 1.672) * 0.12, 0.0018) * smooth(1.664, 1.670, y) * smooth(1.688, 1.680, y) }
      }
    }
    // ---- ears: a tilted shell with a rim, a bowl and a lobe
    if (a > 0.05 && y > 1.58 && y < 1.70 && z < 0.04) {
      const X = a - 0.0775, Y0 = y - 1.6400, Zq = z + 0.0120, U0 = X * 0.42 - Zq * 0.9075, w = X * 0.9075 + Zq * 0.42, U = U0 * 0.98 - Y0 * 0.19, V = Y0 * 0.98 + U0 * 0.19
      let e = E(U, V, w, 0.0005, 0.0030, -0.0010, 0.0155, 0.0270, 0.0042); const r = Math.hypot(U / 0.0148, (V - 0.003) / 0.0262); e = smin(e, Math.hypot((r - 1) * 0.0185, w - 0.0022) - 0.0024, 0.0025); e = smin(e, E(U, V, w, -0.0040, -0.0230, 0.0004, 0.0076, 0.0085, 0.0034), 0.006); e = smax(e, -E(U, V, w, -0.0025, -0.0020, 0.0062, 0.0080, 0.0130, 0.0066), 0.003); e = smin(e, E(U, V, w, -0.0130, -0.0030, 0.0020, 0.0032, 0.0055, 0.0034), 0.004)
      const c = Math.hypot((U - 0.002) / 0.0085, (V - 0.007) / 0.0165); e = smin(e, Math.max(Math.hypot((c - 1) * 0.0115, w - 0.0012) - 0.0016, -V - 0.010), 0.0025)
      d = smin(d, e, 0.007)
    }
    return d
  }
}

/** Height of the hairline, going round the head from the forehead (0) past the ear to the nape. */
export const LINE = [[0, 1.7270], [0.50, 1.7280], [0.82, 1.7230], [1.04, 1.6960], [1.20, 1.6420], [1.35, 1.6420], [1.47, 1.6800], [1.88, 1.6760], [2.12, 1.6220], [2.45, 1.5860], [3.15, 1.5760]]
export const hairline = (a: number) => { let y = LINE[0][1]; for (let i = 1; i < LINE.length; i++) { if (a <= LINE[i - 1][0]) break; y = lerp(y, LINE[i][1], smooth(LINE[i - 1][0], LINE[i][0], a)) } return y }

/** The picture covers this much: angle from straight ahead to behind the ear, and height. */
export const SPAN = { a: 1.95, y0: 1.515, y1: 1.765, z: -0.005 }, FACE = { w: 224, h: 320 }
/** Looks at one half of the head from all sides and notes, for every point, which way the skin faces and how deep it lies. */
export function bakeFace(m: number, old: number): Uint8Array {
  const f = headForm(m, old), { w, h } = FACE, out = new Uint8Array(w * h * 4), e = 0.00035
  for (let j = 0; j < h; j++) { const y = SPAN.y0 + (j + 0.5) / h * (SPAN.y1 - SPAN.y0); let guess = 0.13; for (let i = 0; i < w; i++) {
    const a = (i + 0.5) / w * SPAN.a, s = Math.sin(a), c = Math.cos(a); let r = Math.min(0.14, guess + 0.018), x = 0, z = 0
    for (let k = 0; k < 24; k++) { x = s * r; z = SPAN.z + c * r; const d = f(x, y, z); if (d < 0.00012) break; r -= d * 0.82; if (r < 0.01) break } guess = r
    const g = (px: number, py: number, pz: number) => f(x + px * e, y + py * e, z + pz * e), p = g(1, -1, -1), q = g(-1, -1, 1), t = g(-1, 1, -1), v = g(1, 1, 1), nx = p - q - t + v, ny = -p - q + t + v, nz = -p + q - t + v, l = Math.hypot(nx, ny, nz) || 1, X = nx / l, Y = ny / l, Z = nz / l
    let ao = 0, k = 1; for (const o of [0.0016, 0.0045, 0.011, 0.024]) { ao += k * Math.max(0, o - f(x + X * o, y + Y * o, z + Z * o)) / o; k *= 0.72 }
    const o = (j * w + i) * 4; out[o] = (X * 0.5 + 0.5) * 255; out[o + 1] = (Y * 0.5 + 0.5) * 255; out[o + 2] = (Z * 0.5 + 0.5) * 255; out[o + 3] = 255 * clamp(1 - ao * 0.62) ** 0.9
  } }
  return out
}
