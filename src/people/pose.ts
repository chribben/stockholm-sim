// How a body moves: walking, running, standing, talking and sitting, worked out from the feet up.
// Feet are planted by solving each leg from hip to ankle, so nobody slides over the setts.
import { clamp, lerp, smooth } from '../core/data'
import { ARM, B, REST, SHIN, THIGH, UPPER } from './body'

export type Gesture = 'none' | 'pocket' | 'phone' | 'photo' | 'talk' | 'listen' | 'cross' | 'lap' | 'cup' | 'candle' | 'guard' | 'carry' | 'gasp' | 'wave' | 'point' | 'chat'
export interface Body {
  x: number; y: number; h: number      // map position and ground height under the feet
  yaw: number; scale: number; head: number
  phase: number; speed: number; lean: number; turn: number
  lookYaw: number; lookPitch: number; sit: number; gesture: Gesture; seed: number
  was: Gesture; mix: number             // the gesture before this one, and how far the arms have come from it, 0 to 1
  mouth: number                         // how far the mouth is open, 0 to 1
}
/** Length of two steps at a given speed. */
export const stride = (v: number, scale = 1) => { const u = Math.max(0.25, v / scale), walk = 1.26 * u ** 0.45, run = 1.17 * u ** 0.62; return lerp(walk, run, smooth(2.3, 3.9, u)) * scale }

type M = Float64Array
const mat = (): M => new Float64Array(9)
const rx = (a: number, o: M) => { const c = Math.cos(a), s = Math.sin(a); o[0] = 1; o[1] = o[2] = o[3] = o[6] = 0; o[4] = o[8] = c; o[5] = -s; o[7] = s; return o }
const ry = (a: number, o: M) => { const c = Math.cos(a), s = Math.sin(a); o[4] = 1; o[1] = o[3] = o[5] = o[7] = 0; o[0] = o[8] = c; o[2] = s; o[6] = -s; return o }
const rz = (a: number, o: M) => { const c = Math.cos(a), s = Math.sin(a); o[8] = 1; o[2] = o[5] = o[6] = o[7] = 0; o[0] = o[4] = c; o[1] = -s; o[3] = s; return o }
const mul = (a: M, b: M, o: M) => { for (let i = 0; i < 9; i += 3) { const p = a[i], q = a[i + 1], r = a[i + 2]; o[i] = p * b[0] + q * b[3] + r * b[6]; o[i + 1] = p * b[1] + q * b[4] + r * b[7]; o[i + 2] = p * b[2] + q * b[5] + r * b[8] } return o }
const t1 = mat(), t2 = mat(), t3 = mat(), t4 = mat(), mPel = mat(), mChest = mat(), mHead = mat(), mArm = mat(), mFore = mat(), mLeg = mat(), mFoot = mat(), mA = mat()
/** Turns by z, then x, then y, seen from the parent. */
const turnYXZ = (y: number, x: number, z: number, o: M) => mul(mul(ry(y, t1), rx(x, t2), t3), rz(z, t1), o)
const at = (m: M, a: ArrayLike<number>, b: ArrayLike<number>, p: Float64Array, o: Float64Array) => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2], X = p[0] + m[0] * x + m[1] * y + m[2] * z, Y = p[1] + m[3] * x + m[4] * y + m[5] * z, Z = p[2] + m[6] * x + m[7] * y + m[8] * z; o[0] = X; o[1] = Y; o[2] = Z; return o }
const v3 = () => new Float64Array(3)
const pPel = v3(), pChest = v3(), pHead = v3(), pSh = v3(), pEl = v3(), pHip = v3(), pKnee = v3(), pAnk = v3(), rest = v3(), foot = v3()

/** swing (forward), out (sideways), twist (inwards), flex (elbow) */
const G: Record<Gesture, [number, number, number, number][]> = {
  wave: [[0, 0, 0, 0], [0.50, 1.38, -1.52, 1.53]],
  point: [[0, 0, 0, 0], [1.50, 0.18, 0.15, 0.22]],
  chat: [[0, 0, 0, 0], [0.21, 0.15, 0.42, 1.05]],
  none: [], pocket: [[-0.27, 0.17, 0.52, 0.86], [-0.24, 0.18, 0.50, 0.82]], phone: [[0, 0, 0, 0], [0.42, 0.06, 0.42, 1.62]], photo: [[0.98, 0.10, 0.36, 1.05], [0.98, 0.10, 0.36, 1.05]],
  talk: [[0.10, 0.09, 0.62, 0.92], [0.24, 0.13, 0.48, 1.34]], listen: [[0.06, 0.05, 0.92, 0.98], [0.03, 0.04, 0.98, 1.06]], cross: [[0.34, 0.10, 1.12, 1.52], [0.30, 0.08, 1.16, 1.58]],
  lap: [[0.34, 0.10, 0.42, 0.95], [0.34, 0.10, 0.42, 0.95]], cup: [[0.10, 0.06, 0.86, 1.02], [0.52, 0.10, 0.44, 1.40]], candle: [[0.30, 0.10, 0.74, 1.34], [0.40, 0.06, 0.50, 1.36]],
  guard: [[0.02, 0.10, 0.20, 0.22], [0.30, 0.15, -0.10, 1.27]], carry: [[0.30, 0.10, 0.52, 1.16], [0.30, 0.10, 0.52, 1.16]], gasp: [[0.72, 0.10, 0.62, 2.02], [0.10, 0.06, 0.95, 1.10]],
}

/** Writes 13 bones as rows of a 3x4 matrix, in world space (x east, y up, z south). */
export function pose(out: Float32Array, o: number, b: Body, t: number, ground: ((x: number, north: number) => number) | null) {
  const s = b.scale, v = b.speed / s, w = smooth(0.08, 0.75, v), run = smooth(2.3, 3.9, v), fast = smooth(4.2, 7.5, v), haste = smooth(2.4, 5.8, v), T = Math.PI * 2, ph = b.phase, tt = t + b.seed * 40, sit = b.sit, blend = smooth(0, 1, b.mix), phone = (b.gesture === 'phone' ? blend : 0) + (b.was === 'phone' ? 1 - blend : 0)
  const L = stride(v), duty = lerp(lerp(0.62, 0.39, run), 0.27, fast), S = L * duty
  // ---- hips: an inverted pendulum when walking, a spring when running
  const reach = Math.sqrt(Math.max(0.2, 0.84 ** 2 - (S * 0.5 - 0.125) ** 2)) + 0.088, dip = Math.max(0, 0.912 - reach), side = b.seed > 0.5 ? 1 : -1, rest1 = 0.5 + 0.5 * Math.sin(tt * 0.23)
  const hWalk = 0.912 - dip * (0.5 + 0.5 * Math.cos(2 * T * ph)), hRun = 0.872 - fast * 0.02 - 0.034 * Math.cos(2 * T * (ph - duty / 2)), hStand = 0.9165 - 0.005 * rest1
  const hipY = lerp(lerp(hStand, lerp(hWalk, hRun, run), w), 0.535, sit)
  const sway = lerp(side * 0.026 * (rest1 - 0.3), 0.020 * Math.cos(T * (ph - 0.3)) * (1 - run * 0.5), w) * (1 - sit)
  const pYaw = w * (0.10 + 0.05 * run) * -Math.cos(T * ph), pRoll = lerp(-side * 0.045 * (rest1 - 0.3), 0.035 * Math.cos(T * (ph - 0.3)), w) * (1 - sit), lean = lerp(0.0, lerp(0.045, 0.17, haste) + fast * 0.08, w) + b.lean
  pPel[0] = sway; pPel[1] = hipY + 0.04; pPel[2] = lerp(-0.012, 0.0, w) - sit * 0.03
  turnYXZ(pYaw, lean * 0.45 - sit * 0.10, pRoll + b.turn * 0.5, mPel)
  at(mPel, REST.chest, REST.pelvis, pPel, pChest)
  const breath = Math.sin(tt * 1.5) * 0.010 * (1 - w)
  turnYXZ(-pYaw * 1.15 + b.lookYaw * 0.18, lean + breath + sit * 0.05 + phone * 0.05, -pRoll * 0.9 + b.turn, mChest)
  at(mChest, REST.head, REST.chest, pChest, pHead)
  turnYXZ(b.lookYaw, lean * 0.25 - b.lookPitch + phone * 0.42 + breath + 0.02 * Math.cos(2 * T * ph) * w * (1 - run), b.turn * 0.35, mHead)

  // ---- to the world: x mirrors nothing, forward (+z) turns to the heading
  const cy = -Math.cos(b.yaw), sy = Math.sin(b.yaw), X0 = b.x, Y0 = b.h, Z0 = -b.y
  const put = (bone: number, m: M, p: Float64Array, r: ArrayLike<number>, k = 1) => {
    let q = o + bone * 12
    const tx = p[0] - (m[0] * r[0] + m[1] * r[1] + m[2] * r[2]) * k, ty = p[1] - (m[3] * r[0] + m[4] * r[1] + m[5] * r[2]) * k, tz = p[2] - (m[6] * r[0] + m[7] * r[1] + m[8] * r[2]) * k, S1 = s * k
    out[q++] = (cy * m[0] + sy * m[6]) * S1; out[q++] = (cy * m[1] + sy * m[7]) * S1; out[q++] = (cy * m[2] + sy * m[8]) * S1; out[q++] = (cy * tx + sy * tz) * s + X0
    out[q++] = m[3] * S1; out[q++] = m[4] * S1; out[q++] = m[5] * S1; out[q++] = ty * s + Y0
    out[q++] = (-sy * m[0] + cy * m[6]) * S1; out[q++] = (-sy * m[1] + cy * m[7]) * S1; out[q++] = (-sy * m[2] + cy * m[8]) * S1; out[q] = (-sy * tx + cy * tz) * s + Z0
  }
  put(B.pelvis, mPel, pPel, REST.pelvis); put(B.chest, mChest, pChest, REST.chest); put(B.head, mHead, pHead, REST.head, b.head)

  // ---- legs
  for (const d of [1, -1]) {
    let u = (ph + (d > 0 ? 0 : 0.5)) % 1, z: number, y = 0, p: number
    if (u < duty) { u /= duty; z = S * (0.5 - u) - 0.125 * (1 - run * 0.4); p = lerp(-0.30, -0.10, run) * (1 - smooth(0, 0.20, u)) + smooth(0.52, 1, u) * lerp(0.78, 0.95, run) }
    else { u = (u - duty) / (1 - duty); const e = u * u * (3 - 2 * u); z = S * (e - 0.5) - 0.125 * (1 - run * 0.4); y = lerp(0.055, 0.12 + haste * 0.10 + fast * 0.11, run) * Math.sin(Math.PI * u ** 0.72); p = lerp(lerp(0.78, 0.95 + haste * 0.35 * Math.sin(Math.PI * Math.min(1, u * 1.6)), run), lerp(-0.30, -0.10, run), smooth(0.05, 0.78, u)) }
    const out1 = lerp(0.10, 0.10 - run * 0.035, w), free = d === side ? 0 : 1
    let fx = d * lerp(0.095 + 0.022 * free, 0.088 - run * 0.03, w), fz = lerp(free * 0.045, z, w), fy = y * w; p *= w
    if (sit) { fx = lerp(fx, d * 0.105, sit); fz = lerp(fz, 0.40 + (d > 0 ? 0.05 : -0.05) * side, sit); fy *= 1 - sit }
    if (ground && !sit) { const gx = X0 + (cy * fx + sy * fz) * s, gz = Z0 + (-sy * fx + cy * fz) * s; fy += clamp((ground(gx, -gz) - Y0) / s, -0.22, 0.22) }
    // roll over the heel, then over the ball of the foot
    const piv = p > 0 ? 0.125 : -0.05, c = Math.cos(p), n = Math.sin(p), az = piv + (0.08 * n - piv * c), ay = 0.08 * c + piv * n
    foot[0] = fx + d * out1 * 0.3 * az; foot[1] = fy + ay; foot[2] = fz + az
    rest[0] = d * REST.hip[0]; rest[1] = REST.hip[1]; rest[2] = 0; at(mPel, rest, REST.pelvis, pPel, pHip)
    let dx = foot[0] - pHip[0], dy = foot[1] - pHip[1], dz = foot[2] - pHip[2], l = Math.hypot(dx, dy, dz); const max = (THIGH + SHIN) * 0.998
    if (l > max) { const k = max / l; dx *= k; dy *= k; dz *= k; l = max; foot[0] = pHip[0] + dx; foot[1] = pHip[1] + dy; foot[2] = pHip[2] + dz }
    // the knee lies in the plane of the leg, always bending forwards
    const a = (THIGH * THIGH - SHIN * SHIN + l * l) / (2 * l), h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a)), ux = dx / l, uy = dy / l, uz = dz / l
    let kx = d * 0.10 + sit * d * 0.05, ky = 0, kz = 1; const dot = kx * ux + ky * uy + kz * uz; kx -= dot * ux; ky -= dot * uy; kz -= dot * uz; const kl = Math.hypot(kx, ky, kz) || 1
    pKnee[0] = pHip[0] + ux * a + kx / kl * h; pKnee[1] = pHip[1] + uy * a + ky / kl * h; pKnee[2] = pHip[2] + uz * a + kz / kl * h
    bone(pHip, pKnee, d * 0.08, mLeg); put(d > 0 ? B.thighL : B.thighR, mLeg, pHip, rest)
    rest[1] = REST.knee[1]; bone(pKnee, foot, d * 0.08, mLeg); put(d > 0 ? B.shinL : B.shinR, mLeg, pKnee, rest)
    rest[1] = REST.ankle[1]; pAnk.set(foot); mul(ry(d * out1, t1), rx(p, t2), mFoot); put(d > 0 ? B.footL : B.footR, mFoot, pAnk, rest)
  }
  // ---- arms
  for (const d of [1, -1]) {
    const c = Math.cos(T * (ph - (d > 0 ? 0.5 : 0))), amp = lerp(0.16 + 0.17 * Math.min(1.5, v), 0.62 + fast * 0.35, haste)
    let sw = (c * amp + haste * -0.10) * w + 0.03, ot = lerp(0.075 + 0.02 * Math.sin(tt * 0.4 + d), 0.09 + haste * 0.08 + 0.055 * Math.max(0, -c), w), tw = lerp(0.12, 0.25 + haste * 0.25, w), fl = lerp(0.16, lerp(0.24 + 0.16 * c, 1.45 + 0.22 * c, haste), w)
    const s0 = sw, o0 = ot, t0 = tw, f0 = fl
    // from one gesture to the next in a single movement, never a jump
    for (const [ges, k0] of blend < 1 ? [[b.was, 1 - blend], [b.gesture, blend]] as const : [[b.gesture, 1]] as const) {
      const g = G[ges][d > 0 ? 0 : 1]; if (ges === b.was && blend < 1) { sw = ot = tw = fl = 0 }
      let a = s0, c1 = o0, e = t0, f = f0
      if (g && (g[0] || g[1] || g[3])) {
        const q = tt * (1.9 + b.seed) + d, wave = (ges === 'talk' ? (d > 0 ? 0.55 : 1) : 0) * (0.5 + 0.5 * Math.sin(tt * 0.31 + d)), k = ges === 'cup' && d < 0 ? smooth(0.86, 0.96, Math.sin(tt * 0.27)) : 0
        a = g[0] + s0 * (ges === 'pocket' ? 0.18 : 0.06) + wave * 0.16 * Math.sin(q * 1.3) + k * 0.22; c1 = g[1] + wave * 0.12 * Math.sin(q * 0.9 + 1); e = g[2] - wave * 0.35 * (0.5 + 0.5 * Math.sin(q * 1.1)); f = g[3] + wave * 0.30 * Math.sin(q * 1.7) + k * 0.95
        if (ges === 'chat') f += 0.34 * Math.sin(tt * 4.2)
        if (ges === 'wave') f += 0.35 * Math.sin(tt * 9)
        if (ges === 'point') a += b.lookPitch
      }
      if (blend < 1) { sw += a * k0; ot += c1 * k0; tw += e * k0; fl += f * k0 } else { sw = a; ot = c1; tw = e; fl = f }
    }
    rest[0] = d * REST.shoulder[0]; rest[1] = REST.shoulder[1]; rest[2] = REST.shoulder[2]; at(mChest, rest, REST.chest, pChest, pSh)
    mul(mChest, rz(d * ot, t1), t4); mul(t4, rx(-sw, t1), mA); mul(mA, ry(-d * tw, t1), t4); const down = rz(-d * ARM, t2)
    mul(t4, down, mArm); put(d > 0 ? B.armL : B.armR, mArm, pSh, rest)
    pEl[0] = pSh[0] - t4[1] * UPPER; pEl[1] = pSh[1] - t4[4] * UPPER; pEl[2] = pSh[2] - t4[7] * UPPER
    rest[0] = d * REST.elbow[0]; rest[1] = REST.elbow[1]; rest[2] = REST.elbow[2]; mul(mul(t4, rx(-fl, t1), mA), down, mFore); put(d > 0 ? B.foreL : B.foreR, mFore, pEl, rest)
  }
}
/** Rotation that lays a leg bone from a to b while its side stays level, so it also works lying flat on a chair. */
function bone(a: Float64Array, b: Float64Array, toe: number, o: M) {
  let yx = a[0] - b[0], yy = a[1] - b[1], yz = a[2] - b[2]; const l = Math.hypot(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l
  let xx = Math.cos(toe), xy = 0, xz = -Math.sin(toe); const k = xx * yx + xz * yz; xx -= k * yx; xy -= k * yy; xz -= k * yz; const m = Math.hypot(xx, xy, xz) || 1; xx /= m; xy /= m; xz /= m
  o[0] = xx; o[3] = xy; o[6] = xz; o[1] = yx; o[4] = yy; o[7] = yz; o[2] = xy * yz - xz * yy; o[5] = xz * yx - xx * yz; o[8] = xx * yy - xy * yx
}
