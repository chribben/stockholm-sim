// Short, shared outings in the modern squares. The crowd still does all the
// steering, collision response, footsteps, and animation for these walkers.
import { clamp } from '../core/data'
import type { Eye, Person } from './crowd'
import type { Gesture } from './pose'
import type { GroundBird } from './pigeons'

type Point = [number, number]
type Sight = [number, number, number]
type Resolve = (x: number, y: number) => Point

export interface Outing {
  x: number; y: number; pace: number
  look: Sight
  open: boolean
  paused: boolean
}

function join(p: Person, pace: number) {
  const { x, y, h } = p.body
  p.outing = { x, y, pace, look: [x, y + 1, h + 1.6], open: false, paused: false }
}
function aim(p: Person, at: Sight, pose: Gesture, talking = false) {
  p.outing!.look = at
  p.body.gesture = pose
  p.says = talking
}
const go = (p: Person, [x, y]: Point) => {
  const goal = p.outing!
  goal.x = x
  goal.y = y
}
const face = (p: Person): Sight => [p.body.x, p.body.y, p.body.h + 1.6 * p.body.scale]
const distance = (p: Person) => Math.hypot(p.outing!.x - p.body.x, p.outing!.y - p.body.y)

// The first position at each stop belongs to the guide. Leave gaps for the
// benches around the well and the stalls along the north side of the square.
const stops: { sight: Sight; places: Point[] }[] = [
  { sight: [-16, -2, 18], places: [[-9.6, 1.2], [-8, 0], [-7.3, 0.9], [-7.2, 2], [-7.9, 3.2], [-6.6, -0.5], [-6.2, 1.4], [-6.4, 3], [-8.3, 4.1]] },
  { sight: [8, 34, 24], places: [[0.35, 5.3], [1.35, 3.7], [0.35, 3.2], [-0.8, 3.2], [-1.9, 3.9], [1.6, 2.4], [0.35, 2.1], [-1.1, 2], [-2.2, 2.7]] },
  { sight: [7.5, 0.5, 16.6], places: [[3.85, 0.4], [2, -0.85], [1.65, 0.1], [1.6, 1.1], [2.4, 1.9], [0.65, -1.1], [0.45, 0.05], [0.4, 1.25], [0.7, 2.3]] },
]

/** The guide leads, then waits for the back of the group to catch up. */
export class WalkingTour {
  private stop = 0
  private elapsed = 0
  private moving = false
  private routes: Point[][] = []

  constructor(readonly group: Person[]) {
    for (const [i, p] of group.entries()) {
      join(p, i ? 1.1 + 0.32 * p.body.seed : 1.35)
      p.rank = 0.11 + 0.06 * i
      go(p, stops[0].places[i])
    }
  }

  private depart() {
    this.stop = (this.stop + 1) % stops.length
    this.moving = true
    this.elapsed = 0
    this.routes = this.group.map((p, i) => {
      // Two loose files through the gap north of the Christmas tree.
      const y = 1.65 + (i % 2 ? 0.55 : -0.55) + p.body.seed * 0.25
      const via: Point[] = this.stop === 1 ? [[-4.9, y], [-1.65, y]]
        : this.stop === 2 ? (i < 2 ? [[1.1, 1.45]] : []) : [[-1.6, y], [-5, y]]
      return [...via, stops[this.stop].places[i]]
    })
  }

  update(dt: number, hour: number, speaker: Person | null) {
    const guide = this.group[0], paused = !!speaker && this.group.includes(speaker)
    for (const p of this.group) {
      p.outing!.open = hour >= 9 && hour < 18
      p.outing!.paused = paused
    }
    if (!guide.on || paused || !guide.outing!.open) return
    this.elapsed += dt
    if (!this.moving && this.elapsed >= 13) this.depart()
    if (this.moving) {
      let gathered = true
      for (const [i, p] of this.group.entries()) {
        const path = this.routes[i]
        if (this.elapsed >= i * 0.36) {
          if (path.length > 1 && Math.hypot(p.body.x - path[0][0], p.body.y - path[0][1]) < 0.7) path.shift()
          go(p, path[0])
        }
        if (p.on && (path.length > 1 || distance(p) > 0.65)) gathered = false
        aim(p, i ? face(guide) : face(this.group[1]), 'none')
      }
      // A player standing in the way should never hold up the whole tour.
      if ((gathered && this.elapsed > 3) || this.elapsed > 17) {
        this.moving = false
        this.elapsed = 0
        this.group.forEach((p, i) => go(p, stops[this.stop].places[i]))
      }
      return
    }
    const sight = stops[this.stop].sight
    const pointing = this.elapsed > 3 && this.elapsed < 7
    aim(guide, pointing ? sight : face(this.group[1]), pointing ? 'point' : 'talk', true)
    for (let i = 1; i < this.group.length; i++) {
      const p = this.group[i]
      const t = this.elapsed - p.body.seed * 1.8
      const looking = t > 3 && t < 9
      const gesture = p.own === 'photo' ? (looking && t > 4 ? 'photo' : 'none') : p.own
      aim(p, looking ? sight : face(guide), gesture)
    }
  }
}

/** A child spots a real bird, edges closer, dashes, then watches it fly away. */
export class PigeonChase {
  private phase: 'watch' | 'creep' | 'run' | 'watchFlight' | 'return' = 'watch'
  private remaining = 5.5
  private home: Point
  private bird?: GroundBird
  constructor(readonly adult: Person, readonly child: Person, private resolve: Resolve) {
    this.home = [child.body.x, child.body.y]
    join(adult, 1)
    join(child, 1)
    adult.rank = child.rank = 0.21
  }

  private spot(birds: readonly GroundBird[]) {
    const { x, y } = this.child.body
    let best = 7.5, found: GroundBird | undefined
    for (const bird of birds) {
      if (bird.fly || bird.alarm >= 0) continue
      const dx = bird.x - x, dy = bird.y - y, d = Math.hypot(dx, dy)
      if (d >= best || d < 3.2) continue
      // Only dash across open cobbles. The roof grid alone misses market huts.
      let clear = true
      for (let i = 1, n = Math.ceil(d / 0.4); i <= n; i++) {
        const a = x + dx * i / n, b = y + dy * i / n, [u, v] = this.resolve(a, b)
        if (Math.hypot(a - u, b - v) > 0.02) { clear = false; break }
      }
      if (clear) { found = bird; best = d }
    }
    return found
  }

  update(dt: number, hour: number, speaker: Person | null, birds: readonly GroundBird[], eye: Eye) {
    const a = this.adult, c = this.child, goal = c.outing!, parent = a.outing!
    parent.open = goal.open = hour >= 8 && hour < 20
    parent.paused = goal.paused = speaker === a || speaker === c
    if (!parent.open || !c.on || goal.paused || Math.hypot(eye.x - parent.x, eye.y - parent.y) > 70) return
    this.remaining -= dt
    aim(a, face(c), this.phase === 'return' && this.remaining > 5.6 ? 'wave' : 'none')
    if (this.phase === 'watch') {
      aim(c, face(a), 'none')
      if (this.remaining > 0 || distance(c) > 1.1) return
      this.bird = this.spot(birds)
      if (!this.bird) { this.remaining = 2; return }
      this.phase = 'creep'
      this.remaining = 1.55
      goal.pace = 0.45
      go(c, [this.bird.x, this.bird.y])
    }
    if (this.phase === 'creep' || this.phase === 'run') {
      const bird = this.bird!
      aim(c, [bird.x, bird.y, c.body.h + 0.15], 'none')
      if (bird.fly || bird.alarm >= 0 || distance(c) < 0.35 || (this.phase === 'run' && this.remaining <= 0)) {
        this.phase = 'watchFlight'
        this.remaining = 1.9
        go(c, [c.body.x, c.body.y])
      } else if (this.remaining <= 0) {
        this.phase = 'run'
        this.remaining = 3.5
        goal.pace = 3.6
      }
    } else if (this.phase === 'watchFlight') {
      const b = this.bird!
      aim(c, [b.x, b.y, c.body.h + b.z + 0.2], b.fly ? 'point' : 'none')
      if (this.remaining <= 0) {
        this.phase = 'return'
        this.remaining = 7
        goal.pace = 1.9
        go(c, this.home)
      }
    } else if (this.phase === 'return') {
      aim(c, face(a), 'none')
      if (distance(c) < 0.4 || this.remaining <= 0) {
        this.phase = 'watch'
        this.remaining = 8 + 8 * c.body.seed
      }
    }
  }
}

/** Turn towards the subject as the last step lands, eyes leading the shoulders. */
export function lookAtStop(p: Person, dt: number) {
  const b = p.body, [x, y, z] = p.outing!.look
  const dx = x - b.x, dy = y - b.y, delta = Math.atan2(dx, dy) - b.yaw
  const angle = Math.atan2(Math.sin(delta), Math.cos(delta))
  const k = 1 - Math.exp(-dt * 5)
  b.yaw += angle * k
  b.lookYaw += (clamp(-angle, -0.85, 0.85) - b.lookYaw) * k
  b.lookPitch += (clamp(Math.atan2(z - b.h - 1.6 * b.scale, Math.hypot(dx, dy)), -0.65, 0.6) - b.lookPitch) * k
}
