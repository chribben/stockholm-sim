// Time of day → sun position over Stockholm and a hand-tuned light palette.
import * as THREE from 'three'
import { clamp, lerp } from '../core/data'
import { XMAS } from '../core/season'

const LAT = 59.325 * Math.PI / 180
/** The days before Christmas, when the sun only just clears the roofs, or a clear late-August day with real night by ten o'clock. */
const DECL0 = (XMAS ? -23.4 : 10.2) * Math.PI / 180
/** When the sun stands highest, on the clock. In summer time it is about 48 minutes late, in winter time 13 minutes early. */
const NOON0 = XMAS ? 11.78 : 12.81

/** How a day in another time looks: how high the sun gets, when it does so, and what the weather is like. */
export interface Mood { decl: number; noon: number; sun: number; grey: number; cover: number; fog: number; mist: number; tint?: string }
export function sunAt(hour: number, out = new THREE.Vector3(), DECL = DECL0, NOON = NOON0): THREE.Vector3 {
  const H = (hour - NOON) * 15 * Math.PI / 180
  const alt = Math.asin(Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(H))
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(DECL) * Math.cos(LAT)) // from south, positive west
  return out.set(-Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt))
}

interface Key { a: number; zen: string; hor: string; glow: string; sun: string; sunI: number; ambI: number; fog: number; mist: number; exp: number; lamp: number; cloud: string }
// a = sun altitude in degrees. Colours are display-referred and converted to linear below.
const KEYS: Key[] = [
  { a: -20, zen: '#0b1630', hor: '#1d2c4c', glow: '#152441', sun: '#8fa6d8', sunI: 0, ambI: 0.34, fog: 0.0011, mist: 0.55, exp: 1.9, lamp: 1, cloud: '#16223a' },
  { a: -10, zen: '#122450', hor: '#304872', glow: '#3f4a6e', sun: '#8fa6d8', sunI: 0, ambI: 0.5, fog: 0.0012, mist: 0.6, exp: 1.72, lamp: 1, cloud: '#26365a' },
  { a: -5, zen: '#15305f', hor: '#5f7aa6', glow: '#d08a6a', sun: '#ff8a50', sunI: 0, ambI: 0.72, fog: 0.0013, mist: 0.65, exp: 1.34, lamp: 1, cloud: '#5a5f86' },
  { a: -1, zen: '#28508c', hor: '#a9a9bd', glow: '#ff9a5c', sun: '#ff7a3c', sunI: 0.05, ambI: 0.86, fog: 0.0014, mist: 0.8, exp: 1.2, lamp: 0.85, cloud: '#d98f86' },
  { a: 3, zen: '#3c6aa8', hor: '#e0c1a4', glow: '#ffb066', sun: '#ff9a55', sunI: 3.4, ambI: 0.92, fog: 0.0013, mist: 1.0, exp: 1.08, lamp: 0.35, cloud: '#ffc9a0' },
  { a: 9, zen: '#3f78bd', hor: '#dcd2c2', glow: '#ffd29a', sun: '#ffc182', sunI: 5.4, ambI: 0.95, fog: 0.0010, mist: 0.8, exp: 1.0, lamp: 0, cloud: '#ffe8cf' },
  { a: 20, zen: '#3a78c4', hor: '#c6d6e4', glow: '#fff0d6', sun: '#ffe2ba', sunI: 6.4, ambI: 1.0, fog: 0.0007, mist: 0.45, exp: 0.92, lamp: 0, cloud: '#ffffff' },
  { a: 50, zen: '#2f6fc2', hor: '#bcd3e8', glow: '#fff7ea', sun: '#fff0d8', sunI: 7.0, ambI: 1.05, fog: 0.0005, mist: 0.3, exp: 0.88, lamp: 0, cloud: '#ffffff' },
]
// low winter sun: paler blue overhead, rose along the horizon
const WINTER: Record<number, Partial<Key>> = {
  [-10]: { zen: '#13264f', hor: '#38507c', glow: '#54557c' }, [-5]: { zen: '#1a3768', hor: '#7288b0', glow: '#dc8c78' }, [-1]: { zen: '#345c96', hor: '#b7afc8', glow: '#ff9f7c' },
  3: { zen: '#4d78ad', hor: '#e2c8bc', glow: '#ffb588', sunI: 3.0, cloud: '#ffd3b8' }, 9: { zen: '#5a8cc2', hor: '#ddd8d6', glow: '#ffd7aa', sunI: 4.6 },
}
if (XMAS) for (const k of KEYS) Object.assign(k, WINTER[k.a])
const lin = (h: string) => new THREE.Color(h)     // three converts sRGB hex to linear working space
const K = KEYS.map(k => ({ ...k, zenC: lin(k.zen), horC: lin(k.hor), glowC: lin(k.glow), sunC: lin(k.sun), cloudC: lin(k.cloud) }))

export class Atmosphere {
  hour = XMAS ? 15.4 : 9
  sun = new THREE.Vector3()
  zenith = new THREE.Color(); horizon = new THREE.Color(); glow = new THREE.Color(); sunColor = new THREE.Color(); cloud = new THREE.Color()
  sunI = 0; ambient = 1; fog = 0; mist = 0; exposure = 1; lamp = 0; altitude = 0; cover = 0
  /** The weather of another time, or null for today's. */
  mood: Mood | null = null
  constructor() { this.set(this.hour) }
  set(hour: number) {
    this.hour = ((hour % 24) + 24) % 24
    const w = this.mood; sunAt(this.hour, this.sun, w ? w.decl * Math.PI / 180 : undefined, w?.noon)
    const a = this.altitude = Math.asin(this.sun.y) * 180 / Math.PI
    let i = 0; while (i < K.length - 2 && a > K[i + 1].a) i++
    const p = K[i], q = K[i + 1], t = clamp((a - p.a) / (q.a - p.a))
    this.zenith.lerpColors(p.zenC, q.zenC, t); this.horizon.lerpColors(p.horC, q.horC, t); this.glow.lerpColors(p.glowC, q.glowC, t)
    this.sunColor.lerpColors(p.sunC, q.sunC, t); this.cloud.lerpColors(p.cloudC, q.cloudC, t)
    this.sunI = a < -2.5 ? 0 : lerp(p.sunI, q.sunI, t) * Math.min(1, (a + 2.5) / 1.5); this.ambient = lerp(p.ambI, q.ambI, t); this.fog = lerp(p.fog, q.fog, t); this.mist = lerp(p.mist, q.mist, t)
    this.exposure = lerp(p.exp, q.exp, t); this.lamp = lerp(p.lamp, q.lamp, t); this.cover = 0
    if (w) {
      // clouds take the colour out of the sky and spread the sunlight all over it
      const grey = (c: THREE.Color, k: number) => { const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722, g = new THREE.Color(l, l, l).multiply(new THREE.Color(w.tint ?? '#eef1f6')); c.lerp(g.multiplyScalar(k), w.grey) }
      grey(this.zenith, 1.7); grey(this.horizon, 1.0); grey(this.glow, 0.95); grey(this.cloud, 0.82); this.sunI *= w.sun; this.fog *= w.fog; this.mist *= w.mist; this.lamp = 0; this.cover = w.cover
    }
  }
  get label(): string {
    const a = this.altitude, NOON = NOON0, am = this.hour < NOON
    if (XMAS && Math.abs(this.hour - NOON) < 0.8) return 'Midday'
    if (a < -8) return XMAS && this.hour > 15 && this.hour < 22 ? 'Evening' : XMAS && this.hour > 5.5 && am ? 'Morning' : 'Night'
    if (a < -3.5) return 'Blue hour'
    if (a < 1) return am ? 'Dawn' : 'Dusk'
    if (a < 11) return am ? 'Early light' : 'Golden hour'
    return am ? 'Morning' : this.hour < 14 ? 'Midday' : 'Afternoon'
  }
}
