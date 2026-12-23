// Loads the generated city and offers fast lookups. World axes: x = east, y = up, z = south (north is -z).
export interface RoofFace { s: number; d: [number, number]; v: number[]; t: number[] }
export interface Building {
  id: string; seed: number; name?: string; lm?: string; rings: [number, number][][]; flags: number[][]
  base: number; low: number; eave: number; lv: number; col?: string; brick: boolean; roof: 'tile' | 'metal' | 'copper'; mans: number; rz: number
  rf: RoofFace[]; gab: number[]; chim: number[]; dorm: number[]; year?: string
  doors: [number, number, number, number][]; shops: [number, number, number, number][]
}
export interface Part { id: number; rings: [number, number][][]; h: number; min: number; rh: number; shape?: string; dir?: number; rf: RoofFace[] }
export interface CityData {
  raster: { n: number; x0: number; y0: number }; wide: { n: number; c: number; x0: number; y0: number; gn: number; gc: number }
  buildings: Building[]; parts: Record<string, Part[]>
  lamps: [number, number, number, number, number][]; trees: [number, number, number][]
  stairs: { p: [number, number][]; a: number; b: number; n: number; w: number; name?: string; L: number }[]
  streets: { name: string; l: [number, number][][] }[]
  shore: [number, number, number, number][]
  backdrop: [number, number, number, number[], 0 | [number[], number[]][]][]
  bridges: { p: [number, number][]; w: number; l: number; name?: string }[]
}

/** What differs from one time to another: how high things stand, how much sky and lantern light reaches the street, and what it is paved with. */
export interface Layer { roof: Int16Array; svf: Uint8Array; lamp: Uint8Array; asphalt: Uint8Array; slab: Uint8Array; grass: Uint8Array }
export class City {
  readonly n: number; readonly x0: number; readonly y0: number
  constructor(readonly d: CityData, readonly terrain: Int16Array, public roof: Int16Array, public svf: Uint8Array, public lamp: Uint8Array,
    readonly shore: Uint8Array, public asphalt: Uint8Array, public slab: Uint8Array, public grass: Uint8Array, readonly wideGround: Int16Array, readonly wideShore: Uint8Array) {
    this.n = d.raster.n; this.x0 = d.raster.x0; this.y0 = d.raster.y0
  }
  layer(): Layer { return { roof: this.roof, svf: this.svf, lamp: this.lamp, asphalt: this.asphalt, slab: this.slab, grass: this.grass } }
  /** Everything that asks the town about itself gets answers from another time from now on. */
  use(l: Layer) { Object.assign(this, l) }
  /** Bilinear ground height at map coordinates (east, north). */
  ground(x: number, north: number): number {
    const n = this.n, t = this.terrain
    const u = Math.max(0, Math.min(n - 1.001, x - this.x0 - 0.5)), v = Math.max(0, Math.min(n - 1.001, north - this.y0 - 0.5))
    const i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * n + i
    return ((t[k] * (1 - f) + t[k + 1] * f) * (1 - g) + (t[k + n] * (1 - f) + t[k + n + 1] * f) * g) / 100
  }
  cell(x: number, north: number): number {
    const i = Math.floor(x - this.x0), j = Math.floor(north - this.y0)
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i
  }
  roofAt(x: number, north: number): number { const k = this.cell(x, north); return k < 0 ? 0 : this.roof[k] / 100 }
  skyAt(x: number, north: number): number { const k = this.cell(x, north); return k < 0 ? 1 : this.svf[k] / 255 }
  shoreAt(x: number, north: number): number { const k = this.cell(x, north); return k < 0 ? -12 : this.shore[k] / 255 * 24 - 12 }
}

export async function loadCity(progress: (f: number) => void): Promise<City> {
  const base = import.meta.env.BASE_URL + 'data/'
  const grab = async (url: string, w0: number, w1: number) => {
    const r = await fetch(url)
    if (!r.ok || !r.body) throw new Error(`Could not load ${url} (${r.status})`)
    const total = Number(r.headers.get('content-length')) || 0, reader = r.body.getReader(), parts: Uint8Array[] = []
    let got = 0
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (total) progress(w0 + (w1 - w0) * Math.min(1, got / total)) }
    const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length }
    return out
  }
  const js = await grab(base + 'city.json', 0, 0.3), bin = await grab(base + 'fields.bin', 0.3, 1)
  const d = JSON.parse(new TextDecoder().decode(js)) as CityData
  const N = d.raster.n ** 2, G = d.wide.gn ** 2, W = d.wide.n ** 2, buf = bin.buffer
  let o = 0
  const i16 = (n: number) => { const a = new Int16Array(buf, o, n); o += n * 2; return a }, u8 = (n: number) => { const a = new Uint8Array(buf, o, n); o += n; return a }
  const terrain = i16(N), roof = i16(N), svf = u8(N), lamp = u8(N), shore = u8(N), asph = u8(N), slab = u8(N), grass = u8(N)
  return new City(d, terrain, roof, svf, lamp, shore, asph, slab, grass, i16(G), u8(W))
}

export const hash = (n: number): number => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
