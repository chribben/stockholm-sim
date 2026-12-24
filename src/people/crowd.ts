// The life of the town: people strolling through the lanes, couples, conversations on the squares, café guests and a guided tour.
// Walkers follow the mapped streets, step aside for each other and for you, and only appear or leave where you cannot see it.
import * as THREE from 'three'
import { clamp, smooth, type City } from '../core/data'
import { XMAS } from '../core/season'
import { type Plan, SD, SW } from '../world/christmas-plan'
import type { Seat } from '../world/landmarks'
import type { Cast, Garb, Role } from '../time/cast'
import type { Era } from '../time/era'
import type { Wear } from './body'
import { type Folk, type Look, ROWS } from './folk'
import { faceHeight } from './interaction'
import { type Body, type Gesture, stride } from './pose'
import type { GroundBird } from './pigeons'
import { lookAtStop, type Outing, PigeonChase, WalkingTour } from './square'

interface Edge { from: number; to: number; len: number; ux: number; uy: number; l: number; r: number; pop: number; back: Edge }
export interface Person {
  row: number; body: Body; look: Look; on: boolean; fade: number; rank: number; vx: number; vy: number; sitOn?: Seat
  edge?: Edge; next?: Edge; pace: number; side: number; lat: number; wait: number; until: number; stuck: number; lead?: Person; companion?: Person; slot: number
  ring?: Ring; own: Gesture; nod: number; veil: number; sing?: boolean; says?: boolean; shown?: Gesture; front?: [number, number]; hid: number
  goods?: number; trade?: Role['trade']; royal?: boolean; resumeYaw?: number
  outing?: Outing; met?: boolean; greeted?: boolean
  /** Only in the past: when they are there, how far up they look, and the way they keep walking. */
  acts?: number; up?: number; path?: [number, number][]; leg?: number; looks?: [Look, Look]
}
interface Ring { who: Person[]; speaker: number; until: number; tour?: boolean; stall?: boolean }
/** Everybody who lives in one time, and the streets they walk. */
interface Folkdom { people: Person[]; walkers: Person[]; rings: Ring[]; nodes: [number, number][]; out: Edge[][]; edges: Edge[]; strollActs: number }
export interface Eye { x: number; y: number; h: number; yaw: number; heading: number; pitch: number; speed: number; phase: number; lean: number; turning: number; first: boolean }

const STROLL = 120, SHARE: [RegExp, number][] = [[/Västerlånggatan/, 5], [/Stortorget/, 3.2], [/Österlånggatan|Stora Nygatan|Järntorget|Köpmangatan|Storkyrkobrinken|Köpmantorget/, 2.1], [/Slottsbacken|Lilla Nygatan|Svartmangatan|Skeppsbron|Prästgatan|Kåkbrinken|Tyska/, 1.5]]
const near2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) ** 2 + (ay - by) ** 2, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** How busy the streets are through the day. */
const busy = (h: number) => { const K = [[0, 0.16], [2, 0.05], [5, 0.05], [7, 0.30], [8.5, 0.72], [10.5, 1], [17, 1], [20, 0.78], [22, 0.46], [24, 0.18]]; for (let i = 1; i < K.length; i++) if (h <= K[i][0]) return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * (h - K[i - 1][0]) / (K[i][0] - K[i - 1][0]); return 0.16 }

/** Age, build and beard follow from a person's own number and the colour of their hair: grey hair makes an older face. */
const traits = (seed: number, man: number, hair: string) => {
  const h = (k: number) => { const v = Math.sin(seed * k + k) * 43758.5; return v - Math.floor(v) }, grey = hair === '#9a9690' || hair === '#cfcbc4', old = grey ? 0.65 + 0.35 * h(12.9) : h(78.2) ** 2 * 0.38, b = h(39.4)
  return { old, man, beard: man ? (b < 0.30 ? 0.05 : b < 0.72 ? 0.12 + h(5.7) * 0.40 : 0.85) : 0, fat: clamp((h(91.3) + h(17.1) + h(61.7)) / 1.5 - 1 + old * 0.25, -0.8, 1) * (man ? 1 : 0.85), bald: man && old > 0.35 && h(27.6) < 0.45 ? 1 : 0 }
}

export class Crowd {
  amount = 1; people: Person[] = []; private times = new Map<Era, Folkdom>(); private strollActs = 255; act = 0; private walkers: Person[] = []; private rings: Ring[] = []; private nodes: [number, number][] = []; private out: Edge[][] = []; private edges: Edge[] = []; private local: { e: Edge; w: number }[] = []; private localAt: [number, number] = [1e9, 0]; private total = 0
  /** How far away full and middle detail reach. Where many people stand close together it is less, so the picture stays fluent. */
  private fine = 3.2; private middle = 7.5; private dists: number[] = []
  private frustum = new THREE.Frustum(); private pv = new THREE.Matrix4(); private ball = new THREE.Sphere(new THREE.Vector3(), 1.15); private seed = 1207; private me: Person; private fresh = true; private hits: [number, number, number][] = []
  /** Footsteps near you: distance, stereo position, whose they are and which foot. */
  onStep: (d: number, pan: number, b: Body, left: boolean) => void = () => {}
  /** How much talking there is around you, 0 to 1. */
  chatter = 0
  private speaker: Person | null = null
  private speaking = 0
  private subtitleTime = 0
  private voiceLevel?: () => number | undefined
  private lips?: number
  private beforeTalk: Gesture = 'none'
  private modern = true
  private tour?: WalkingTour
  private families: PigeonChase[] = []
  private greeting?: { who: Person; left: number; prior: Gesture }

  /** Use the same clear sightlines and single focus as Talk. Familiar faces
   * greet you on returning, and the tomte welcomes first-time visitors too. */
  notice(p: Person | null) {
    if (!p || !this.modern || this.greeting || this.speaker || p.greeted) return
    if (!p.met && !p.look.wear.includes('tomte')) return
    if (p.body.speed > 2 || p.body.gesture === 'point') return
    p.greeted = true
    this.greeting = { who: p, left: 2.2, prior: p.body.gesture }
  }

  private greet(eye: Eye, dt: number) {
    const g = this.greeting
    if (!g) return
    const p = g.who, b = p.body
    const dx = eye.x - b.x, dy = eye.y - b.y, d = Math.hypot(dx, dy)
    if (!p.on || d > 6 || (g.left -= dt) <= 0) { this.greeting = undefined; return }
    g.prior = b.gesture
    const k = 1 - Math.exp(-dt * 10)
    const angle = wrap(b.yaw - Math.atan2(dx, dy))
    b.lookYaw += (clamp(angle, -1.1, 1.1) - b.lookYaw) * k
    const pitch = Math.atan2(eye.h + 1.65 - faceHeight(b), d)
    const busy = p.sing || p.look.wear.includes('cup') || p.look.wear.includes('phone')
    if (!busy && Math.abs(angle) < 1.65) b.gesture = 'wave'
    b.lookPitch += (pitch - 0.18 * Math.max(0, Math.sin(g.left * 6)) - b.lookPitch) * k
  }

  private endGreeting() {
    if (this.greeting) this.greeting.who.body.gesture = this.greeting.prior
    this.greeting = undefined
  }

  /** Keep their path and their place in the group while they speak to the player. */
  startTalk(p: Person) {
    this.endGreeting()
    this.speaker = p
    this.beforeTalk = p.body.gesture
    if (!p.edge && !p.lead && !p.path && !p.outing) p.resumeYaw ??= p.body.yaw
  }
  speak(text: string, voiceLevel?: () => number | undefined) {
    this.speaking = 0
    this.subtitleTime = clamp(text.length / 15, 1.5, 9)
    this.voiceLevel = voiceLevel
  }
  endTalk() {
    const p = this.speaker
    if (!p) return
    p.says = false
    this.voiceLevel = undefined
    this.lips = undefined
    this.speaking = 0
    this.subtitleTime = 0
    p.body.gesture = this.beforeTalk
    p.met = true
    p.greeted = true
    this.speaker = null
  }
  private facePlayer(p: Person, eye: Eye, dt: number, t: number) {
    const b = p.body, k = 1 - Math.exp(-dt * 7), dx = eye.x - b.x, dy = eye.y - b.y
    const yaw = Math.atan2(dx, dy), pitch = Math.atan2(eye.h + 1.65 - faceHeight(b), Math.hypot(dx, dy))
    if (!b.sit) b.yaw += wrap(yaw - b.yaw) * k
    // The head bone turns about local +Y, opposite a clockwise compass bearing.
    b.lookYaw += (clamp(wrap(b.yaw - yaw), -1.12, 1.12) - b.lookYaw) * k
    b.lookPitch += (clamp(pitch, -0.4, 0.45) + 0.035 * Math.sin(t * 4) - b.lookPitch) * k
    this.lips = this.voiceLevel?.()
    // Let gestures continue across the short gaps between syllables.
    this.speaking = (this.lips ?? 0) > 0.02 ? 0.3 : this.speaking - dt
    p.says = this.lips === undefined ? (this.subtitleTime -= dt) > 0 : this.speaking > 0
    if (b.sit && p.own === 'phone') b.gesture = 'lap'
    else if (!b.sit && !['guard', 'carry', 'cup', 'candle'].includes(p.own)) b.gesture = p.says ? 'talk' : 'listen'
  }

  constructor(private city: City, private folk: Folk, private resolve: (x: number, y: number) => [number, number], private clear: (a: number[], b: number[]) => boolean, seats: Seat[], private keep: [number, number][], private plan: Plan | null = null) {
    this.network(); this.me = this.person(0, 'none'); this.me.look = { old: 0.05, man: 0, beard: 0, fat: -0.1, bald: 0, wear: ['woman', 'hands', 'bob', XMAS ? 'santa' : 'beanie', 'raincoat', 'slim', 'boot'], colours: ['#dcae93', '#4a2c18', '#e8a20c', '#1d2738', '#2a201b', '#22466f', '#101114'].map(c => new THREE.Color(c)) }; this.me.body.seed = 0.31; this.me.body.head = 1; this.me.body.scale = 1; folk.dress(0, this.me.look)
    for (let i = 0; i < STROLL; i++) {
      const p = this.person(this.people.length, 'none'), prev = this.walkers[i - 1]; p.rank = i / STROLL
      // every fourth walker has company, sometimes a child
      if (prev && !prev.lead && this.rnd() < 0.36) { p.lead = prev; prev.companion = p; p.slot = this.rnd() < 0.5 ? 1 : -1; p.rank = prev.rank; if (this.rnd() < 0.24) this.child(p) }
      this.walkers.push(p)
    }
    this.places(seats); this.times.set('now', this.all())
  }
  private all(): Folkdom { return { people: this.people, walkers: this.walkers, rings: this.rings, nodes: this.nodes, out: this.out, edges: this.edges, strollActs: this.strollActs } }
  /** Peoples another time. The town and the walls of that time have to be in force while this runs. */
  addTime(era: Era, cast: Cast, mid: { x: number; y: number; r: number }) {
    const was = this.all(); Object.assign(this, { people: [this.me], walkers: [], rings: [], nodes: [], out: [], edges: [], strollActs: cast.strollActs }); this.network(mid)
    const groups = new Map<number, Ring>(); let last: Person | null = null
    for (const q of cast.roles) {
      const p = this.role(q, this.rnd); if (q.beside && last) { p.lead = last; last.companion = p; p.slot = 1; p.pace = last.pace } else if (!q.path) { const [x, y] = this.resolve(q.x, q.y), c = this.city.cell(q.x, q.y); if (Math.hypot(x - q.x, y - q.y) > 0.9 || this.city.roof[c] - this.city.terrain[c] >= 150) { this.people.pop(); continue } p.body.x = x; p.body.y = y }
      if (q.group) { let g = groups.get(q.group); if (!g) { groups.set(q.group, g = { who: [], speaker: 0, until: 0 }); this.rings.push(g) } g.who.push(p); p.ring = g } last = p
    }
    for (let i = 0; i < cast.strollers; i++) { const p = this.role({ ...cast.stroller(() => this.rnd()), acts: cast.strollActs, x: 0, y: 0, to: [0, 1], g: 'none' }, this.rnd), prev = this.walkers[i - 1]; p.rank = i / cast.strollers; if (prev && !prev.lead && this.rnd() < 0.34) { p.lead = prev; prev.companion = p; p.slot = this.rnd() < 0.5 ? 1 : -1; p.rank = prev.rank } this.walkers.push(p) }
    this.times.set(era, this.all()); Object.assign(this, was)
  }
  /** Lets the people of another time take over. */
  enter(era: Era, back = false) {
    this.endGreeting()
    this.modern = era === 'now'
    Object.assign(this, this.times.get(era)); this.act = 0; this.localAt = [1e9, 0]
    for (const p of this.people) { this.folk.dress(p.row, p.look); if (p.row && !back) { p.on = false; p.fade = 0; p.veil = 1; p.hid = 0 } } if (!back) this.reset()
  }
  /** Changes who is there from one picture to the next, behind a dark screen. */
  skip(act: number) { this.act = act; for (const p of this.people) if (p.row) { p.on = false; p.fade = 0 } this.fresh = true }
  private role(q: Role, rnd: () => number): Person {
    const r = () => rnd.call(this), g: Garb = q, look: Look = { old: g.old ?? 0.2, man: g.man ? 1 : 0, beard: g.beard ?? 0, fat: g.fat ?? 0, bald: 0, wear: g.wear.includes('veil') ? g.wear.filter(w => w !== 'bun') : g.wear, colours: g.colours.map(c => new THREE.Color(c)) }; if ((g.beard ?? 0) > 0.75) look.wear = [...look.wear, 'whiskers']
    const b: Body = { x: q.x, y: q.y, h: this.city.ground(q.x, q.y), yaw: Math.atan2(q.to[0] - q.x, q.to[1] - q.y), scale: g.scale ?? (g.man ? 0.96 + r() * 0.08 : 0.91 + r() * 0.07), head: g.head ?? 1, phase: r(), speed: 0, lean: 0, turn: 0, lookYaw: 0, lookPitch: 0, sit: 0, gesture: q.g, seed: r(), was: q.g, mix: 1, mouth: 0 }
    const p: Person = { row: this.people.length, body: b, look, on: false, fade: 0, rank: 0, vx: 0, vy: 0, pace: q.pace ?? 1.0 + r() * 0.4, side: r() * 2 - 1, lat: 0, wait: 0, until: 1e9, stuck: 0, slot: 0, own: q.g, nod: 0, veil: 1, hid: 0, trade: q.trade, royal: q.royal, acts: q.acts, up: q.up, path: q.path, leg: q.path ? ((q.from ?? 0) + 1) % q.path.length : 0 }
    if (q.load) { p.looks = [{ ...look, wear: [...look.wear, q.load] }, look]; p.look = p.looks[p.leg! > 0 && p.leg! <= q.path!.length / 2 ? 0 : 1] } this.people.push(p); return p
  }
  private rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; let t = this.seed; t ^= t >>> 15; t = Math.imul(t, 0x2c1b3c6d); t ^= t >>> 12; return (t >>> 0) / 4294967296 }
  private pick<T>(a: T[]) { return a[Math.floor(this.rnd() * a.length)] }

  // ---- who they are
  private person(row: number, own: Gesture): Person {
    const r = () => this.rnd(), wear: Wear[] = ['man', 'hands'], t = r(), top: Wear = XMAS ? (t < 0.14 ? 'jacket' : t < 0.55 ? 'coat' : t < 0.94 ? 'puffer' : 'raincoat') : t < 0.28 ? 'jacket' : t < 0.47 ? 'coat' : t < 0.62 ? 'puffer' : t < 0.82 ? 'sweater' : t < 0.94 ? 'dress' : 'raincoat'
    const hair = this.pick<Wear>(top === 'dress' ? ['bob', 'long', 'bun', 'long', 'bob'] : ['short', 'short', 'crop', 'bob', 'long', 'bun', 'short', 'bob']), hat = r(), man = hair === 'short' || hair === 'crop' ? 1 : 0; if (!man) wear[0] = 'woman'; wear.push(top, hair, top === 'dress' || r() < 0.45 ? 'slim' : 'trousers', r() < (top === 'dress' ? 0.6 : XMAS ? 0.8 : 0.3) ? 'boot' : 'sneaker')
    if (hair !== 'bun') { if (XMAS && hat > 0.93) wear.push('santa'); else if (hat < (XMAS ? 0.58 : 0.15)) wear.push('beanie'); else if (hat < (XMAS ? 0.62 : 0.22) && hair !== 'long') wear.push('cap') }
    if (wear.includes('beanie') || wear.includes('cap') || wear.includes('santa')) { const i = wear.indexOf('short'); if (i > 0) wear[i] = 'crop' }
    const x = r(); if (top !== 'raincoat') { if (x < (XMAS ? 0.10 : 0.17)) wear.push('pack'); else if (x < (XMAS ? 0.20 : 0.31) && top !== 'puffer') wear.push('bag'); else if (x < (XMAS ? 0.85 : 0.46) && hair !== 'long') wear.push('scarf') } if (own === 'photo' || own === 'phone') wear.push('phone'); if (own === 'cup') wear.push('cup')
    const skin = this.pick(['#eac8b2', '#e3b9a0', '#d9ab90', '#eccfbd', '#cda082', '#a87a5c', '#835a42', '#654636', '#dfb69f']), dark = /^#[568a]/.test(skin) && skin !== '#f2d0b8'
    const hairC = dark ? this.pick(['#120d0b', '#1c1310', '#2a1b14']) : this.pick(['#b39468', '#c6b08a', '#7d5632', '#5b3a21', '#3a2517', '#1d1412', '#9a9690', '#cfcbc4', '#8a4526', '#a5835a'])
    const topC = top === 'raincoat' ? this.pick(['#27496b', '#3f5a3c', '#8c2f2a', '#2d2f36']) : top === 'sweater' || top === 'dress' ? this.pick(['#d9cdb8', '#8d3b34', '#2f4a68', '#60714f', '#c58a3a', '#3a3b40', '#a9b7bf', '#e5e0d6', '#6b4a5e']) : this.pick(['#20293b', '#2b2c30', '#a37c50', '#4d5637', '#6c2830', '#cbbda3', '#4f6a82', '#7e4a2b', '#5c5f66', '#15161a', '#83715b', '#37584f'])
    const legC = top === 'dress' ? this.pick(['#17171b', '#2a2026', '#3b2f2c']) : this.pick(['#2c3a55', '#3c4f70', '#1c2233', '#191a1e', '#55524e', '#8b7a60', '#44464c', '#5f7391']), shoe = this.pick(['#1a1614', '#3c2417', '#d9d6cf', '#5a3a22', '#25282e', '#c9c5bd']), acc = this.pick(XMAS ? ['#a81420', '#e2d8c4', '#d2a03c', '#23456b', '#2f5b43', '#c9bca6', '#7a3f55', '#8c2f2a', '#5d646c'] : ['#8c2f2a', '#23456b', '#d2a03c', '#3e5a45', '#5a5048', '#c9bca6', '#7a3f55', '#2a2c33', '#b0592c'])
    const b: Body = { x: 0, y: 0, h: 0, yaw: r() * 6.28, scale: 0.93 + r() * 0.125, head: 1, phase: r(), speed: 0, lean: 0, turn: 0, lookYaw: 0, lookPitch: 0, sit: 0, gesture: own, seed: r(), was: own, mix: 1, mouth: 0 }
    const p: Person = { row, body: b, look: { ...traits(b.seed, man, hairC), wear, colours: [skin, hairC, topC, legC, shoe, acc, own === 'cup' ? '#e9e4da' : '#0d0e11'].map(c => new THREE.Color(c)) }, on: false, fade: 0, rank: r(), vx: 0, vy: 0, pace: 1.05 + r() * 0.5, side: r() * 2 - 1, lat: 0, wait: 0, until: 12 + r() * 50, stuck: 0, slot: 0, own, nod: 0, veil: 1, hid: 0 }
    if (own === 'none' && r() < 0.16) { p.own = 'pocket'; b.gesture = 'pocket' } else if (own === 'none' && r() < 0.08) { p.own = b.gesture = 'phone'; wear.push('phone') }
    if (p.look.beard > 0.75) wear.push('whiskers'); if (p.look.bald && (wear.includes('short') || wear.includes('crop'))) wear.splice(wear.findIndex(w => w === 'short' || w === 'crop'), 1)
    this.people.push(p); this.folk.dress(row, p.look); return p
  }
  private child(p: Person) { p.body.scale = 0.60 + this.rnd() * 0.15; p.body.head = 1.2; p.own = p.body.gesture = 'none'; const boy = p.look.man; Object.assign(p.look, { old: 0, man: 0, beard: -1, bald: 0, fat: 0.25 }); p.look.wear = p.look.wear.filter(w => w !== 'phone' && w !== 'bag' && w !== 'whiskers').map(w => w === 'coat' ? 'puffer' : w === 'man' ? 'woman' : w); if (boy && !p.look.wear.some(w => w === 'short' || w === 'crop')) p.look.wear.push('crop'); if (/9a9690|cfcbc4/.test(p.look.colours[1].getHexString())) p.look.colours[1].set('#a5835a'); if (XMAS && !p.look.wear.some(w => w === 'beanie' || w === 'santa' || w === 'cap')) p.look.wear = p.look.wear.map((w): Wear => w === 'bun' ? 'bob' : w === 'short' ? 'crop' : w).concat('beanie'); p.look.colours[2] = new THREE.Color(this.pick(['#c8402f', '#2f78a8', '#e0a030', '#3f8a5a', '#b04a7a'])); this.folk.dress(p.row, p.look) }

  // ---- where they stand and sit
  private places(seats: Seat[]) {
    const stalls = this.plan?.stalls ?? [], booth = (x: number, y: number) => stalls.some(s => { const dx = x - s.x, dy = y - s.y, f = dx * Math.sin(s.yaw) + dy * Math.cos(s.yaw), u = dx * Math.cos(s.yaw) - dy * Math.sin(s.yaw); return Math.abs(u) < SW / 2 + 0.3 && f < SD / 2 + 0.62 && f > -SD / 2 - 0.3 })
    const free = (x: number, y: number) => { if (booth(x, y)) return false; const [u, v] = this.resolve(x, y), k = this.city.cell(u, v); return Math.hypot(u - x, v - y) < 0.12 && this.city.shoreAt(u, v) > 1.5 && this.city.roof[k] - this.city.terrain[k] < 150 && this.keep.every(q => near2(q[0], q[1], u, v) > 5) }
    // Reserve room for café guests, benches and families before filling the squares.
    let limit = ROWS - 34
    const stand = (x: number, y: number, tx: number, ty: number, g: Gesture, rank: number, ring?: Ring) => { if (!free(x, y) || this.people.length >= limit) return null; const p = this.person(this.people.length, g); Object.assign(p.body, { x, y, h: this.city.ground(x, y), yaw: Math.atan2(tx - x, ty - y) }); p.rank = rank; p.ring = ring; ring?.who.push(p); return p }
    const G: Gesture[] = ['cross', 'pocket', 'none', 'listen', 'pocket', 'cross', 'none']
    const chat = (x: number, y: number, n: number, rank: number) => { const g: Ring = { who: [], speaker: 0, until: 0 }, a0 = this.rnd() * 6.28, R = 0.52 + n * 0.10; for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283 + this.rnd() * 0.3; stand(x + Math.sin(a) * R, y + Math.cos(a) * R, x, y, this.pick(G), rank, g) } if (g.who.length > 1) this.rings.push(g) }
    // [east, north, people, how early in the day they turn up: low = nearly always there]
    if (this.plan) this.market(this.plan, stand, chat)
    for (const [x, y, n, k] of [...(XMAS ? [[13.5, 3.5, 3, 0.45], [9.5, -8.5, 2, 0.5]] : [[13.5, 9, 3, 0.35], [8.5, -9.5, 2, 0.4], [3.5, -7, 3, 0.62], [-1, 9.5, 2, 0.7], [-4.5, 6.5, 2, 0.5], [1.5, -11.5, 4, 0.6], [20.5, 3, 2, 0.75], [30, 14, 3, 0.7]]), [-12, -4, 2, 0.3], [120, 60, 3, 0.5], [95, 88, 2, 0.6], [140, 45, 4, 0.7], [70, 74, 2, 0.4], [162, 6, 2, 0.5], [178, 22, 3, 0.65], [150, -262, 3, 0.4], [163, -274, 2, 0.6], [140, -276, 2, 0.75], [54, 86, 2, 0.45], [38, -120, 2, 0.6], [60, -112, 3, 0.7], [-38, 74, 3, 0.55]] as number[][]) chat(x, y, n, k)
    // Keep the guide easy to follow as the group crosses the square.
    const tour: Ring = { who: [], speaker: 0, until: 0, tour: true }
    const guide = stand(-9.6, 1.2, -5, 1.8, 'talk', 0.1, tour)
    if (guide) {
      guide.look.colours[2].set('#c23325')
      guide.look.colours[5].set('#ffca42')
      this.folk.dress(guide.row, guide.look)
      for (let i = 0; i < 8; i++) {
        const a = -0.95 + (i % 4) * 0.6 + (i > 3 ? 0.28 : 0), r = i > 3 ? 3.5 : 2.5
        const gesture = this.pick<Gesture>(['none', 'cross', 'pocket', 'listen', 'photo'])
        stand(-9.6 + Math.cos(a) * r, 1.6 + Math.sin(a) * r, -9.6, 1.2, i % 4 ? gesture : 'photo', 0.55, tour)
      }
      if (tour.who.length > 2) this.tour = new WalkingTour(tour.who)
    }
    // photographers in front of the sights: where they stand and what they look at
    for (const [x, y, tx, ty, k] of [[2.5, 3.5, -16, -2, 0.6], [176, 6, 171.9, 13.3, 0.4], [166.5, 18.5, 171.9, 13.3, 0.7], [52, 88, 45.9, 96.6, 0.7], [104, 74, 90, 130, 0.5], [18, 12, 8, 34, 0.8]]) { const p = stand(x, y, tx, ty, 'photo', k); if (p) p.body.lookPitch = 0.12 }
    // guests at the café tables, and people resting on the benches
    const tables = new Map<number, Ring>()
    for (const s of seats) {
      if (this.rnd() > (s.table < 0 ? (XMAS ? 0.24 : 0.42) : 0.60) || this.people.length >= ROWS - 6) continue; const g: Gesture = s.table < 0 ? this.pick<Gesture>(['lap', 'phone', 'lap', 'cross']) : this.pick<Gesture>(['cup', 'lap', 'cup', 'lap'])
      const p = this.person(this.people.length, g); p.look.wear = p.look.wear.filter(w => w !== 'pack' && w !== 'bag').map(w => w === 'coat' || w === 'raincoat' || w === 'dress' ? (XMAS ? 'puffer' : 'sweater') : w); p.body.scale = clamp(p.body.scale, 0.95, 1.03); Object.assign(p.body, { x: s.x, y: s.y, h: this.city.ground(s.x, s.y), yaw: s.yaw, sit: 1 }); p.sitOn = s; p.rank = s.table < 0 ? 0.3 + this.rnd() * 0.6 : 0.42 + (s.table * 0.37 % 1) * 0.5
      if (s.table >= 0) { let r = tables.get(s.table); if (!r) { tables.set(s.table, r = { who: [], speaker: 0, until: 0 }); this.rings.push(r) } r.who.push(p); p.ring = r }
    }
    // Give each flock a nearby family. Never separate the pair at low density.
    limit = ROWS
    for (const [cx, cy] of [this.plan ? [12.2, -6.6] : [6.2, -3.2], [153, -265.2], [91, 73]]) {
      if (this.people.length > limit - 2) break
      for (const [x, y] of [[cx, cy], [cx - 3, cy + 2], [cx - 5, cy + 4], [cx, cy + 5]]) {
        if (!free(x, y) || !free(x - 1, y + 0.35)) continue
        const adult = stand(x, y, x - 1, y + 0.35, 'listen', 0.21)!
        const child = stand(x - 1, y + 0.35, x, y, 'none', 0.21)!
        this.child(child)
        this.families.push(new PigeonChase(adult, child, this.resolve))
        break
      }
    }
  }

  /** Christmas: sellers and their customers, people round the barrels, the Lucia choir with its listeners, and the tomte. */
  private market(plan: Plan, stand: (x: number, y: number, tx: number, ty: number, g: Gesture, rank: number, ring?: Ring) => Person | null, chat: (x: number, y: number, n: number, rank: number) => void) {
    const put = (x: number, y: number, yaw: number, g: Gesture, rank: number, up = 0) => { const p = this.person(this.people.length, g); Object.assign(p.body, { x, y, h: this.city.ground(x, y) + up, yaw }); p.body.gesture = p.own = g; p.rank = rank; return p }, wear = (p: Person, w: Wear[], c: Record<number, string> = {}) => { p.look.wear = w; for (const k in c) p.look.colours[k] = new THREE.Color(c[k]); this.folk.dress(p.row, p.look) }
    plan.stalls.forEach((s, i) => {
      const fx = Math.sin(s.yaw), fy = Math.cos(s.yaw), at = (f: number, u: number): [number, number] => [s.x + fx * f + fy * u, s.y + fy * f - fx * u], ring: Ring = { who: [], speaker: 0, until: 0, stall: true }, [x, y] = at(0.10, (this.rnd() - 0.5) * 0.9)
      const p = put(x, y, s.yaw, this.pick<Gesture>(['none', 'none', 'cross', 'listen']), 0.1, 0.09); const she = i % 2; Object.assign(p.look, traits(p.body.seed, she ? 0 : 1, '#' + p.look.colours[1].getHexString()), { bald: 0 }); wear(p, [she ? 'woman' : 'man', 'hands', this.rnd() < 0.5 ? 'puffer' : 'coat', she ? 'bob' : 'crop', i % 5 < 3 ? 'santa' : 'beanie', 'slim', 'boot', 'scarf', ...(p.look.beard > 0.75 ? ['whiskers'] : []) as Wear[]]); p.ring = ring; p.front = [fx, fy]; p.goods = s.goods; ring.who.push(p)
      const n = [1, 2, 1, 2, 0][i % 5]; for (let k = 0; k < n; k++) { const [a, b] = at(SD / 2 + 0.78 + this.rnd() * 0.15, n > 1 ? (k - 0.5) * 0.78 : (this.rnd() - 0.5) * 0.9), q = stand(a, b, x, y, this.pick<Gesture>(['none', 'pocket', 'listen', 'none']), 0.25 + this.rnd() * 0.5, ring); if (q && this.rnd() < 0.2) this.child(q) } this.rings.push(ring)
    })
    for (const [x, y] of plan.barrels) { const g: Ring = { who: [], speaker: 0, until: 0 }, a0 = this.rnd() * 6.28, n = 2 + Math.floor(this.rnd() * 2); for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283 + this.rnd() * 0.4; stand(x + Math.sin(a) * 0.86, y + Math.cos(a) * 0.86, x, y, i || n > 2 ? 'cup' : 'pocket', 0.3 + this.rnd() * 0.3, g) } if (g.who.length > 1) this.rings.push(g) }
    // Lucia in front, her maids in an arc behind her and a star boy at each end
    { const { x, y, yaw } = plan.choir, fx = Math.sin(yaw), fy = Math.cos(yaw), N = 8; for (let i = -1; i < N; i++) { const lucia = i < 0, a = lucia ? 0 : (i - (N - 1) / 2) * 0.30, R = 2.3, f = lucia ? 0.75 : Math.cos(a) * R - R, u = lucia ? 0 : Math.sin(a) * R, boy = i === 0 || i === N - 1, p = put(x + fx * f + fy * u, y + fy * f - fx * u, yaw - a * 0.8, boy ? 'none' : 'candle', 0.2); p.sing = true; p.body.seed = (3 + i * 3 + 0.64) / 37.7; p.body.scale = lucia ? 0.99 : 0.90 + this.rnd() * 0.08; p.body.head = 1.03; Object.assign(p.look, { old: 0, man: 0, beard: boy ? -1 : 0, bald: 0, fat: -0.15 }); wear(p, ['woman', 'hands', 'gown', boy ? 'crop' : lucia ? 'long' : this.pick<Wear>(['long', 'bob', 'bun', 'long']), 'slim', 'boot', ...(boy ? ['cone'] : lucia ? ['crown', 'candle'] : ['candle']) as Wear[]], { 2: '#f1ede4', 3: '#e8e2d6', 4: '#e2dccf', 5: boy ? '#f1ede4' : lucia ? '#9c0f1c' : '#b9bec6' }) }
      for (const [f, u, g] of [[4.0, -1.9, 'none'], [4.3, -1.0, 'photo'], [4.9, 0.3, 'pocket'], [4.2, 1.6, 'cross'], [4.6, 2.4, 'listen'], [5.3, -0.7, 'cup'], [5.5, 1.3, 'none']] as [number, number, Gesture][]) { const q = stand(x + fx * f + fy * u, y + fy * f - fx * u, x, y, g, 0.35 + this.rnd() * 0.2); if (q && g === 'none') this.child(q) } }
    { const { x, y, yaw } = plan.tomte, g: Ring = { who: [], speaker: 0, until: 0 }, p = put(x, y, yaw, 'none', 0.2); p.body.scale = 1.02; Object.assign(p.look, { old: 0.9, man: 1, beard: 0.4, bald: 0, fat: 0.8 }); wear(p, ['man', 'hands', 'tomte', 'crop', 'santa', 'beard', 'slim', 'boot'], { 0: '#e9bb9b', 1: '#e8e4dc', 3: '#5a0c12', 4: '#15110f' }); p.ring = g; g.who.push(p); for (const [f, u] of [[1.25, -0.45], [1.35, 0.42], [1.9, 0.05]]) { const q = stand(x + Math.sin(yaw) * f + Math.cos(yaw) * u, y + Math.cos(yaw) * f - Math.sin(yaw) * u, x, y, 'none', 0.3, g); if (q && f < 1.8) this.child(q) } this.rings.push(g) }
    chat(28.5, -4.5, 3, 0.6); chat(146, -263, 3, 0.5)
  }

  // ---- the street network
  private network(mid?: { x: number; y: number; r: number }) {
    const id = new Map<string, number>(), c = this.city, node = (p: number[]) => { const k = p[0].toFixed(1) + ',' + p[1].toFixed(1); let i = id.get(k); if (i === undefined) { id.set(k, i = this.nodes.length); this.nodes.push([p[0], p[1]]); this.out.push([]) } return i }, tight = c.d.stairs.filter(s => s.w < 1.2)
    const good = (x: number, y: number) => { const k = c.cell(x, y); if (k < 0 || c.shoreAt(x, y) < 1.4 || c.roof[k] - c.terrain[k] >= 150) return false; const [u, v] = this.resolve(x, y); return Math.hypot(u - x, v - y) < 0.3 }
    const link = (a: number, b: number, pop: number) => {
        if (a === b || this.out[a].some(e => e.to === b)) return; const A = this.nodes[a], C = this.nodes[b]; if (mid && Math.min(Math.hypot(A[0] - mid.x, A[1] - mid.y), Math.hypot(C[0] - mid.x, C[1] - mid.y)) > mid.r + 45) return; const len = Math.hypot(C[0] - A[0], C[1] - A[1]), ux = (C[0] - A[0]) / len, uy = (C[1] - A[1]) / len; let ok = true
        for (let d = 0; d <= len && ok; d += 0.5) ok = good(A[0] + ux * d, A[1] + uy * d); if (!ok || tight.some(t => near2(t.p[0][0], t.p[0][1], (A[0] + C[0]) / 2, (A[1] + C[1]) / 2) < 260)) return
        const room = (s: number) => { let w = 0; for (let d = 0.4; d < 3.4; d += 0.3) { for (const t of [0.15, 0.5, 0.85]) if (!good(A[0] + ux * len * t + uy * s * d, A[1] + uy * len * t - ux * s * d)) return w; w = d } return w }
        const r = room(1), q = room(-1), e = { from: a, to: b, len, ux, uy, l: q, r, pop } as Edge, f = { from: b, to: a, len, ux: -ux, uy: -uy, l: r, r: q, pop, back: e } as Edge; e.back = f; this.out[a].push(e); this.out[b].push(f)
      }
    for (const s of c.d.streets) { const pop = SHARE.find(q => q[0].test(s.name))?.[1] ?? 0.7; for (const l of s.l) for (let i = 1; i < l.length; i++) link(node(l[i - 1]), node(l[i]), pop) }
    // across the open squares people take their own way
    for (const [x, y, r, pop] of [[6, 0, 30, 1.9], [152, -270, 24, 1.3], [95, 78, 46, 1.1], [171, 13, 20, 1.2]]) { const on = this.nodes.map((_, i) => i).filter(i => this.out[i].length && Math.hypot(this.nodes[i][0] - x, this.nodes[i][1] - y) < r); for (const a of on) for (const b of on) if (a < b && Math.hypot(this.nodes[a][0] - this.nodes[b][0], this.nodes[a][1] - this.nodes[b][1]) > r * 0.55 && (a * 7 + b * 13) % 3 === 0) link(a, b, pop) }
    // no walking into blind ends
    for (let again = true; again;) { again = false; this.out.forEach((o, i) => { if (o.length === 1) { const e = o[0]; this.out[i] = []; this.out[e.to] = this.out[e.to].filter(q => q !== e.back); again = true } }) }
    // only the part that hangs together
    const seen = new Int32Array(this.nodes.length).fill(-1), size: number[] = []; this.out.forEach((_, i) => { if (seen[i] >= 0 || !this.out[i].length) return; const n = size.length, q = [i]; seen[i] = n; let m = 0; while (q.length) { const a = q.pop()!; for (const e of this.out[a]) { m += e.len; if (seen[e.to] < 0) { seen[e.to] = n; q.push(e.to) } } } size.push(m) }); this.edges = this.out.flat().filter(e => size[seen[e.from]] > (mid ? 120 : 300))
  }
  private onward(e: Edge) { const o = this.out[e.to].filter(q => q !== e.back); if (!o.length) return e.back; let t = 0; const w = o.map(q => { const k = q.pop * (0.18 + (1 + q.ux * e.ux + q.uy * e.uy) ** 1.6) * (q.l + q.r < 0.8 ? 0.3 : 1); t += k; return k }); let r = this.rnd() * t; for (let i = 0; i < o.length; i++) if ((r -= w[i]) <= 0) return o[i]; return o[0] }
  private seen(x: number, y: number, cam: THREE.Vector3) { const h = this.city.ground(x, y); this.ball.center.set(x, h + 0.9, -y); return this.frustum.intersectsSphere(this.ball) && this.clear([cam.x, -cam.z, cam.y], [x, y, h + 1.5]) }
  /** Puts a walker somewhere on the streets around you, out of sight unless the town is just being filled. */
  private spawn(p: Person, eye: Eye, cam: THREE.Vector3) {
    if (near2(this.localAt[0], this.localAt[1], eye.x, eye.y) > 150) { this.localAt = [eye.x, eye.y]; this.total = 0; this.local = []; for (const e of this.edges) { const A = this.nodes[e.from], t = clamp((eye.x - A[0]) * e.ux + (eye.y - A[1]) * e.uy, 0, e.len), d = Math.hypot(A[0] + e.ux * t - eye.x, A[1] + e.uy * t - eye.y); if (d < 96) this.local.push({ e, w: this.total += e.len * e.pop * (d < 40 ? 2.2 : 1) }) } }
    if (!this.local.length) return false
    for (let i = 0; i < 12; i++) {
      const r = this.rnd() * this.total; let a = 0, b = this.local.length - 1; while (a < b) { const m = (a + b) >> 1; if (this.local[m].w < r) a = m + 1; else b = m } const e = this.local[a].e, A = this.nodes[e.from], s = this.rnd() * e.len, lat = p.side * (p.side > 0 ? e.r : e.l), [x, y] = this.resolve(A[0] + e.ux * s + e.uy * lat, A[1] + e.uy * s - e.ux * lat), d = Math.hypot(x - eye.x, y - eye.y)
      if (d > 104 || d < (this.fresh ? 3.5 : 18) || (!this.fresh && d < 82 && this.seen(x, y, cam))) continue; if (this.walkers.some(q => q.on && near2(q.body.x, q.body.y, x, y) < 1)) continue
      p.edge = e; p.next = this.onward(e); p.lat = lat; Object.assign(p.body, { x, y, h: this.city.ground(x, y), yaw: Math.atan2(e.ux, e.uy), speed: p.pace }); p.vx = e.ux * p.pace; p.vy = e.uy * p.pace; p.on = true; p.fade = this.fresh ? 1 : 0; p.stuck = 0; p.wait = 0; return true
    }
    return false
  }
  /** Refill the streets at once, after a jump to another place. */
  reset() { this.fresh = true; for (const p of this.walkers) { p.on = false; p.fade = 0 } }

  /** Everybody who is out right now, with their places in flat lists. */
  private others: Person[] = []; private ox = new Float64Array(ROWS); private oy = new Float64Array(ROWS); private on = 0
  private stroll(p: Person, dt: number, eye: Eye, t: number, me: number, hour: number) {
    const b = p.body; let tx: number, ty: number, want = p.pace
    if (p.outing) {
      const goal = p.outing
      tx = goal.x
      ty = goal.y
      want = Math.min(goal.pace, Math.max(0, Math.hypot(tx - b.x, ty - b.y) - 0.06) * 2.8)
    } else if (p.lead) {
      const L = p.lead, lb = L.body, wide = L.edge ? L.edge.l + L.edge.r > 1.5 : true, sx = Math.sin(lb.yaw), sy = Math.cos(lb.yaw), o = wide ? 0.64 : 0.12, k = wide ? 0.05 : -0.95; tx = lb.x + sy * o * p.slot + sx * k; ty = lb.y - sx * o * p.slot + sy * k; const along = (tx - b.x) * sx + (ty - b.y) * sy; want = clamp(lb.speed + along * 1.5, 0, 2.6); const gap = Math.hypot(tx - b.x, ty - b.y); if (L.wait > 0 && gap < 0.35) want = 0; else want = Math.max(want, Math.min(1.6, gap * 1.2)); tx += sx * 1.1; ty += sy * 1.1; if (L.wait > 0) { tx -= sx * 1.1; ty -= sy * 1.1 }
    } else if (p.path) {
      const T = p.path[p.leg!]; tx = T[0]; ty = T[1]; if (near2(tx, ty, b.x, b.y) < (want > 2 ? 0.8 : 0.35)) { p.leg = (p.leg! + 1) % p.path.length; if (p.looks) { const full = p.leg > 0 && p.leg <= p.path.length / 2; p.look = p.looks[full ? 0 : 1]; b.gesture = p.own = full && p.look.wear.includes('armful') ? 'carry' : 'none'; this.folk.dress(p.row, p.look) } }
    } else {
      let e = p.edge!, A = this.nodes[e.from], s = (b.x - A[0]) * e.ux + (b.y - A[1]) * e.uy; for (let i = 0; i < 4 && s > e.len - 0.5; i++) { p.edge = e = p.next!; p.next = this.onward(e); A = this.nodes[e.from]; s = (b.x - A[0]) * e.ux + (b.y - A[1]) * e.uy }
      p.lat += (p.side * (p.side > 0 ? e.r : e.l) - p.lat) * (1 - Math.exp(-dt * 0.7)); let g = Math.max(0, s) + 1.7, lat = clamp(p.lat, -e.l, e.r); if (g > e.len) { const n = p.next!; g = Math.min(g - e.len, n.len); e = n; A = this.nodes[e.from]; lat = clamp(p.lat, -e.l, e.r) } tx = A[0] + e.ux * g + e.uy * lat; ty = A[1] + e.uy * g - e.ux * lat
      // Solo runners come out early and after work, slowing in the narrow lanes.
      const jogging = this.modern && (hour < 9 || (hour >= 17 && hour < 21)) && !p.companion &&
        p.row % 4 === 1 && p.own === 'none' && !p.look.wear.includes('dress')
      if (jogging && e.l + e.r > 1.5 && !p.wait) want = 2.9 + b.seed * 0.7
      // now and then someone stops to look around or take a picture
      if (p.wait > 0) { want = 0; if ((p.wait -= dt) <= 0) { b.gesture = p.own; p.until = 25 + this.rnd() * 70 } } else if (!jogging && (p.until -= dt) < 0) { if (e.l + e.r > 2.2) { p.wait = 4 + this.rnd() * 9; b.gesture = p.look.wear.includes('phone') ? 'photo' : p.own; p.nod = this.rnd() * 0.35 } else p.until = 6 }
    }
    let dx = tx - b.x, dy = ty - b.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; let wx = dx * want, wy = dy * want
    const shy = (x: number, y: number, R: number, mate: boolean) => { const rx = x - b.x, ry = y - b.y, d = Math.hypot(rx, ry); if (d > R + 1.5 || d < 1e-3) return; if (d < R) { const k = (R - d) / R * 2.4; wx -= rx / d * k; wy -= ry / d * k } if (!mate && want > 0 && (rx * dx + ry * dy) / d > 0.35) { const s = (dx * ry - dy * rx) / d > -0.12 ? 1 : -1, k = (1 - d / (R + 1.5)) * 1.15; wx += dy * s * k; wy -= dx * s * k } }
    const X = this.ox, Y = this.oy, bx = b.x, by = b.y; for (let i = 0; i < this.on; i++) { const qx = X[i] - bx, qy = Y[i] - by; if (qx > 2.2 || qx < -2.2 || qy > 2.2 || qy < -2.2) continue; const q = this.others[i]; if (q === p) continue; const mate = q.lead === p || p.lead === q; shy(q.body.x, q.body.y, mate ? 0.45 : 0.68, mate) }
    shy(eye.x, eye.y, 0.85, false)
    const a = 1 - Math.exp(-dt * 4); p.vx += (wx - p.vx) * a; p.vy += (wy - p.vy) * a; const x0 = b.x, y0 = b.y; [b.x, b.y] = this.resolve(b.x + p.vx * dt, b.y + p.vy * dt); if (me >= 0) { X[me] = b.x; Y[me] = b.y }
    const v = Math.hypot(b.x - x0, b.y - y0) / dt; b.speed += (v - b.speed) * (1 - Math.exp(-dt * 7)); const h = this.city.ground(b.x, b.y); b.h += (h - b.h) * (1 - Math.exp(-dt * 12))
    const yaw = b.speed > 0.25 ? Math.atan2(p.vx, p.vy) : p.lead && p.lead.wait > 0 ? p.lead.body.yaw : b.yaw, dy2 = wrap(yaw - b.yaw) * (1 - Math.exp(-dt * 5)); b.yaw = wrap(b.yaw + dy2); b.turn += (clamp(-dy2 / dt * b.speed * 0.014, -0.1, 0.1) - b.turn) * a
    if (b.speed > 0.2) { const f = b.phase; b.phase += b.speed * dt / stride(b.speed, b.scale); if (Math.floor(f * 2) !== Math.floor(b.phase * 2)) { const d = Math.hypot(b.x - eye.x, b.y - eye.y); if (d < 17) this.onStep(d, Math.sin(Math.atan2(b.x - eye.x, b.y - eye.y) - eye.yaw), b, Math.floor(b.phase * 2) % 2 === 0) } }
    if (p.outing) {
      if (b.speed < 0.25) lookAtStop(p, dt)
      else this.glance(p, eye, dt, t)
      return
    }
    if (want > 0.5 && b.speed < 0.25) { if ((p.stuck += dt) > 1.8 && !p.lead) { p.stuck = 0; if (p.path) p.leg = (p.leg! + 1) % p.path.length; else { p.side = -p.side * 0.8; const e = p.edge!; p.edge = e.back; p.next = this.onward(e.back) } } } else p.stuck = 0
    this.glance(p, eye, dt, t)
    if (this.modern && (p.lead || p.companion)) this.walkAndTalk(p, t)
  }
  /** Companions trade a few words, then walk in silence for a while.
   * Both use the same clock, so they take turns and never talk over one another. */
  private walkAndTalk(p: Person, t: number) {
    const lead = p.lead ?? p, mate = p.lead ?? p.companion!
    const b = p.body, other = mate.body
    const phase = (t + lead.body.seed * 30) % 18
    const chatting = phase < 8 && mate.on && near2(b.x, b.y, other.x, other.y) < 2.5 &&
      !lead.wait && p.own !== 'phone' && mate.own !== 'phone'
    p.says = chatting && (p === lead ? phase < 3.8 : phase > 4.2)
    if (p.says) b.gesture = 'chat'
    else if (b.gesture === 'chat' || b.gesture === 'listen') b.gesture = p.own
  }
  /** Eyes wander, meet a companion's, and notice you when you come close. */
  private glance(p: Person, eye: Eye, dt: number, t: number) {
    const b = p.body, q = b.seed * 50; let yaw = 0.42 * Math.sin(t * 0.37 + q) * smooth(0.1, 0.7, Math.sin(t * 0.21 + q * 2)), pitch = 0.05 * Math.sin(t * 0.29 + q); if (p.wait > 0) { yaw = 0.7 * Math.sin(t * 0.5 + q); pitch = p.nod } if (p.up) { yaw *= 0.8; pitch += p.up }
    const mate = p.lead ?? p.companion
    if (mate?.on && (mate.says || Math.sin(t * 0.33 + (p.lead ?? p).body.seed * 50) > 0.1)) {
      yaw = clamp(-wrap(Math.atan2(mate.body.x - b.x, mate.body.y - b.y) - b.yaw), -0.85, 0.85)
      pitch = clamp((mate.body.scale - b.scale) * 1.3, -0.4, 0.4)
      if (mate.says) pitch -= 0.09 * Math.max(0, Math.sin(t * 5 + q))
    }
    const d = Math.hypot(eye.x - b.x, eye.y - b.y); if (d < 3.4 && b.seed > 0.35 && b.gesture !== 'phone') { const a = wrap(Math.atan2(eye.x - b.x, eye.y - b.y) - b.yaw); if (Math.abs(a) < 1.25) { yaw = clamp(-a, -1.1, 1.1); pitch = 0 } }
    const k = 1 - Math.exp(-dt * 4); b.lookYaw += (yaw - b.lookYaw) * k; b.lookPitch += (pitch - b.lookPitch) * k
  }
  private converse(g: Ring, dt: number, t: number) {
    const on = g.who.filter(p => p.on && p !== this.speaker); for (const p of g.who) p.says = false; if (on.length < 2) { for (const p of on) this.glance(p, { x: 1e9, y: 0 } as Eye, dt, t); return } if ((g.until -= dt) < 0) { g.until = 4 + this.rnd() * 8; g.speaker = Math.floor(this.rnd() * on.length) }
    const s = on[g.speaker % on.length], k = 1 - Math.exp(-dt * 3.5); s.says = true
    on.forEach(p => {
      const b = p.body
      const offset = 1 + Math.floor(t * 0.25) % (on.length - 1)
      const q = p === s ? on[(g.speaker + offset) % on.length] : s
      const T = [q.body.x, q.body.y, faceHeight(q.body)]
      const a = wrap(Math.atan2(T[0] - b.x, T[1] - b.y) - b.yaw)
      if (!b.sit) b.gesture = p === s && p.own !== 'photo' ? 'talk' : p.own === 'talk' ? 'none' : p.own; b.lookYaw += (clamp(-a, -1.15, 1.15) - b.lookYaw) * k; b.lookPitch += (clamp(Math.atan2(T[2] - b.h - 1.6 * b.scale - (b.sit ? -0.4 : 0), Math.hypot(T[0] - b.x, T[1] - b.y)), -0.35, 0.6) + (p !== s ? 0.05 * Math.max(0, Math.sin(t * 2.1 + b.seed * 30)) * Math.sin(t * 6) : 0) - b.lookPitch) * k })
  }
  /** Circles you bump into: people who stand still. */
  *solid(): Iterable<[number, number, number]> { yield* this.hits }

  /** Moves everyone and hands the visible ones to the renderer. `shot` is what a story camera is looking at. */
  update(dt: number, t: number, hour: number, eye: Eye, cam: THREE.PerspectiveCamera, shot: number[] | null, coarse: boolean, sunny: boolean, birds: readonly GroundBird[] = []) {
    const step = clamp(dt, 0.001, 0.06), dens = busy(hour) * this.amount * (coarse ? 0.62 : 1), want = this.strollActs >> this.act & 1 ? Math.round(this.walkers.length * dens) : 0; cam.updateMatrixWorld(); this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const C = cam.position
    const speaker = this.speaker
    // Let the usual pose advance underneath the greeting.
    if (this.greeting) this.greeting.who.body.gesture = this.greeting.prior
    if (this.modern) {
      this.tour?.update(step, hour, speaker)
      for (const family of this.families) family.update(step, hour, speaker, birds, eye)
    }
    let made = 0
    this.walkers.forEach((p, i) => {
      if (p.lead || p === speaker || p === speaker?.lead) return; const d = Math.hypot(p.body.x - eye.x, p.body.y - eye.y), use = i < want
      if (p.on && (d > 118 || (!use && !this.seen(p.body.x, p.body.y, C)))) { p.on = false; p.fade = 0 } else if (p.on && !use) { p.fade -= dt * 0.9; if (p.fade <= 0) p.on = false } else if (!p.on && use && made < (this.fresh ? 999 : 3)) { made++; this.spawn(p, eye, C) }
    })
    for (const p of this.people) if (p.lead) { const L = p.lead; if (L.on && !p.on) { const b = p.body, l = L.body; [b.x, b.y] = this.resolve(l.x + Math.cos(l.yaw) * 0.6 * p.slot, l.y - Math.sin(l.yaw) * 0.6 * p.slot); b.h = this.city.ground(b.x, b.y); b.yaw = l.yaw; b.speed = l.speed; p.vx = L.vx; p.vy = L.vy; p.on = true; p.fade = L.fade } if (!L.on) p.on = false; else if (p.fade > L.fade) p.fade = L.fade }
    this.hits.length = 0; let talk = 0, at = 0; this.on = 0; for (const p of this.people) if (p.on && p.row !== 0) { this.others[this.on] = p; this.ox[this.on] = p.body.x; this.oy[this.on++] = p.body.y }
    for (const p of this.people) {
      if (p.row === 0) continue
      const b = p.body, d = Math.hypot(b.x - eye.x, b.y - eye.y)
      const still = !!p.ring || !!p.path || !p.edge && !p.lead
      const open = p.ring?.stall ? hour >= 8 && hour < 20 : p.outing?.open ?? true
      const there = open && p.rank < dens * 1.02 && (p.acts === undefined || (p.acts >> this.act & 1) === 1)
      if (still) {
        const here = there || p === speaker || p === speaker?.lead
        if (!p.on && here) {
          p.on = true
          p.fade = d > 60 || this.fresh ? 1 : 0
        }
        if (!here && p.on) {
          p.fade = Math.max(0, p.fade - dt * 0.9)
          if (p.fade === 0) p.on = false
        }
        if (p.on && d < 3 && (!p.outing || b.speed < 0.25)) this.hits.push([b.x, b.y, 0.24])
        if (p.on && d < 26 && (p.ring || p.says)) talk += 1 / (1 + d * d * 0.02)
      } else if (p.on && p.says && d < 20) talk += 1 / (1 + d * d * 0.02)
      if (!p.on) continue; if (p.fade < 1 && (still ? there : p.lead ? p.lead.fade > p.fade : this.walkers.indexOf(p) < want)) p.fade = Math.min(1, p.fade + dt * 1.1)
      if (p.greeted && d > 7.5) p.greeted = false
      if (p.outing?.paused || (speaker && (p === speaker || p.lead === speaker || p === speaker.lead))) {
        p.vx = p.vy = b.speed = b.turn = 0
        if (p !== speaker) {
          p.says = false
          if (b.gesture === 'chat' || b.gesture === 'talk') b.gesture = 'listen'
          this.glance(p, eye, dt, t)
        }
        continue
      }
      if (p.resumeYaw !== undefined) {
        const diff = wrap(p.resumeYaw - b.yaw)
        b.yaw += diff * (1 - Math.exp(-dt * 5))
        if (Math.abs(diff) < 0.01) { b.yaw = p.resumeYaw; p.resumeYaw = undefined }
      }
      if (p.sing) { b.lookYaw = 0.10 * Math.sin(t * 0.5 + b.seed * 9); b.lookPitch = 0.05 + 0.05 * Math.sin(t * 1.35 + b.seed * 2); b.turn = 0.022 * Math.sin(t * 1.35 + b.seed) } else if (!still || p.path || p.outing) { while (at < this.on && this.others[at].row < p.row) at++; this.stroll(p, step, eye, t, this.others[at] === p && at < this.on ? at : -1, hour) } else if (!p.ring && d < 70) { if (b.gesture !== 'photo') this.glance(p, eye, dt, t) }
    }
    for (const g of this.rings) if (g.who.length && near2(g.who[0].body.x, g.who[0].body.y, eye.x, eye.y) < 6400) this.converse(g, dt, t)
    if (speaker) this.facePlayer(speaker, eye, dt, t)
    else this.greet(eye, step)
    this.chatter += (clamp(talk * 0.16) - this.chatter) * (1 - Math.exp(-dt * 1.5)); this.fresh = false

    // ---- you
    const m = this.me.body, turn = wrap(eye.yaw - eye.heading), k = 1 - Math.exp(-dt * 6); m.x = eye.x; m.y = eye.y; m.h = eye.h; m.yaw = eye.heading; m.speed = eye.speed; m.phase = eye.phase; m.lean = eye.lean; m.turn = eye.turning; m.lookYaw += ((Math.abs(turn) < 2.2 ? clamp(turn, -1.05, 1.05) : 0) - m.lookYaw) * k; m.lookPitch += (clamp(eye.pitch + 0.08, -0.4, 0.55) * 0.8 - m.lookPitch) * k
    // ---- into the picture
    const F = this.folk, zoom = cam.fov / 62, ground = (x: number, y: number) => this.city.ground(x, y); F.begin()
    // step out of the picture: anyone the lens would touch, and in a story anyone standing between it and what it shows
    const away = (b: Body) => {
      if (speaker) {
        if (b === speaker.body) return false
        const x = speaker.body.x - C.x, y = speaker.body.y + C.z
        const u = clamp(((b.x - C.x) * x + (b.y + C.z) * y) / (x * x + y * y || 1))
        return near2(b.x, b.y, C.x + u * x, -C.z + u * y) < 0.5 ** 2
      }
      const hx = b.x - C.x, hy = b.y + C.z, top = b.h + 1.8 * b.scale, dz = C.y > top ? C.y - top : C.y < b.h ? b.h - C.y : 0, d = Math.hypot(hx, hy, dz); if (d < 0.72) return true; if (!shot) return false
      const sx = shot[0] - C.x, sy = shot[1] + C.z, L = Math.hypot(sx, sy) || 1, a = (hx * sx + hy * sy) / L, o = Math.abs(hx * sy - hy * sx) / L; return d < 5.5 || (a > 0 && a < L * 0.96 && a < 11 && o < 1.1)
    }
    const D = this.dists, slow = Math.min(dt, 0.1); D.length = 0
    for (const p of this.people) {
      const b = p.body; if (p.row === 0 ? false : !p.on) continue
      if (b.gesture !== p.shown) { b.was = p.shown ?? b.gesture; b.mix = p.shown ? 0 : 1; p.shown = b.gesture } b.mix = Math.min(1, b.mix + slow * 1.5)
      // singing in long vowels, talking in syllables with a pause for breath
      const say = p === speaker && this.lips !== undefined ? this.lips
        : p.sing && p !== speaker ? 0.45 + 0.35 * Math.sin(t * 2.7) * Math.sin(t * 0.9 + 1) : p.says ? Math.max(0, Math.sin(t * 13 + b.seed * 40) * 0.5 + Math.sin(t * 8.3 + b.seed * 9) * 0.45) * smooth(-0.55, -0.25, Math.sin(t * 1.1 + b.seed * 30)) : 0; b.mouth += (say - b.mouth) * (1 - Math.exp(-slow * 22))
      const d = Math.hypot(b.x - C.x, b.y + C.z, b.h + 1 - C.y), cast = sunny && (coarse ? near2(b.x, b.y, eye.x, eye.y) < 400 : near2(b.x, b.y, eye.x, eye.y) < 900 || d < 30); this.ball.center.set(b.x, b.h + 0.9, -b.y); p.veil = clamp(p.veil + (away(b) ? -1 : 1) * (dt > 0.5 ? 9 : dt) * 4.5); const f = (p.row === 0 ? 1 : p.fade) * p.veil; let show = this.frustum.intersectsSphere(this.ball) && d < 190 && f > 0.02 && !(p.row === 0 && eye.first && !shot) && !(p.front && (C.x - b.x) * p.front[0] - (C.z + b.y) * p.front[1] < 0.3)
      // behind a house: looked for past both shoulders as well, so nobody pops out from a corner
      if (show && d > 9 && p.row) { const s = 0.8 / Math.max(1, d), sx = (b.y + C.z) * s, sy = -(b.x - C.x) * s, c = [C.x, -C.z, C.y], z = b.h + 1.6; if (this.clear(c, [b.x, b.y, z]) || this.clear(c, [b.x + sx, b.y + sy, z]) || this.clear(c, [b.x - sx, b.y - sy, z])) p.hid = 0; else p.hid++; if (p.hid > 4) show = false } else p.hid = 0
      if (!show && !(cast && f > 0.5) && !(p.row === 0 && eye.first)) continue
      const far = d * zoom * (coarse ? 1.7 : 1); if (show && p.row && far < 21) D.push(far); F.add(p.row, b, t, show ? (p === speaker || far < this.fine || p.row === 0 && far < 5 ? 0 : far < this.middle || p.row === 0 ? 1 : far < 19 ? 2 : 3) : -1, f, cast && (f > 0.5 || p.row === 0) ? (d < 13 && !coarse || p.row === 0 ? 2 : 3) : 0, d < 24 ? ground : null)
    }
    D.sort((a, b) => a - b); const calm = 1 - Math.exp(-dt * 2); this.fine += (clamp(D[3] ?? 3.2, 1.6, 3.2) - this.fine) * calm; this.middle += (clamp(D[7] ?? 7.5, 4, 7.5) - this.middle) * calm
  }
}
