import type * as THREE from 'three'
import type { Layer } from '../core/data'
import type { Mood } from '../render/atmosphere'
import type { Fields } from '../render/lighting'

/** 'now' is the town as you walk through it; the others are single moments of its past. */
export type Moment = '1520' | '1697'
export type Era = 'now' | Moment

/** One moment of the past, built and ready to be shown. */
export interface Past {
  group: THREE.Group
  /** Whether the houses of today are still standing around it. */
  houses: boolean
  layer: Layer; fields: Fields; facade: THREE.Texture
  segs: [number, number, number, number][]; circles: [number, number, number][]
  /** Beyond this circle the past is lost in mist. */
  fence: { x: number; y: number; r: number }
  mood: Mood; hour: number
  /** What happens there comes in acts; a story, or simply time, moves on to the next. */
  act: number; setAct(n: number, now?: boolean): void
  /** Another light for some of the acts. */
  moods?: Partial<Record<number, { mood: Mood; hour: number }>>
  /** While a story is being read, nothing moves on by itself. */
  hold?: boolean
  /** Moves whatever moves. Returns how strongly a fire burns, 0 to 1. */
  update(dt: number, t: number, cam: THREE.PerspectiveCamera): number
}
