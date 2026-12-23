// The people of the town, sculpted in code: a body in a relaxed A-pose, and clothes, hair and bags that fit it.
// Facing +z, y up, left hand on +x, 1.76 m tall. Every vertex knows which bones carry it.
import { clamp, lerp, smooth } from '../core/data'
import { surface } from '../world/sculpt'
import { headForm, hairline } from './head'

type V3 = [number, number, number]
type F = (x: number, y: number, z: number) => number
/** Bones. Left is +x. */
export const B = { pelvis: 0, chest: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, thighL: 7, shinL: 8, footL: 9, thighR: 10, shinR: 11, footR: 12, count: 13 }
export const ARM = 0.70, UPPER = 0.285, FORE = 0.25, THIGH = 0.43, SHIN = 0.41
const sA = Math.sin(ARM), cA = Math.cos(ARM)
/** Resting joints of the left side; the right side mirrors x. */
export const REST = {
  pelvis: [0, 0.96, 0] as V3, chest: [0, 1.10, -0.005] as V3, head: [0, 1.505, -0.014] as V3,
  shoulder: [0.156, 1.392, -0.015] as V3, elbow: [0.156 + sA * UPPER, 1.392 - cA * UPPER, -0.015] as V3, wrist: [0.156 + sA * (UPPER + FORE), 1.392 - cA * (UPPER + FORE), -0.015] as V3,
  hip: [0.09, 0.92, 0] as V3, knee: [0.09, 0.49, 0] as V3, ankle: [0.09, 0.08, 0] as V3,
}
/** What a vertex belongs to: it picks the colour and the painted details. */
export const PART = { skin: 0, hair: 1, legs: 3, shoes: 4, accent: 5, thing: 6, red: 7, white: 8, flame: 9, jacket: 10, coat: 11, puffer: 12, sweater: 13, blouse: 14, skirt: 15, raincoat: 16, gown: 17, twigs: 18, paper: 19, parted: 20, bun: 21, curls: 22, beard: 23, loose: 24, tweed: 2, kirtle: 25, tunic: 26, robe: 27, linen: 28, felt: 29, steel: 30, goods: 31 }

const cap = (a: V3, b: V3, r0: number, r1 = r0): F => { const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2], L = vx * vx + vy * vy + vz * vz || 1; return (x, y, z) => { const wx = x - a[0], wy = y - a[1], wz = z - a[2], t = clamp((wx * vx + wy * vy + wz * vz) / L); return Math.hypot(wx - vx * t, wy - vy * t, wz - vz * t) - (r0 + (r1 - r0) * t) } }
const ell = (c: V3, s: V3): F => { const m = Math.min(...s); return (x, y, z) => (Math.hypot((x - c[0]) / s[0], (y - c[1]) / s[1], (z - c[2]) / s[2]) - 1) * m }
const box = (c: V3, h: V3, r: number): F => (x, y, z) => { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r }
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
/** An upright form with an oval section: rows of height, half width, half depth and centre depth, from top to bottom. */
const tube = (rows: number[][], r = 0.02): F => {
  const top = rows[0][0], low = rows[rows.length - 1][0]
  const at = (y: number, c: number) => { let i = 0; while (i < rows.length - 2 && y < rows[i + 1][0]) i++; const a = rows[i], b = rows[i + 1], t = clamp((a[0] - y) / (a[0] - b[0])), p = rows[Math.max(0, i - 1)][c], q = rows[Math.min(rows.length - 1, i + 2)][c]; return a[c] + 0.5 * t * (b[c] - p + t * (2 * p - 5 * a[c] + 4 * b[c] - q + t * (3 * (a[c] - b[c]) + q - p))) }
  return (x, y, z) => { const rx = at(y, 1), rz = at(y, 2), oz = at(y, 3), side = (Math.hypot(x / rx, (z - oz) / rz) - 1) * Math.min(rx, rz); return smax(side, Math.max(y - top, low - y), r) }
}
const mirror = (f: F): F => (x, y, z) => f(-x, y, z)

type Carry = number | ((x: number, y: number, z: number) => [number, number][])
interface Prim { f: F; b: Carry; k: number; cut?: boolean }
/** fur: how many loose layers lie over the form, and how far apart they are. */
interface Piece { part: number; prims: Prim[]; lo: V3; hi: V3; fine?: number; soft?: number; fur?: [number, number] }

const both = (f: F, l: number, r: number, k: number): Prim[] => [{ f, b: l, k }, { f: mirror(f), b: r, k }]
const torso: Carry = (_x, y) => { const c = smooth(0.98, 1.24, y); return [[B.chest, c], [B.pelvis, 1 - c]] }
/** Cloth below the hips swings with the legs. */
const skirt: Carry = (x, y) => { if (y > 0.93) return torso(x, y, 0) as [number, number][]; const t = smooth(0.96, 0.70, y) * 0.76, l = smooth(-0.075, 0.075, x); return [[B.pelvis, 1 - t], [B.thighL, t * l], [B.thighR, t * (1 - l)]] }

const bell = (v: number, w: number) => Math.exp(-(v * v) / (w * w))
/** Folds of a sleeve: pressed together in the crook of the elbow, stacked above the cuff, drawn towards the armpit. */
const creased = (f: F, a: number): F => (x, y, z) => { const d = f(x, y, z); if (!a || Math.abs(d) > 0.03) return d; const X = Math.abs(x) - 0.156, Y = 1.392 - y, s = X * sA + Y * cA, t = X * cA - Y * sA, w = Math.atan2(z + 0.015, t), i = 0.55 + 0.45 * Math.sin(w + 0.4); return d - a * (bell(s - UPPER, 0.062) * i * Math.sin(s * 175 + 1.5 * Math.sin(w + 0.5) + 0.8 * Math.sin(s * 47)) + 0.75 * bell(s - UPPER - FORE + 0.045, 0.048) * Math.sin(s * 215 + 1.3 * Math.sin(w * 2 + 1)) + 0.55 * bell(s - 0.10, 0.075) * Math.sin(s * 96 + 2.2 * Math.sin(w - 0.6))) }
/** Folds of the body of a garment: gathered at the waist, drawn from the armpits, falling in flutes towards the hem. */
const draped = (f: F, a: number, flutes: number): F => (x, y, z) => { const d = f(x, y, z); if (!a || Math.abs(d) > 0.04) return d; const X = Math.abs(x), w = Math.atan2(x, z), g = Math.sin(x * 31 + y * 9) * 1.4; return d - a * (0.60 * bell(y - 1.035, 0.075) * Math.sin(y * 118 + g + X * 14) + 0.75 * bell(Math.hypot(X - 0.150, y - 1.285), 0.075) * Math.sin((y * 0.9 - X * 1.15) * 105 + 1.2 * Math.sin(z * 30)) + 0.40 * bell(y - 1.20, 0.10) * Math.sin(y * 52 + g * 1.4 - X * 30)) - flutes * smooth(1.0, 0.62, y) * Math.sin(w * 5 + 1.5 * Math.sin(w * 2 + 0.7) + y * 2.6) }
interface Cut { part: number; hem: number; bulk: number; flare?: number; sleeve?: number; collar?: number; lay?: number; quilt?: boolean; hood?: boolean; waist?: number; fold?: number; flutes?: number }
function top(o: Cut): Piece {
  const b = o.bulk, fl = o.flare ?? 0, w = o.waist ?? 0, sl = o.sleeve ?? 0.05, a = o.fold ?? 0, rows = [[1.458, 0.092, 0.068, -0.022], [1.39, 0.140 + b, 0.093 + b, -0.017], [1.27, 0.151 + b, 0.116 + b, -0.005], [1.10, 0.136 + b - w, 0.101 + b - w * 0.7, -0.002], [0.95, 0.154 + b, 0.120 + b, -0.008]]
  if (o.hem < 0.9) { const n = o.hem < 0.7 ? 3 : 1; for (let i = 1; i <= n; i++) { const y = 0.95 + (o.hem - 0.95) * i / n, s = (0.95 - y) * fl; rows.push([y, 0.158 + b + s, 0.127 + b + s * 0.95, -0.008]) } } else rows[4][0] = o.hem
  const q = draped(tube(rows, 0.012), a, o.flutes ?? 0), S = REST.shoulder, E = REST.elbow, W = REST.wrist, end: V3 = [W[0] + sA * 0.012, W[1] - cA * 0.012, W[2]]
  // down fills out between the seams, and wrinkles towards them
  const puff = (f: F, arm = false): F => o.quilt ? (x, y, z) => { const d = f(x, y, z); if (Math.abs(d) > 0.03) return d; const v = arm ? (Math.abs(x) - 0.156) * sA + (1.392 - y) * cA : y, w = Math.atan2(x, z), k = Math.abs(Math.sin(v * 45)); return d - 0.013 * k ** 0.62 - 0.0022 * (1 - k) * Math.sin(w * 26 + 3 * Math.sin(v * 45)) - 0.0016 * Math.sin(w * 11 + v * 30) * Math.sin(v * 21 + w * 4) } : f
  const p: Prim[] = [{ f: puff(q), b: skirt, k: 0.05 }, { f: cap([-0.114, 1.396, -0.018], [0.114, 1.396, -0.018], 0.050 + b * 0.6), b: B.chest, k: 0.055 }, { f: cap([0, 1.462, -0.026], [0.108, 1.415, -0.020], 0.036), b: B.chest, k: 0.05 }, { f: cap([0, 1.462, -0.026], [-0.108, 1.415, -0.020], 0.036), b: B.chest, k: 0.05 }]
  p.push(...both(puff(creased(cap(S, E, sl + 0.013, sl), a), true), B.armL, B.armR, 0.045), ...both(puff(creased(cap(E, end, sl, sl * 0.86), a), true), B.foreL, B.foreR, 0.02))
  if (o.collar) p.push({ f: tube([[1.44 + o.collar, 0.070, 0.072, -0.012], [1.40, 0.084, 0.082, -0.018]], 0.012), b: B.chest, k: 0.018 })
  if (o.lay) { const L = o.lay, ring = tube([[1.492, 0.071, 0.072, -0.020], [1.462, 0.083, 0.083, -0.018], [1.432, 0.112, 0.098, -0.014], [1.408, 0.124, 0.104, -0.012]], 0.006); p.push({ f: (x, y, z) => smax(ring(x, y - L - z * -0.10, z), z * 0.75 + y - 1.512, 0.006), b: B.chest, k: 0.004 }) }
  if (o.hood) p.push({ f: ell([0, 1.432, -0.150], [0.116, 0.092, 0.062]), b: B.chest, k: 0.02 }, { f: cap([-0.058, 1.515, -0.098], [0.058, 1.515, -0.098], 0.036), b: B.chest, k: 0.035 }, { f: cap([0.066, 1.512, -0.088], [0.088, 1.492, -0.012], 0.034, 0.030), b: B.chest, k: 0.03 }, { f: cap([-0.066, 1.512, -0.088], [-0.088, 1.492, -0.012], 0.034, 0.030), b: B.chest, k: 0.03 }, { f: cap([0.088, 1.492, -0.012], [0.040, 1.445, 0.078], 0.030, 0.020), b: B.chest, k: 0.02 }, { f: cap([-0.088, 1.492, -0.012], [-0.040, 1.445, 0.078], 0.030, 0.020), b: B.chest, k: 0.02 })
  // open round the neck
  if (o.collar || o.lay) p.push({ f: cap([0, 1.462, -0.024], [0, 1.62, -0.010], 0.056, 0.075), b: B.chest, k: 0.006, cut: true })
  const X = W[0] + 0.09, Z = 0.23 + b + Math.max(0, 0.95 - o.hem) * fl
  return { part: o.part, prims: p, lo: [-X, o.hem - 0.02, -Z], hi: [X, 1.56, Z], fine: 0.92 }
}

const neck: Carry = (_x, y, z) => { const h = Math.max(smooth(1.45, 1.55, y), smooth(0.010, 0.035, z) * smooth(1.490, 1.525, y)); return [[B.head, h], [B.chest, 1 - h]] }
const head = (man: number): Piece => ({ part: PART.skin, prims: [{ f: headForm(man, 0.2), b: neck, k: 0.01 }], lo: [-0.1, 1.40, -0.125], hi: [0.1, 1.78, 0.125], fine: 0.50 })
/** Points along the resting arm: distance past the wrist, thickness (away from the body) and width. */
const inArm = (f: F): F => (x, y, z) => { const dx = x - REST.wrist[0], dy = y - REST.wrist[1]; return f(dx * sA - dy * cA, dx * cA + dy * sA, z - REST.wrist[2]) }
function hands(): Piece {
  const p: Prim[] = [], put = (f: F, k: number) => p.push(...both(inArm(f), B.foreL, B.foreR, k))
  put(cap([-0.05, 0, 0], [0.018, 0, 0], 0.026, 0.0245), 0.02); put(ell([0.050, 0.001, 0.001], [0.046, 0.0145, 0.0375]), 0.022); put(ell([0.040, -0.009, 0.024], [0.032, 0.0135, 0.016]), 0.014); put(ell([0.050, -0.007, -0.022], [0.034, 0.011, 0.014]), 0.012)
  // three joints to a finger, each bent a little more than the one before it
  const L = [[0.041, 0.025, 0.020], [0.046, 0.029, 0.021], [0.042, 0.026, 0.021], [0.033, 0.020, 0.018]], R = [0.0094, 0.0096, 0.0091, 0.0081]
  L.forEach((l, i) => { const z0 = [0.0275, 0.0095, -0.0085, -0.0255][i]; let d = [0.086, 0.090, 0.086, 0.078][i], t = 0.0015, z = z0, a = 0.20 + i * 0.07; put(ell([d, t + 0.002, z], [0.013, 0.0108, 0.0105]), 0.010); l.forEach((q, j) => { a += [0.08, 0.46 + i * 0.06, 0.34][j]; const e = d + Math.cos(a) * q, u = t - Math.sin(a) * q, y = z + z0 * 0.03, r0 = R[i] * (1 - j * 0.07), r1 = R[i] * (0.91 - j * 0.08); put(cap([d, t, z], [e, u, y], r0, r1), j ? 0.003 : 0.007); d = e; t = u; z = y }) })
  put(cap([0.018, -0.006, 0.026], [0.050, -0.017, 0.047], 0.0145, 0.0112), 0.016); put(cap([0.050, -0.017, 0.047], [0.082, -0.026, 0.056], 0.0108, 0.0086), 0.004)
  return { part: PART.skin, prims: p, lo: [-0.68, 0.76, -0.08], hi: [0.68, 1.06, 0.07], fine: 0.58, soft: 0.01 }
}
function legs(wide: number, end: number, seat: number, a: number, hem: number): Piece {
  const H = REST.hip, K = REST.knee, A = REST.ankle, f1 = cap([H[0], 0.90, -0.004], K, 0.064 + wide, 0.043 + wide), f2 = cap(K, [A[0], end, -0.008], 0.042 + wide, hem), calf = ell([A[0], 0.365, -0.022], [0.043 + wide * 0.8, 0.105, 0.036 + wide * 0.8]), cutLow: F = (_x, y) => y - end
  const crease = (f: F): F => (x, y, z) => { const d = f(x, y, z); if (Math.abs(d) > 0.03) return d; const w = Math.atan2(x - A[0], z), back = 0.5 - 0.5 * Math.cos(w); return d - a * (bell(y - end - 0.055, 0.070) * Math.sin(y * 175 + 1.7 * Math.sin(w + 0.4) + 0.7 * Math.sin(y * 61)) + 0.8 * bell(y - 0.49, 0.055) * (0.35 + 0.65 * back) * Math.sin(y * 160 + 1.3 * Math.sin(w * 2)) + 0.7 * bell(y - 0.82, 0.07) * Math.sin((y * 1.0 + x * 0.75) * 100 + Math.sin(z * 40)) + 0.35 * Math.sin(y * 33 + 2 * Math.sin(w))) }
  return { part: PART.legs, prims: [{ f: tube([[1.04, 0.128 + seat, 0.090 + seat, 0], [0.94, 0.142 + seat, 0.098 + seat, -0.006], [0.84, 0.130 + seat, 0.092 + seat, -0.010]], 0.04), b: B.pelvis, k: 0.05 }, ...both(ell([0.066, 0.925, -0.046], [0.074 + seat, 0.082, 0.062 + seat]), B.pelvis, B.pelvis, 0.035), ...both(crease(f1), B.thighL, B.thighR, 0.022), ...both(crease(f2), B.shinL, B.shinR, 0.03), ...both(calf, B.shinL, B.shinR, 0.03), { f: cutLow, b: B.pelvis, k: 0.006, cut: true }], lo: [-0.2, end - 0.02, -0.17], hi: [0.2, 1.05, 0.16], soft: 0.03 }
}
function shoes(shaft: number): Piece {
  const x = REST.ankle[0], high = shaft > 0.15, foot: F = (px, y, z) => {
    const X = px - (z + 0.05) * 0.10, disc = (c: number, u: number, r: number) => Math.hypot(X - x - u, z - c) - r, sole2 = smin(smin(disc(-0.044, 0, 0.0330), disc(0.075, 0.004, 0.0450), 0.10), disc(0.122, -0.002, 0.0340), 0.04), sole = Math.max(sole2, y - 0.024, -y + 0.001)
    let u = cap([x, 0.050, -0.040], [x, 0.052, 0.010], 0.0315, 0.035)(X, y, z); u = smin(u, cap([x, 0.050, 0.010], [x + 0.003, 0.034, 0.078], 0.036, 0.0385)(X, y, z), 0.03); u = smin(u, cap([x + 0.003, 0.034, 0.078], [x, 0.029, 0.122], 0.0385, 0.0275)(X, y, z), 0.02); u = smin(u, cap([x, 0.085, -0.012], [x, 0.052, 0.052], 0.036, 0.030)(X, y, z), 0.03)
    const s = cap([x, 0.08, -0.018], [x, shaft, -0.010], 0.040, 0.043 + shaft * 0.045)(X, y, z) - (high ? 0.0022 * Math.sin(y * 120 + 2 * Math.sin(z * 40 + X * 25)) * bell(y - 0.115, 0.045) : 0); u = smin(u, s, 0.03)
    return smin(smax(u, Math.max(-y + 0.020, y - shaft), 0.007), sole, 0.003) }
  const L: Carry = (_x, y) => { const s = smooth(0.09, 0.16, y); return [[B.footL, 1 - s], [B.shinL, s]] }, R: Carry = (_x, y) => { const s = smooth(0.09, 0.16, y); return [[B.footR, 1 - s], [B.shinR, s]] }
  return { part: PART.shoes, prims: [{ f: foot, b: L, k: 0.001 }, { f: mirror(foot), b: R, k: 0.001 }], lo: [-0.18, 0, -0.10], hi: [0.18, shaft, 0.19], fine: 0.80, soft: 0.008 }
}
type Hair = 'short' | 'crop' | 'bob' | 'long' | 'bun' | 'curls'
function hair(kind: Hair): Piece {
  const H = B.head, loose: Carry = (_x, y) => { const c = smooth(1.54, 1.36, y) * 0.85; return [[H, 1 - c], [B.chest, c]] }, full = kind === 'bob' || kind === 'long', [side, up, back] = { short: [0.0045, 0.015, 0.0070], crop: [0.0042, 0.006, 0.005], bob: [0.0130, 0.0135, 0.0125], long: [0.0120, 0.0120, 0.0120], bun: [0.0062, 0.0085, 0.0070], curls: [0.024, 0.034, 0.026] }[kind]
  const skull = ell([0, 1.675, -0.014], [0.0750 + side, 0.0870 + up, 0.0915 + back]), nape = ell([0, 1.660, -0.040], [0.0660 + side, 0.0640 + side, 0.0620 + back])
  const p: Prim[] = [{ f: skull, b: H, k: 0.02 }, { f: nape, b: H, k: 0.03 }, { f: ell([0, 1.697, 0.014], [0.0610 + side, 0.0560 + up * 0.8, 0.0720 + side]), b: H, k: 0.03 }]
  if (kind === 'short') p.push({ f: ell([0.012, 1.756, 0.030], [0.052, 0.027, 0.058]), b: H, k: 0.035 }, { f: ell([-0.012, 1.752, -0.030], [0.060, 0.026, 0.060]), b: H, k: 0.03 })
  if (full) p.push({ f: tube(kind === 'bob' ? [[1.71, 0.0885, 0.1015, -0.014], [1.63, 0.0955, 0.1010, -0.021], [1.565, 0.0960, 0.0950, -0.027], [1.522, 0.0870, 0.0860, -0.028]] : [[1.70, 0.087, 0.0995, -0.014], [1.60, 0.093, 0.098, -0.024], [1.45, 0.092, 0.086, -0.032]], 0.024), b: loose, k: 0.03 })
  if (kind === 'long') { p.push({ f: ell([0, 1.44, -0.090], [0.092, 0.185, 0.042]), b: loose, k: 0.05 }); for (const s of [-1, 1]) p.push({ f: cap([0.070 * s, 1.60, 0.010], [0.071 * s, 1.462, 0.004], 0.022, 0.016), b: loose, k: 0.05 }) }
  if (kind === 'bun') p.push({ f: ell([0, 1.735, -0.098], [0.038, 0.036, 0.034]), b: H, k: 0.014 })
  // the face stays free: under loose hair an oval, else everything below the hairline
  if (full) p.push({ f: (x, y, z) => ell([kind === 'bob' ? 0.007 : 0, 1.606, 0.098], [0.0655, 0.121, 0.086])(x + (kind === 'bob' ? (y - 1.66) * 0.16 : 0), y, z), b: H, k: 0.010, cut: true }, { f: ell([0, 1.50, 0.070], [0.050, 0.11, 0.075]), b: H, k: 0.02, cut: true })
  else p.push({ f: (x, y, z) => { const over = hairline(Math.atan2(Math.abs(x), z + 0.005)) - y; return -over * 0.7 }, b: H, k: 0.013, cut: true })
  // locks: strands run down from the crown or the parting, so the furrows between them do too
  const amp = { short: 0.0026, crop: 0.0006, bob: 0.0024, long: 0.0036, bun: 0.0012, curls: 0.0060 }[kind]
  for (const q of p) { if (q.cut) continue; const f = q.f; q.f = kind === 'curls' ? (x, y, z) => { const d = f(x, y, z); return Math.abs(d) > 0.03 ? d : d - amp * Math.sin(x * 190 + y * 60) * Math.sin(y * 185 - z * 70) * Math.sin(z * 180 + x * 50) } : (x, y, z) => { const d = f(x, y, z); if (Math.abs(d) > 0.03) return d; const s = kind === 'bun' ? 0 : clamp(z, -0.04, full ? 0.06 : -0.03), u = kind === 'bun' ? Math.atan2(x, y - 1.70) : Math.atan2(x, z - s + 0.001) + s * 9, v = 1.77 - y; return d - amp * (Math.sin(u * 11 + 7 * v + 1.1 * Math.sin(v * 34)) + 0.6 * Math.sin(u * 23 - 9 * v + 1.7)) * smooth(0, 0.03, v + Math.abs(z) * 0.3) } }
  return { part: kind === 'long' ? PART.loose : full ? PART.parted : kind === 'bun' ? PART.bun : kind === 'curls' ? PART.curls : PART.hair, prims: p, lo: [-0.13, full ? (kind === 'long' ? 1.23 : 1.49) : 1.54, -0.16], hi: [0.13, 1.83, 0.14], fine: 0.62, fur: kind === 'crop' ? [1, 0.0016] : kind === 'bun' ? [1, 0.0018] : kind === 'curls' ? [3, 0.0040] : kind === 'short' ? [2, 0.0024] : [2, 0.0028] }
}
/** A grown beard: it follows the jaw, whose shape it is cut from. */
const whiskers = (): Piece => { const h = headForm(1), f: F = (x, y, z) => { const a = Math.abs(x), L = lerp(1.5995, 1.648, smooth(0.034, 0.070, a)), d = h(x, y, z) - 0.0024 - 0.0030 * smooth(0.050, 0.030, a) - 0.0060 * bell(y - 1.545, 0.022) * smooth(0.02, 0.07, z) - 0.0012 * Math.sin(x * 260 + y * 40) * Math.sin(y * 90); return smax(smax(smax(d, y - L, 0.009), 1.512 + Math.max(0, 0.03 - z) * 0.9 - y, 0.012), 0.004 - z, 0.010) }; return { part: PART.beard, prims: [{ f, b: B.head, k: 0.01 }, { f: ell([0, 1.5835, 0.092], [0.0235, 0.0088, 0.022]), b: B.head, k: 0.004, cut: true }], lo: [-0.08, 1.49, -0.005], hi: [0.08, 1.67, 0.12], fine: 0.55, fur: [2, 0.0018] } }
const beanie = (): Piece => { const f = tube([[1.722, 0.0945, 0.1130, -0.014], [1.664, 0.0965, 0.1150, -0.015]], 0.014), rib = (d: number, x: number, z: number, a: number) => d - a * Math.abs(Math.sin(Math.atan2(x, z + 0.014) * 24)); return { part: PART.accent, prims: [{ f: (x, y, z) => rib(ell([0, 1.692, -0.018], [0.0930, 0.112, 0.1125])(x, y, z), x, z, 0.0012) - 0.0035 * Math.sin(x * 34 + 1) * Math.sin(z * 30 + y * 25), b: B.head, k: 0.02 }, { f: (_x, y, z) => (y - 1.676 - z * 0.30), b: B.head, k: 0.012, cut: true }, { f: (x, y, z) => rib(f(x, y - z * 0.30, z), x, z, 0.0018), b: B.head, k: 0.004 }], lo: [-0.12, 1.60, -0.16], hi: [0.12, 1.83, 0.13], fine: 0.70 } }
const cappie = (): Piece => ({ part: PART.tweed, prims: [{ f: ell([0, 1.692, -0.016], [0.0985, 0.084, 0.1180]), b: B.head, k: 0.02 }, { f: (_x, y, z) => y - 1.688 - z * 0.12, b: B.head, k: 0.008, cut: true }, { f: (x, y, z) => ell([0, 1.704, 0.106], [0.074, 0.0065, 0.062])(x, y + x * x * 3.2, z), b: B.head, k: 0.010 }], lo: [-0.12, 1.65, -0.15], hi: [0.12, 1.80, 0.19], fine: 0.5 })
const loop = (y0: number, rx: number, rz: number, oz: number, r: number, tilt: number, seed: number): F => (x, y, z) => { const Z = z - oz, w = Math.atan2(x, Z), k = Math.hypot(x / rx, Z / rz), d = Math.hypot((k - 1) * Math.min(rx, rz), (y - y0 - Z * tilt) * 0.86) - r; return Math.abs(d) > 0.02 ? d : d - 0.0032 * Math.sin((y - Z * tilt) * 230 + 1.6 * Math.sin(w * 2 + seed) + seed) - 0.0022 * Math.sin(w * 9 + seed * 3) }
const scarf = (): Piece => { const tail = (cx: number, cy: number, z: number, hw: number, hh: number, s: number): F => (x, y, q) => { const X = x - cx - 0.006 * Math.sin(y * 17 + s), d = box([0, cy, z], [hw, hh, 0.012], 0.011)(X, y, q - (y - cy) * 0.03 - 0.0035 * Math.sin(X * 95 + 1.2 * Math.sin(y * 14 + s))); return d }
  return { part: PART.accent, prims: [{ f: loop(1.490, 0.0790, 0.0830, -0.012, 0.0250, -0.10, 0.4), b: B.chest, k: 0.006 }, { f: loop(1.452, 0.0930, 0.0930, -0.008, 0.0265, -0.16, 2.1), b: B.chest, k: 0.006 }, { f: ell([0.012, 1.432, 0.098], [0.034, 0.030, 0.026]), b: B.chest, k: 0.016 }, { f: tail(0.036, 1.268, 0.138, 0.036, 0.170, 0.3), b: B.chest, k: 0.014 }, { f: tail(-0.030, 1.318, 0.146, 0.034, 0.125, 1.9), b: B.chest, k: 0.012 }], lo: [-0.14, 1.07, -0.15], hi: [0.14, 1.56, 0.19], fine: 0.72 } }
const pack = (): Piece => { const s = (f: F) => both(f, B.chest, B.chest, 0.012); return { part: PART.accent, prims: [{ f: box([0, 1.225, -0.205], [0.130, 0.190, 0.072], 0.05), b: B.chest, k: 0.02 }, { f: box([0, 1.150, -0.275], [0.098, 0.090, 0.030], 0.025), b: B.chest, k: 0.012 }, ...s(cap([0.085, 1.395, -0.135], [0.088, 1.462, -0.030], 0.014)), ...s(cap([0.088, 1.468, -0.030], [0.098, 1.400, 0.100], 0.014)), ...s(cap([0.098, 1.400, 0.100], [0.106, 1.24, 0.134], 0.013)), ...s(cap([0.106, 1.24, 0.134], [0.162, 1.08, 0.0], 0.011)), ...s(cap([0.162, 1.08, 0.0], [0.115, 1.06, -0.15], 0.011))], lo: [-0.19, 1.0, -0.32], hi: [0.19, 1.49, 0.14] } }
const bag = (): Piece => ({ part: PART.accent, prims: [{ f: box([0.13, 0.94, -0.168], [0.135, 0.095, 0.034], 0.028), b: B.pelvis, k: 0.01 }, { f: cap([0.20, 1.02, -0.15], [0.03, 1.25, -0.142], 0.012), b: torso, k: 0.01 }, { f: cap([0.03, 1.25, -0.142], [-0.105, 1.468, -0.03], 0.012), b: B.chest, k: 0.01 }, { f: cap([-0.100, 1.470, -0.03], [-0.02, 1.29, 0.146], 0.012), b: B.chest, k: 0.01 }, { f: cap([-0.02, 1.29, 0.146], [0.165, 1.03, 0.096], 0.012), b: torso, k: 0.01 }, { f: cap([0.175, 1.03, 0.085], [0.20, 1.0, -0.14], 0.012), b: B.pelvis, k: 0.01 }], lo: [-0.14, 0.82, -0.22], hi: [0.28, 1.50, 0.16] })
const skirtPiece = (): Piece => ({ part: PART.skirt, fine: 0.8, prims: [{ f: draped(tube([[1.06, 0.146, 0.104, 0], [0.95, 0.176, 0.134, -0.004], [0.75, 0.205, 0.165, -0.004], [0.55, 0.228, 0.190, -0.004]], 0.01), 0.0005, 0.0075), b: skirt, k: 0.01 }], lo: [-0.25, 0.53, -0.21], hi: [0.25, 1.07, 0.21] })

const held = (f: F, part = PART.thing): Piece => ({ part, prims: [{ f: (x, y, z) => inArm(f)(-x, y, z), b: B.foreR, k: 0.004 }], lo: [-0.76, 0.70, -0.10], hi: [-0.46, 1.06, 0.21], fine: 0.5 })

// ---- for Christmas
const ball = (c: V3, r: number): F => ell(c, [r, r, r])
/** The Santa hat: its point has flopped over to one side. */
const santa = (): Piece[] => { const H = B.head, rim = tube([[1.728, 0.096, 0.114, -0.014], [1.672, 0.099, 0.117, -0.014]], 0.02); return [
  { part: PART.red, prims: [{ f: ell([0, 1.704, -0.016], [0.0915, 0.108, 0.1105]), b: H, k: 0.02 }, { f: cap([0.004, 1.775, -0.034], [0.026, 1.872, -0.062], 0.070, 0.046), b: H, k: 0.05 }, { f: cap([0.026, 1.872, -0.062], [0.082, 1.896, -0.098], 0.046, 0.031), b: H, k: 0.03 }, { f: cap([0.082, 1.896, -0.098], [0.124, 1.830, -0.128], 0.031, 0.017), b: H, k: 0.02 }, { f: (_x, y, z) => y - 1.692 - z * 0.22, b: H, k: 0.008, cut: true }], lo: [-0.12, 1.64, -0.17], hi: [0.17, 1.94, 0.12], fine: 0.8 },
  { part: PART.white, prims: [{ f: (x, y, z) => rim(x, y - z * 0.22, z) - 0.0025 * Math.sin(x * 190) * Math.sin(y * 170) * Math.sin(z * 180), b: H, k: 0.01 }, { f: ball([0.132, 1.806, -0.134], 0.031), b: H, k: 0.01 }], lo: [-0.13, 1.62, -0.18], hi: [0.18, 1.85, 0.13], fine: 0.8 }] }
/** Lucia's crown: lingonberry twigs and five candles. */
const crown = (): Piece[] => { const H = B.head, at5 = [0, 1, 2, 3, 4].map(i => { const a = i / 5 * 6.283; return [Math.sin(a) * 0.090, Math.cos(a) * 0.104 - 0.012] }); return [
  { part: PART.twigs, prims: [{ f: (x, y, z) => Math.hypot(Math.hypot(x / 0.092, (z + 0.012) / 0.108) * 0.1 - 0.1, y - 1.742) - 0.0165 - 0.006 * Math.sin(Math.atan2(x, z) * 22) * Math.cos(y * 160), b: H, k: 0.01 }], lo: [-0.13, 1.71, -0.15], hi: [0.13, 1.78, 0.12], fine: 0.7 },
  { part: PART.white, prims: at5.map(([x, z]) => ({ f: cap([x, 1.745, z], [x, 1.835, z], 0.0085), b: H, k: 0.003 })), lo: [-0.12, 1.73, -0.14], hi: [0.12, 1.85, 0.12], fine: 0.5 },
  { part: PART.flame, prims: at5.map(([x, z]) => ({ f: ell([x, 1.862, z], [0.0085, 0.020, 0.0085]), b: H, k: 0.003 })), lo: [-0.12, 1.83, -0.14], hi: [0.12, 1.89, 0.12], fine: 0.5 }] }
/** A star boy's tall paper cone. */
const cone = (): Piece => ({ part: PART.paper, prims: [{ f: cap([0, 1.735, -0.020], [0, 2.09, -0.075], 0.100, 0.006), b: B.head, k: 0.02 }, { f: (_x, y, z) => y - 1.712 - z * 0.16, b: B.head, k: 0.006, cut: true }], lo: [-0.13, 1.68, -0.15], hi: [0.13, 2.12, 0.11], fine: 0.9 })
const beard = (): Piece => ({ part: PART.white, prims: [{ f: ell([0, 1.535, 0.074], [0.066, 0.075, 0.044]), b: B.head, k: 0.03 }, { f: ell([0, 1.455, 0.085], [0.052, 0.085, 0.032]), b: B.head, k: 0.05 }, { f: cap([0.008, 1.599, 0.096], [0.050, 1.586, 0.074], 0.014, 0.008), b: B.head, k: 0.01 }, { f: cap([-0.008, 1.599, 0.096], [-0.050, 1.586, 0.074], 0.014, 0.008), b: B.head, k: 0.01 }, { f: ell([0, 1.5830, 0.104], [0.020, 0.0085, 0.020]), b: B.head, k: 0.008, cut: true }], lo: [-0.09, 1.35, 0], hi: [0.09, 1.65, 0.14], fine: 0.75, fur: [2, 0.0055] })
const tomte = (): Piece[] => [top({ part: PART.red, hem: 0.58, bulk: 0.048, flare: 0.10, sleeve: 0.060, collar: 0.03, fold: 0.0042, flutes: 0.006 }), { part: PART.white, prims: [{ f: tube([[0.635, 0.243, 0.208, -0.004], [0.565, 0.250, 0.214, -0.004]], 0.028), b: skirt, k: 0.01 }, { f: ell([0, 1.452, -0.012], [0.112, 0.036, 0.108]), b: B.chest, k: 0.02 }], lo: [-0.29, 0.53, -0.25], hi: [0.29, 1.51, 0.25] }]

// ---- for the past
const period = {
  /** A wool gown to the ankles, laced in front. */
  kirtle: (): Piece[] => [top({ part: PART.kirtle, hem: 0.10, bulk: 0.004, flare: 0.155, sleeve: 0.043, waist: 0.013, fold: 0.0030, flutes: 0.0125 })],
  /** The same with the full skirts and wide sleeves of the 1690s. */
  mantua: (): Piece[] => [top({ part: PART.kirtle, hem: 0.08, bulk: 0.006, flare: 0.235, sleeve: 0.052, waist: 0.020, fold: 0.0032, flutes: 0.0150 })],
  /** A knee-length tunic with a belt. */
  cotte: (): Piece[] => [top({ part: PART.tunic, hem: 0.55, bulk: 0.013, flare: 0.17, sleeve: 0.049, waist: 0.004, fold: 0.0044, flutes: 0.0085 })],
  /** The long open gown of a wealthy man, faced with fur. */
  robe: (): Piece[] => [top({ part: PART.robe, hem: 0.24, bulk: 0.026, flare: 0.15, sleeve: 0.066, lay: 0.012, fold: 0.0044, flutes: 0.0100 })],
  /** A coat to the knee with big turned-back cuffs. */
  justau: (): Piece[] => { const p = top({ part: PART.robe, hem: 0.49, bulk: 0.017, flare: 0.27, sleeve: 0.053, waist: 0.004, fold: 0.0036, flutes: 0.0105 }), E = REST.elbow, a: V3 = [E[0] + sA * 0.135, E[1] - cA * 0.135, E[2]], b: V3 = [E[0] + sA * 0.215, E[1] - cA * 0.215, E[2]]; p.prims.push(...both(cap(a, b, 0.060, 0.066), B.foreL, B.foreR, 0.006)); return [p] },
  apron: (): Piece[] => { const f = draped(tube([[1.075, 0.142, 0.110, -0.002], [0.95, 0.170, 0.139, -0.008], [0.70, 0.211, 0.178, -0.008], [0.36, 0.264, 0.228, -0.008]], 0.004), 0.0008, 0.0125); return [{ part: PART.linen, fine: 0.85, prims: [{ f: (x, y, z) => smax(smax(f(x, y, z), Math.abs(x) - 0.105 - (1.07 - y) * 0.10, 0.004), 0.045 - z, 0.004), b: skirt, k: 0.01 }, { f: (x, y, z) => Math.hypot(Math.hypot(x / 0.143, (z + 0.002) / 0.111) * 0.12 - 0.12, y - 1.062) - 0.0085, b: torso, k: 0.006 }], lo: [-0.24, 0.34, -0.14], hi: [0.24, 1.10, 0.26] }] },
  /** A linen cloth over the hair, falling to the shoulders. */
  veil: (): Piece[] => { const b: Carry = (_x, y) => { const c = smooth(1.55, 1.42, y) * 0.9; return [[B.head, 1 - c], [B.chest, c]] }, fold = (f: F): F => (x, y, z) => { const d = f(x, y, z); return Math.abs(d) > 0.03 ? d : d - 0.0045 * smooth(1.66, 1.50, y) * Math.sin(Math.atan2(x, z) * 9 + 2 * Math.sin(y * 21)) - 0.0014 * Math.sin(y * 90 + Math.atan2(x, z) * 5) }; return [{ part: PART.linen, fine: 0.68, prims: [{ f: ell([0, 1.688, -0.016], [0.0930, 0.1020, 0.1120]), b: B.head, k: 0.02 }, { f: fold(tube([[1.70, 0.0930, 0.1080, -0.014], [1.62, 0.0990, 0.1060, -0.023], [1.53, 0.1050, 0.1000, -0.030], [1.44, 0.1420, 0.1120, -0.024], [1.375, 0.1780, 0.1280, -0.020]], 0.012)), b, k: 0.02 }, { f: ell([0, 1.608, 0.104], [0.0600, 0.0930, 0.0860]), b: B.head, k: 0.010, cut: true }, { f: ell([0, 1.44, 0.115], [0.070, 0.10, 0.075]), b: B.chest, k: 0.02, cut: true }], lo: [-0.21, 1.35, -0.18], hi: [0.21, 1.82, 0.14] }] },
  /** A hood with a cape over the shoulders. */
  hood: (): Piece[] => { const b: Carry = (_x, y) => { const c = smooth(1.55, 1.45, y); return [[B.head, 1 - c], [B.chest, c]] }; return [{ part: PART.felt, fine: 0.80, prims: [{ f: ell([0, 1.682, -0.022], [0.0960, 0.1080, 0.1170]), b: B.head, k: 0.02 }, { f: cap([0, 1.700, -0.10], [0, 1.645, -0.200], 0.062, 0.016), b: B.head, k: 0.05 }, { f: draped(tube([[1.66, 0.0960, 0.1080, -0.020], [1.55, 0.1020, 0.1020, -0.024], [1.46, 0.1250, 0.1100, -0.020], [1.40, 0.1950, 0.1350, -0.016], [1.28, 0.2300, 0.1650, -0.010], [1.215, 0.2380, 0.1720, -0.008]], 0.012), 0.004, 0), b, k: 0.03 }, { f: ell([0, 1.610, 0.106], [0.0590, 0.0860, 0.0880]), b: B.head, k: 0.012, cut: true }], lo: [-0.28, 1.19, -0.24], hi: [0.28, 1.82, 0.19] }] },
  /** The broad flat hat of around 1520. */
  barett: (): Piece[] => { const H = B.head, tilt = (f: F): F => (x, y, z) => f(x, y - x * 0.16 - z * 0.05, z); return [{ part: PART.felt, fine: 0.70, prims: [{ f: tilt(tube([[1.752, 0.0950, 0.1130, -0.014], [1.700, 0.0955, 0.1135, -0.015]], 0.008)), b: H, k: 0.012 }, { f: tilt((x, y, z) => ell([0, 1.762, -0.018], [0.142, 0.026, 0.156])(x, y, z) - 0.002 * Math.sin(Math.atan2(x, z) * 11) * smooth(0.02, 0.12, Math.hypot(x, z))), b: H, k: 0.018 }, { f: tilt((x, y, z) => Math.hypot(Math.hypot(x / 0.150, (z + 0.018) / 0.164) * 0.157 - 0.157, (y - 1.752) * 0.75) - 0.0125), b: H, k: 0.012 }], lo: [-0.19, 1.66, -0.21], hi: [0.19, 1.83, 0.18] }] },
  /** Three sides of the brim are turned up. */
  tricorne: (): Piece[] => { const H = B.head, brim: F = (x, y, z) => { const X = x, Z = z + 0.014, r = Math.hypot(X, Z * 0.93), a = Math.atan2(X, Z), c = Math.abs(Math.atan2(Math.sin(a * 1.5), Math.cos(a * 1.5))) / 1.5, up = smooth(0.08, 0.75, c), h = 1.700 + (r - 0.095) * (0.10 + 1.45 * up); return smax(smax(Math.abs(y - h) * 0.62 - 0.0066, r - (0.198 - 0.050 * up), 0.007), 0.080 - r, 0.004) }; return [{ part: PART.felt, fine: 0.62, prims: [{ f: ell([0, 1.722, -0.014], [0.0960, 0.0720, 0.1130]), b: H, k: 0.010 }, { f: (_x, y) => y - 1.698, b: H, k: 0.006, cut: true }, { f: brim, b: H, k: 0.010 }], lo: [-0.21, 1.67, -0.23], hi: [0.21, 1.83, 0.21] }] },
  /** Curls to the shoulders, as every gentleman wore them. */
  wig: (): Piece[] => { const H = B.head, b: Carry = (_x, y) => { const c = smooth(1.54, 1.36, y) * 0.8; return [[H, 1 - c], [B.chest, c]] }, curl = (f: F): F => (x, y, z) => { const d = f(x, y, z); return Math.abs(d) > 0.04 ? d : d - 0.0065 * Math.sin(y * 150 + 3 * Math.sin(Math.atan2(x, z) * 6)) * Math.sin(Math.atan2(x, z) * 17 + y * 24) }; return [{ part: PART.curls, fine: 0.72, fur: [1, 0.0040], prims: [{ f: curl(ell([0, 1.690, -0.016], [0.0960, 0.1080, 0.1130])), b: H, k: 0.02 }, { f: curl(tube([[1.70, 0.1000, 0.1120, -0.016], [1.60, 0.1130, 0.1120, -0.030], [1.48, 0.1280, 0.0980, -0.046], [1.34, 0.1280, 0.0760, -0.066]], 0.024)), b, k: 0.03 }, ...[-1, 1].map((s): Prim => ({ f: curl(cap([0.084 * s, 1.62, 0.018], [0.100 * s, 1.33, 0.082], 0.034, 0.030)), b, k: 0.03 })), { f: ell([0, 1.603, 0.104], [0.0620, 0.1120, 0.0860]), b: H, k: 0.010, cut: true }, { f: ell([0, 1.45, 0.09], [0.050, 0.13, 0.080]), b: H, k: 0.02, cut: true }], lo: [-0.17, 1.27, -0.17], hi: [0.17, 1.83, 0.14] }] },
  cravat: (): Piece[] => [{ part: PART.linen, fine: 0.55, prims: [{ f: loop(1.468, 0.0720, 0.0760, -0.012, 0.0190, -0.10, 0.4), b: B.chest, k: 0.006 }, { f: (x, y, z) => box([0, 1.375, 0.128], [0.036 + (1.45 - y) * 0.16, 0.078, 0.009], 0.008)(x, y, z - (y - 1.375) * -0.10 - 0.004 * Math.sin(x * 130)), b: B.chest, k: 0.012 }], lo: [-0.11, 1.28, -0.12], hi: [0.11, 1.52, 0.17] }],
  breast: (): Piece[] => [{ part: PART.steel, fine: 0.8, prims: [{ f: tube([[1.425, 0.134, 0.114, -0.016], [1.36, 0.180, 0.150, -0.012], [1.24, 0.193, 0.166, -0.003], [1.08, 0.165, 0.138, -0.002], [1.02, 0.176, 0.146, -0.004], [0.93, 0.198, 0.166, -0.008]], 0.006), b: torso, k: 0.004 }, ...both(ell([0.182, 1.392, -0.014], [0.074, 0.060, 0.076]), B.armL, B.armR, 0.006), { f: cap([0, 1.42, -0.02], [0, 1.60, -0.01], 0.076, 0.09), b: B.chest, k: 0.006, cut: true }], lo: [-0.27, 0.92, -0.20], hi: [0.27, 1.47, 0.19] }],
  /** An iron hat with a brim. */
  kettle: (): Piece[] => [{ part: PART.steel, fine: 0.62, prims: [{ f: ell([0, 1.708, -0.014], [0.1000, 0.1000, 0.1180]), b: B.head, k: 0.01 }, { f: (_x, y) => y - 1.708, b: B.head, k: 0.004, cut: true }, { f: (x, y, z) => { const r = Math.hypot(x, (z + 0.014) * 0.92); return smax(smax(Math.abs(y - 1.716 + (r - 0.095) * 0.42) * 0.9 - 0.0040, r - 0.168, 0.003), 0.084 - r, 0.003) }, b: B.head, k: 0.006 }], lo: [-0.18, 1.66, -0.21], hi: [0.18, 1.82, 0.18] }],
  halberd: (): Piece[] => { const pole = (z0: number, z1: number, r0: number, r1 = r0, x = 0.092): F => cap([x, -0.040, z0], [x, -0.040, z1], r0, r1); return [{ part: PART.goods, fine: 0.55, prims: [{ f: (x, y, z) => inArm(pole(-1.07, 1.02, 0.0150))(-x, y, z), b: B.foreR, k: 0.004 }], lo: [-0.556, 0.860, -1.10], hi: [-0.502, 0.914, 1.05] }, { part: PART.steel, fine: 0.48, prims: [{ f: (x, y, z) => inArm(smin3(pole(0.86, 1.06, 0.0185), pole(1.04, 1.40, 0.0140, 0.002), (a, b, c) => smax(smax(Math.abs(b + 0.040) - 0.0050, Math.hypot((a - 0.092) * 0.9, c - 0.95) - 0.150, 0.003), 0.090 - a + Math.max(0, Math.abs(c - 0.95) - 0.05) * 0.6, 0.003), (a, b, c) => smax(smax(Math.abs(b + 0.040) - 0.0050, Math.abs(c - 0.955) - 0.030 * (1 - (0.092 - a) / 0.135), 0.003), Math.max(a - 0.092, -0.035 - a), 0.003)))(-x, y, z), b: B.foreR, k: 0.004 }], lo: [-0.66, 0.74, 0.76], hi: [-0.42, 1.02, 1.43] }] },
  /** Books held against the chest with both arms. */
  armful: (): Piece[] => [{ part: PART.goods, fine: 0.7, prims: [[0.965, 0.018, 0.006], [1.020, 0.030, -0.010], [1.078, 0.022, 0.012], [1.130, 0.026, -0.006], [1.188, 0.026, 0.008]].map(([y, h, x], i): Prim => ({ f: box([x, y, 0.292 - i * 0.004], [0.150 - i * 0.012, h, 0.108 - i * 0.008], 0.004), b: B.chest, k: 0.001 })), lo: [-0.19, 0.93, 0.16], hi: [0.19, 1.24, 0.42] }],
  bucket: (): Piece[] => [{ part: PART.goods, fine: 0.7, prims: [{ f: (x, y, z) => inArm((a, b, c) => { const r = Math.hypot(b, c); return smax(smax(r - 0.150 + a * 0.13, 0.185 - a, 0.004), a - 0.445, 0.004) })(-x, y, z), b: B.foreR, k: 0.004 }, { f: (x, y, z) => inArm((a, b, c) => smax(Math.hypot(Math.hypot(a - 0.185, c) - 0.118, b) - 0.006, a - 0.19, 0.003))(-x, y, z), b: B.foreR, k: 0.003 }], lo: [-0.93, 0.50, -0.15], hi: [-0.44, 1.05, 0.15] }],
}
function smin3(...f: F[]): F { return (x, y, z) => Math.min(...f.map(q => q(x, y, z))) }

/** Everything a person can wear or carry. */
const WARDROBE: Record<string, () => Piece[]> = {
  ...period,
  man: () => [head(1)], woman: () => [head(0)], hands: () => [hands()],
  trousers: () => [legs(0.018, 0.045, 0.012, 0.0042, 0.0590)], slim: () => [legs(0.007, 0.070, 0.006, 0.0026, 0.0350)],
  sneaker: () => [shoes(0.095)], boot: () => [shoes(0.25)],
  jacket: () => [top({ part: PART.jacket, hem: 0.86, bulk: 0.012, collar: 0.055, fold: 0.0040 })], coat: () => [top({ part: PART.coat, hem: 0.52, bulk: 0.012, flare: 0.09, lay: 0.012, waist: 0.006, fold: 0.0034, flutes: 0.0055 })],
  puffer: () => [top({ part: PART.puffer, hem: 0.88, bulk: 0.024, sleeve: 0.058, collar: 0.075, quilt: true, fold: 0.0015 })], sweater: () => [top({ part: PART.sweater, hem: 0.90, bulk: 0.004, sleeve: 0.043, collar: 0.030, fold: 0.0036 })],
  dress: () => [top({ part: PART.blouse, hem: 0.98, bulk: -0.002, sleeve: 0.040, waist: 0.012, collar: 0.018, fold: 0.0026 }), skirtPiece()],
  raincoat: () => [top({ part: PART.raincoat, hem: 0.62, bulk: 0.020, flare: 0.16, sleeve: 0.055, collar: 0.02, hood: true, fold: 0.0044, flutes: 0.0060 })],
  short: () => [hair('short')], crop: () => [hair('crop')], bob: () => [hair('bob')], long: () => [hair('long')], bun: () => [hair('bun')], curls: () => [hair('curls')], whiskers: () => [whiskers()],
  beanie: () => [beanie()], cap: () => [cappie()], scarf: () => [scarf()], pack: () => [pack()], bag: () => [bag()],
  phone: () => [held(box([0.120, -0.024, 0.004], [0.075, 0.0055, 0.036], 0.005))], cup: () => [held(cap([0.095, -0.042, -0.035], [0.095, -0.042, 0.035], 0.036, 0.029))],
  santa, crown, tomte, cone: () => [cone()], beard: () => [beard()], gown: () => [top({ part: PART.gown, hem: 0.09, bulk: 0.018, flare: 0.13, sleeve: 0.056, collar: 0.03, fold: 0.0030, flutes: 0.0115 })],
  candle: () => [held(cap([0.092, -0.040, -0.075], [0.092, -0.040, 0.135], 0.0125), PART.white), held(ell([0.092, -0.040, 0.172], [0.0105, 0.0105, 0.026]), PART.flame)],
}
export type Wear = keyof typeof period | 'man' | 'woman' | 'hands' | 'curls' | 'whiskers' | 'trousers' | 'slim' | 'sneaker' | 'boot' | 'jacket' | 'coat' | 'puffer' | 'sweater' | 'dress' | 'raincoat' | 'short' | 'crop' | 'bob' | 'long' | 'bun' | 'beanie' | 'cap' | 'scarf' | 'pack' | 'bag' | 'phone' | 'cup' | 'santa' | 'crown' | 'tomte' | 'cone' | 'beard' | 'gown' | 'candle'
export const WEAR = Object.keys(WARDROBE) as Wear[]
/** Only needed in the past. */
export const PERIOD = Object.keys(period) as Wear[]
/** Only needed at Christmas. */
export const WINTER: Wear[] = ['santa', 'crown', 'tomte', 'cone', 'beard', 'gown', 'candle']

export interface Mesh { pos: Float32Array; nor: Float32Array; skin: Uint8Array; wgt: Float32Array; idx: Uint32Array }
/** Metres per cell, from close up to far away, and how much of a garment's own extra fineness is kept. */
export const LEVELS: [cell: number, fine: number][] = [[0.0128, 1], [0.0210, 1], [0.0410, 0.5], [0.0640, 0]]
/** Meshes one garment at one of the levels of detail. */
export function sculpt(what: Wear, level: number): Mesh {
  const [cell, keep] = LEVELS[level]
  const P: number[] = [], N: number[] = [], S: number[] = [], W: number[] = [], I: number[] = [], w = new Float64Array(B.count), e = Math.max(0.0012, cell * 0.13)
  for (const q of WARDROBE[what]()) {
    const d: F = (x, y, z) => { let v = 1e3; for (const p of q.prims) { const f = p.f(x, y, z); v = p.cut ? smax(v, -f, p.k) : smin(v, f, p.k) } return v }
    const { pos, idx } = surface(d, q.lo, q.hi, cell * (q.fine ?? 1) ** keep), base = P.length / 3, soft = q.soft ?? 0.022, step = cell * (q.fine ?? 1) ** keep
    for (let i = 0; i < pos.length; i += 3) {
      let x = pos[i], y = pos[i + 1], z = pos[i + 2], nx = 0, ny = 0, nz = 0
      // slide onto the true surface and take the normal from the form itself
      for (let it = 0; it < 2; it++) { const v = d(x, y, z); nx = (d(x + e, y, z) - d(x - e, y, z)) / (2 * e); ny = (d(x, y + e, z) - d(x, y - e, z)) / (2 * e); nz = (d(x, y, z + e) - d(x, y, z - e)) / (2 * e); const g = nx * nx + ny * ny + nz * nz || 1; if (!it) { const s = clamp(v / g, -step * 0.6, step * 0.6); x -= nx * s; y -= ny * s; z -= nz * s } }
      const l = Math.hypot(nx, ny, nz) || 1; P.push(x, y, z); N.push(nx / l, ny / l, nz / l); w.fill(0)
      let near = 1e3; for (const p of q.prims) if (!p.cut) near = Math.min(near, p.f(x, y, z))
      for (const p of q.prims) { if (p.cut) continue; const a = Math.exp(-(p.f(x, y, z) - near) / soft); if (typeof p.b === 'number') w[p.b] += a; else for (const [b, k] of p.b(x, y, z)) w[b] += a * k }
      const o = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 3), t = w[o[0]] + w[o[1]] + w[o[2]]; S.push(o[0], o[1], o[2], q.part); W.push(w[o[0]] / t, w[o[1]] / t, w[o[2]] / t)
    }
    for (const k of idx) I.push(base + k)
    // loose layers over the hair, close up only: the shader cuts them into strands
    if (q.fur && !level) for (let j = 1, n = P.length / 3 - base; j <= q.fur[0]; j++) { const at = P.length / 3, h = q.fur[1] * j; for (let i = 0; i < n; i++) { const o = (base + i) * 3, k = (base + i) * 4; P.push(P[o] + N[o] * h, P[o + 1] + N[o + 1] * h, P[o + 2] + N[o + 2] * h); N.push(N[o], N[o + 1], N[o + 2]); S.push(S[k], S[k + 1], S[k + 2], q.part + 32 * j); W.push(W[o], W[o + 1], W[o + 2]) } for (const k of idx) I.push(at + k) }
  }
  return { pos: new Float32Array(P), nor: new Float32Array(N), skin: new Uint8Array(S), wgt: new Float32Array(W), idx: new Uint32Array(I) }
}
