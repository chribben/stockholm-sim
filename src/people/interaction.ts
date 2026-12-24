import { Vector3, type PerspectiveCamera } from 'three'
import type { Person } from './crowd'
import type { Body } from './pose'
import type { Plan } from '../world/christmas-plan'

export const faceHeight = (b: Body) => b.h + (1.63 - 0.38 * b.sit) * b.scale

type Position = { x: number; y: number; h: number; yaw: number }
type Sight = (from: number[], to: number[]) => boolean
const point = new Vector3()

/** The player and camera can be several metres apart. Check both sightlines, and
 * favour the person being looked at over someone brushing past your shoulder. */
export function findSpeaker(people: Person[], eye: Position, camera: PerspectiveCamera, clear: Sight,
  stalls: Plan['stalls'] | undefined, act: number, previous: Person | null) {
  const sx = Math.sin(eye.yaw), sy = Math.cos(eye.yaw), c = camera.position
  let best: Person | null = null, score = Infinity
  for (const p of people) {
    if (!p.row || !p.on || p.fade * p.veil < 0.6 || (p.acts !== undefined && !(p.acts & (1 << act)))) continue
    const b = p.body, dx = b.x - eye.x, dy = b.y - eye.y, d2 = dx * dx + dy * dy
    if (d2 > (p === previous ? 4.5 : 4) ** 2 || d2 < 0.1) continue
    const d = Math.sqrt(d2), facing = (dx * sx + dy * sy) / d
    if (facing < 0.46) continue
    if (b.sit && dx * Math.sin(b.yaw) + dy * Math.cos(b.yaw) > 0) continue
    if (p.front && (dx * p.front[0] + dy * p.front[1] > -0.68 * d ||
      (c.x - b.x) * p.front[0] - (c.z + b.y) * p.front[1] < 0.3)) continue
    const z = faceHeight(b)
    point.set(b.x, z, -b.y).project(camera)
    if (point.z > 1 || point.z < -1 || Math.abs(point.x) > 0.87 || Math.abs(point.y) > 0.78) continue
    const weight = d * 0.22 + (1 - facing) * 2.4 + Math.abs(point.x) + 0.25 * Math.abs(point.y)
      - (p === previous ? 0.20 : 0) - (p.front ? 0.21 : 0)
    if (weight >= score || !clear([eye.x, eye.y, eye.h + 1.65], [b.x, b.y, z]) ||
        !clear([c.x, -c.z, c.y], [b.x, b.y, z])) continue
    // Market huts are props, so do not appear in the city's roof grid.
    if (stalls?.some(s => {
      if (p.front && (s.x - b.x) ** 2 + (s.y - b.y) ** 2 < 0.5 ** 2) return false
      const x = s.x - eye.x, y = s.y - eye.y, t = (x * dx + y * dy) / d2
      return t > 0 && t < 1 && Math.abs(x * dy - y * dx) < d * 0.95
    })) continue
    best = p
    score = weight
  }
  return best
}
