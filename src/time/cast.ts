// Who is there in each moment of the past, what they wear and what they do.
// Clothes follow what sources say about 1520 and the 1690s. The soldiers' gear in 1520 is an educated guess.
import type { Wear } from '../people/body'
import type { Gesture } from '../people/pose'
import { inCastle } from './castle1697'
import type { Moment } from './era'
import { BOOTHS, SQUARE } from './town1520'

type P2 = [number, number]
export interface Garb { man: boolean; wear: Wear[]; colours: string[]; old?: number; beard?: number; fat?: number; scale?: number; head?: number }
export interface Role extends Garb {
  x: number; y: number; to: P2; g: Gesture
  trade?: typeof BOOTHS[number][4]
  royal?: boolean
  /** In which acts they are there: 1 = the first, 2 = the second, 4 = the third, added up. */
  acts?: number
  /** People with the same number talk to each other. */
  group?: number; up?: number
  /** A way they keep walking, how fast, what they carry on the first leg only, and whom they walk beside. */
  path?: P2[]; pace?: number; load?: Wear; from?: number; beside?: boolean
}
export interface Cast { roles: Role[]; stroller: (r: () => number) => Garb; strollers: number; strollActs: number }

const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)]
const SKIN = ['#e6c1a8', '#dfb397', '#d6a686', '#e9c9b4', '#cf9f7f'], HAIR = ['#b39468', '#7d5632', '#5b3a21', '#3a2517', '#c6b08a', '#8a4526', '#9a9690'], LEATHER = ['#2a1b12', '#3c2718', '#4a3120', '#1d1612']
const WOOL = ['#7c6a52', '#5a4a39', '#8a7a62', '#6b2f24', '#7d3a28', '#8c6a34', '#5c6040', '#474f3c', '#4a3a30', '#96805a', '#39434a', '#6e5a48'], DEEP = ['#5c1a1a', '#2a221f', '#3a2a1c', '#33402f', '#6a2420', '#1f1c1c'], HOSE = ['#4a4038', '#2c2622', '#6a5b48', '#5a2620', '#3a3a34', '#8a7c64']
const seeded = (n: number) => { let s = n; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; let t = s; t ^= t >>> 15; t = Math.imul(t, 0x2c1b3c6d); t ^= t >>> 12; return (t >>> 0) / 4294967296 } }

/** An ordinary person of 1520. */
function common(r: () => number, man = r() < 0.55): Garb {
  const old = r() ** 2 * 0.8, hair = pick(r, HAIR), skin = pick(r, SKIN), wool = pick(r, WOOL)
  if (!man) return { man, old, fat: r() * 0.8 - 0.3, wear: ['woman', 'hands', 'bun', 'veil', 'kirtle', 'slim', 'sneaker', ...(r() < 0.62 ? ['apron'] : []) as Wear[]], colours: [skin, hair, wool, pick(r, HOSE), pick(r, LEATHER), pick(r, DEEP), '#6b4a2c'] }
  const t = r(), hat: Wear[] = t < 0.40 ? ['barett', 'bob'] : t < 0.70 ? ['hood'] : ['bob']
  return { man, old, beard: r() < 0.6 ? 0.2 + r() * 0.8 : 0.05, fat: r() * 0.9 - 0.4, wear: ['man', 'hands', 'cotte', 'slim', 'sneaker', ...hat], colours: [skin, hair, wool, pick(r, HOSE), pick(r, LEATHER), pick(r, t < 0.70 && t > 0.40 ? WOOL : DEEP), '#6b4a2c'] }
}
/** A merchant or councillor in a gown lined with fur. */
const rich = (r: () => number, c = pick(r, DEEP), fur = pick(r, ['#5b3f28', '#2e2018', '#8a6a48', '#b9a88c'])): Garb => ({ man: true, old: 0.3 + r() * 0.6, beard: r() < 0.7 ? 0.9 : 0.1, fat: 0.2 + r() * 0.7, scale: 1.0, wear: ['man', 'hands', 'robe', 'bob', 'barett', 'slim', 'sneaker'], colours: [pick(r, SKIN), pick(r, HAIR), c, '#231d1b', '#17120f', fur, '#6b4a2c'] })
const soldier = (r: () => number, pole = true): Garb => ({ man: true, old: r() * 0.4, beard: r(), fat: 0.1, scale: 1.0 + r() * 0.05, wear: ['man', 'hands', 'cotte', 'breast', 'kettle', 'slim', 'boot', 'crop', ...(pole ? ['halberd'] : []) as Wear[]], colours: [pick(r, SKIN), pick(r, HAIR), pick(r, ['#7a2320', '#6e2a22', '#5a4a34', '#8a7038']), pick(r, ['#6a2420', '#3a342c', '#8a7038']), '#1d1510', '#2a1d14', '#6a4c30'] })
const child = (g: Garb, scale: number): Garb => ({ ...g, old: 0, beard: -1, fat: 0.2, scale, head: 1.2, wear: g.wear.map((w): Wear => w === 'man' ? 'woman' : w).filter(w => w !== 'veil' && w !== 'apron' && w !== 'barett' && w !== 'bun').concat(g.wear.includes('veil') ? ['long'] : g.wear.includes('barett') ? [] : []) })

function crowd1520(): Cast {
  const r = seeded(1520), roles: Role[] = [], add = (x: number, y: number, to: P2, g: Gesture, w: Garb, o: Partial<Role> = {}) => roles.push({ x, y, to, g, ...w, acts: 1, ...o }); let group = 0
  const chat = (x: number, y: number, who: Garb[], g: Gesture[] = ['none', 'cross', 'listen', 'none'], o: Partial<Role> = {}) => { group++; const a0 = r() * 6.28, R = 0.55 + who.length * 0.11; who.forEach((w, i) => { const a = a0 + i / who.length * 6.283; add(x + Math.sin(a) * R, y + Math.cos(a) * R, [x, y], w.wear.includes('halberd') ? 'guard' : g[i % g.length], w, { group, ...o }) }) }
  for (const [i, [x, y, yaw]] of BOOTHS.entries()) { const fx = Math.sin(yaw), fy = Math.cos(yaw), at = (f: number, u: number): P2 => [x + fx * f + fy * u, y + fy * f - fx * u]; group++; const s = common(r, i % 2 === 0); add(...at(-0.42, 0.1), at(3, 0), 'none', { ...s, wear: s.man ? s.wear : [...s.wear.filter(w => w !== 'apron'), 'apron'] }, { group, trade: BOOTHS[i][4] }); for (let q = 0; q < [2, 2, 1, 2, 1, 1][i]; q++) add(...at(1.42, (q - 0.5) * 0.95), at(0, 0), q ? 'listen' : 'none', q && i === 1 ? rich(r) : common(r, q ? undefined : false), { group }) }
  const mug = (g: Garb): Garb => ({ ...g, wear: [...g.wear, 'cup'] })
  chat(17.6, 1.4, [rich(r, '#5c1a1a', '#8a6a48'), rich(r, '#1f1c1c', '#5b3f28'), rich(r, '#33402f', '#b9a88c')], ['cross', 'listen', 'none']); chat(2.2, -5.4, [common(r, true), common(r, true), rich(r), common(r, false)]); chat(-8.4, -3.4, [common(r, true), common(r, true), common(r, true)]); chat(-12.0, 13.0, [mug(common(r, true)), mug(common(r, true)), mug(common(r, true))], ['cup']); chat(13.4, -12.2, [common(r, false), common(r, false)], ['cross', 'listen'])
  { const [x, y] = SQUARE.well, w = common(r, false); add(x - 0.6, y - 1.62, [x, y], 'lap', w, { group: ++group }); add(x - 1.75, y - 1.35, [x, y], 'none', { ...common(r, false), wear: ['woman', 'hands', 'bun', 'veil', 'kirtle', 'slim', 'sneaker', 'bucket'] }, { group }); add(x + 0.6, y - 1.9, [x - 0.4, y - 1.4], 'cross', common(r, false), { group }) }
  // two black friars, who gave Svartmangatan its name
  { const f = (): Garb => ({ man: true, old: 0.5, beard: 0.05, fat: 0.3, wear: ['man', 'hands', 'kirtle', 'hood', 'slim', 'sneaker'], colours: ['#e2bda4', '#5b3a21', '#c9c1ae', '#c9c1ae', '#2a1b12', '#191718', '#6b4a2c'] }); add(24.0, -8.4, [20, -2], 'none', f(), { path: [[24, -8.4], [21.6, 0.5], [18.6, 8.6], [21.6, 0.5]], pace: 0.95 }); add(24.6, -8.9, [20, -2], 'none', f(), { beside: true }) }
  // children after each other through the crowd
  { const way: P2[] = [[13.6, -2.4], [15.0, 6.6], [8.6, 8.4], [4.6, 5.0], [5.2, -1.2], [9.2, -4.4]]; [0.66, 0.60, 0.70].forEach((s, i) => add(way[i][0], way[i][1], way[i + 1], 'none', child(common(r, i !== 1), s), { path: way, pace: 2.7 + i * 0.16, from: i })) }
  // the king's soldiers
  const G = (x: number, y: number, to: P2, o: Partial<Role> = {}) => add(x, y, to, 'guard', soldier(r), { acts: 3, ...o }); G(-4.1, 14.9, [-2, 0]); G(4.6, 17.2, [6, 0]); chat(-6.6, 0.4, [soldier(r), soldier(r, false)], ['listen', 'cross'])
  { const way: P2[] = [[20, -9.6], [23.4, 4.6], [15.6, 12.6], [5.4, 11.8], [-7.6, 8.4], [-11.4, -2.4], [-3.6, -8.6], [10, -11.4]]; add(way[2][0], way[2][1], way[3], 'guard', soldier(r), { path: way, pace: 1.12, from: 2, acts: 3 }); add(way[2][0] + 0.8, way[2][1], way[3], 'guard', soldier(r), { beside: true, acts: 3 }) }
  // the eighth of November: nobody but the king's men
  for (let i = 0; i < 8; i++) { const s = 1.5 + i * 4.1; if (i === 3 || i === 4) continue; G(-18.4 + 0.976 * s + 0.2176 * 4.6, 14.1 + 0.2176 * s - 0.976 * 4.6, [-18.4 + 0.976 * s + 3, -20], { acts: 2 }) } for (const [x, y, tx, ty] of [[-16.6, -1.0, 0, 0], [-15.8, -2.6, 0, 0], [29.6, 11.6, 10, 2], [30.0, 10.0, 10, 2], [18.4, -14.6, 8, 0], [16.8, -15.0, 8, 0], [5.0, -10.4, 5, 5], [21.6, 17.6, 8, 0]] as number[][]) G(x, y, [tx, ty], { acts: 2 })
  add(-1.6, 13.4, [4, -8], 'talk', rich(r, '#6a2420', '#2e2018'), { acts: 2 }); add(0.0, 13.7, [4, -8], 'none', soldier(r, false), { acts: 2 })
  return { roles, stroller: q => q() < 0.10 ? rich(q) : common(q), strollers: 44, strollActs: 1 }
}

const COATS = ['#5a4a3a', '#6b5a44', '#4a4a44', '#5c2a22', '#3d4636', '#7a6a50', '#33302c', '#4f3a2a'], FULL = ['#6b2f24', '#7c6a52', '#5c6040', '#8c6a34', '#54443a', '#8a7a62', '#4a3a40', '#39434a'], WIG = ['#5a3c24', '#3a2517', '#8a6a44', '#a58a60', '#2a1c14']
/** An ordinary person of the 1690s. */
function townsman(r: () => number, man = r() < 0.6): Garb {
  const old = r() ** 2 * 0.8, skin = pick(r, SKIN)
  if (!man) return { man, old, fat: r() * 0.8 - 0.3, wear: ['woman', 'hands', 'bun', ...(r() < 0.75 ? ['veil'] : []) as Wear[], 'mantua', 'slim', 'sneaker', ...(r() < 0.7 ? ['apron'] : []) as Wear[]], colours: [skin, pick(r, HAIR), pick(r, FULL), '#8a7c64', '#2a1b12', pick(r, DEEP), '#6b4a2c'] }
  const t = r(), fine = t < 0.35; return { man, old, beard: 0.06, fat: r() * 0.9 - 0.3, wear: ['man', 'hands', 'justau', 'cravat', 'slim', 'sneaker', ...(fine ? ['wig'] : ['bob']) as Wear[], ...(t < 0.8 ? ['tricorne'] : []) as Wear[]], colours: [skin, fine ? pick(r, WIG) : pick(r, HAIR), pick(r, COATS), pick(r, ['#8a8272', '#a89c84', '#5a5246', '#6a2a24']), '#1d1612', pick(r, ['#5a4a3a', '#6b2f24', '#8c6a34', '#2a2622']), '#6b4a2c'] }
}
const guard = (r: () => number): Garb => ({ man: true, old: 0.1, beard: 0.05, fat: 0, scale: 1.03, wear: ['man', 'hands', 'justau', 'cravat', 'slim', 'boot', 'bob', 'tricorne', 'halberd'], colours: [pick(r, SKIN), pick(r, HAIR), '#24344f', '#b8963c', '#15110f', '#b8963c', '#5a4129'] })

function crowd1697(): Cast {
  const r = seeded(1697), roles: Role[] = [], C = inCastle, add = (p: P2, to: P2, g: Gesture, w: Garb, o: Partial<Role> = {}) => roles.push({ x: p[0], y: p[1], to, g, ...w, ...o }), sky = C(20, 10); let group = 0
  const chat = (p: P2, who: Garb[], acts: number) => { group++; const a0 = r() * 6.28, R = 0.55 + who.length * 0.11; who.forEach((w, i) => { const a = a0 + i / who.length * 6.283; add([p[0] + Math.sin(a) * R, p[1] + Math.cos(a) * R], p, (['none', 'cross', 'listen', 'none'] as Gesture[])[i % 4], w, { group, acts }) }) }
  chat(C(12, -38), [townsman(r, true), townsman(r, true), townsman(r, false)], 1); chat(C(40, -27), [townsman(r, true), townsman(r, true)], 1); chat(C(52, -39), [townsman(r, false), townsman(r, false), townsman(r, true)], 1); chat(C(18.5, -40.5), [townsman(r, true), townsman(r, false)], 1)
  for (const u of [22.4, 29.6]) add(C(u, -18.6), C(u, -40), 'guard', guard(r), { acts: 7 })
  // onlookers, who come running as soon as smoke is seen
  for (let i = 0; i < 30; i++) { const u = 5 + (i % 15) * 4.0 + r() * 2.4, v = -39 - Math.floor(i / 15) * 2.6 - r() * 2.2 + Math.abs((i % 15) - 7) * 0.45; if (Math.hypot(u - 29, v + 43.5) < 3.4) continue; add(C(u, v), C(18 + u * 0.2, 4), pick(r, ['none', 'gasp', 'cross', 'none', 'gasp', 'listen']), townsman(r), { acts: 6, up: 0.30 + r() * 0.12 }) }
  // books carried out, and carried again
  for (let i = 0; i < 9; i++) { const o = (i % 3 - 1) * 1.1, way: P2[] = [C(25.4 + o * 0.6, -18.4), C(28 + o, -24), C(33.5 + o * 1.4, -30.4 + (i % 2)), C(27.2 + o, -25)]; add(way[i % 4], way[(i + 1) % 4], 'carry', townsman(r, i % 4 !== 3), { path: way, pace: 2.5 + r() * 1.0, from: i % 4, load: 'armful', acts: 6 }) }
  // a chain of buckets, for as long as there is hope
  for (let i = 0; i < 11; i++) { const p = C(66 - i * 3.0, -22.5 - i * 0.35 - (i % 2) * 0.5), q = C(63 - i * 3.0, -22.9 - i * 0.35); add(p, q, 'none', { ...townsman(r, i % 3 !== 0), }, { acts: 6, load: 'bucket', path: [p, C(64.4 - i * 3.0, -22.7 - i * 0.35)], pace: 1.5 + r() * 0.4 }) }
  // the royal family, in black for the king who had died a month before
  const black = (man: boolean, scale: number, old: number, x: Partial<Garb> = {}): Garb => ({ man, old, scale, beard: man && old > 0.1 ? 0.05 : -1, fat: man ? 0 : old, wear: man ? ['man', 'hands', 'justau', 'cravat', 'slim', 'sneaker', 'wig'] : ['woman', 'hands', 'bun', 'veil', 'mantua', 'slim', 'sneaker'], colours: ['#e8c8b2', man ? '#6a4a2c' : '#9a9690', '#121113', '#17161a', '#0f0e0e', '#1b1a1c', '#6b4a2c'], ...x })
  const f = C(55, -33.5); group++; add(f, sky, 'cross', black(false, 0.96, 0.85), { royal: true, acts: 6, up: 0.3 }); add([f[0] + 1.0, f[1] + 0.5], sky, 'none', black(true, 0.94, 0), { royal: true, acts: 6, up: 0.34 }); add([f[0] - 0.9, f[1] - 0.5], sky, 'none', { ...black(false, 0.95, 0), wear: ['woman', 'hands', 'bun', 'mantua', 'slim', 'sneaker'], colours: ['#e8c8b2', '#8a6a44', '#121113', '#17161a', '#0f0e0e', '#1b1a1c', '#6b4a2c'] }, { royal: true, acts: 6, up: 0.3 }); add([f[0] - 1.5, f[1] + 0.3], sky, 'none', { ...black(false, 0.76, 0), head: 1.13, wear: ['woman', 'hands', 'long', 'mantua', 'slim', 'sneaker'], colours: ['#e8c8b2', '#a5835a', '#121113', '#17161a', '#0f0e0e', '#1b1a1c', '#6b4a2c'] }, { royal: true, acts: 6, up: 0.36 })
  for (const [a, b] of [[2.6, 0.2], [-2.8, -0.6], [0.2, -2.0], [1.4, -1.7]]) add([f[0] + a, f[1] + b], sky, a > 2 || a < -2 ? 'guard' : 'none', a > 2 || a < -2 ? guard(r) : black(true, 1.0, 0.4), { acts: 6, up: a > 2 || a < -2 ? 0 : 0.3 })
  return { roles, stroller: q => townsman(q), strollers: 26, strollActs: 7 }
}
export const CASTS: Record<Moment, () => Cast> = { '1520': crowd1520, '1697': crowd1697 }
