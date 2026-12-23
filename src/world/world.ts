import * as THREE from 'three'
import type { City, Layer } from '../core/data'
import { HAND } from '../core/device'
import { Pacer } from '../core/pace'
import { XMAS } from '../core/season'
import { Folk } from '../people/folk'
import { Atmosphere } from '../render/atmosphere'
import { type Fields, G, makeFields, SunField, useFields } from '../render/lighting'
import { Post } from '../render/post'
import { Sky } from '../render/sky'
import { Footprints, Snowfall } from '../render/snow'
import { makeTextures } from '../render/textures'
import type { Era, Moment, Past } from '../time/era'
import { castle1697 } from '../time/castle1697'
import { PX } from '../time/smoke'
import { town1520 } from '../time/town1520'
import { buildBackdrop, buildCity } from './buildings'
import { buildChristmas } from './christmas'
import { type Plan, planChristmas } from './christmas-plan'
import { buildLandmarks, type Seat } from './landmarks'
import { makeMaterials } from './materials'
import { buildBirds, buildLamps, buildTrees } from './props'
import { buildTerrain, buildWater } from './terrain'

/** Owns the scene, the light and the frame. */
export class World {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(62, 1, 0.08, 5000); readonly atmos = new Atmosphere(); readonly post: Post
  readonly circles: [number, number, number][] = []; readonly seats: Seat[] = []; readonly folk = new Folk()
  /** Where things stand at Christmas, or null in summer. */
  plan: Plan | null = null; readonly prints = XMAS ? new Footprints() : null; snowfall: Snowfall | null = null; private px = { value: 600 }
  /** Whether the sun is up enough for anybody to have a shadow. */
  get sunny() { return this.atmos.sunI > 0.01 }
  private sun = new THREE.DirectionalLight(0xffffff, 1); private sky: Sky; private field!: SunField; private ranged: THREE.Object3D[] = []; private anims: ((t: number) => void)[] = []; private envHour = -99; private shAt = new THREE.Vector3(1e9, 0, 0); private lampIdx: THREE.Vector4[] = []
  /** A lighter picture: for phones, and for the lowest quality. */
  lean = HAND
  /** The sharpness to start with: a phone begins a little lower, or where it ended last time. */
  best = HAND ? 1.25 : 1.5; pixelRatio = Math.min(devicePixelRatio, this.best); private slow = 0; private good = 0; private tried = 0; private patience = 12; autoQuality = true; frameMs = 16; readonly pacer = new Pacer(HAND)
  /** True while the view is at rest, the best moment to change the sharpness unnoticed. */
  calm = true

  constructor(canvas: HTMLCanvasElement) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false
    this.sky = new Sky(r); this.scene.add(this.sky.mesh); this.post = new Post(r, this.scene, this.camera, HAND)
  }
  private colors = new Map<string, [number, number, number]>()
  /** The time you are in, and the moments of the past you can go to. */
  era: Era = 'now'; readonly pasts: Partial<Record<Moment, Past>> = {}; private present!: { layer: Layer; fields: Fields; facade: THREE.Texture; hour: number }; private city!: City; private houses!: THREE.Object3D; private modern: THREE.Object3D[] = []
  /** What the town of today knows about its ground and roofs. */
  get today0() { return this.present.layer }
  get past(): Past | null { return this.era === 'now' ? null : this.pasts[this.era] ?? null }
  /** Things that belong to today only, and are gone when you look at the past. */
  today(...o: THREE.Object3D[]) { for (const q of o) { this.scene.add(q); this.modern.push(q) } }
  colour(id: string) { const c = this.colors.get(id); return c ? new THREE.Color(...c).getStyle() : '#b9a88c' }
  async build(city: City, tick: (label: string, f: number) => Promise<void>) {
    if (XMAS) { this.plan = planChristmas(city); this.circles.push(...this.plan.circles) }
    this.city = city; const fields = makeFields(city), layer = city.layer(); useFields(fields)
    await tick('Cutting cobblestones', 0.1)
    const tx = makeTextures(Math.min(8, this.renderer.capabilities.getMaxAnisotropy())); G.uNoise.value = tx.noise
    const mat = makeMaterials(tx), colors = this.colors
    await tick('Raising the houses', 0.25)
    const c = buildCity(city, mat, colors); this.scene.add(this.houses = c.group); const wings = buildCity(city, mat, colors, true); this.today(wings.group); this.ranged.push(...wings.ranged); this.ranged.push(...c.ranged)
    await tick('Building the palace and the churches', 0.5)
    const lm = buildLandmarks(city, mat, colors); this.today(lm.group); this.anims.push(...lm.anims); this.circles.push(...lm.circles); this.seats.push(...lm.seats); this.ranged.push(...lm.ranged)
    const facade = facadeMap(city, colors); G.uFacade.value = facade; this.present = { layer, fields, facade, hour: this.atmos.hour }
    await tick('Laying the streets', 0.65)
    this.scene.add(buildTerrain(city, mat), buildWater(tx)); this.today(buildBackdrop(city, mat))
    await tick('Lighting the lanterns', 0.8)
    const l = buildLamps(city, mat); this.today(l.group, buildTrees(city, mat)); this.ranged.push(...l.ranged); this.scene.add(buildBirds())
    if (this.plan) { await tick('Dressing the Christmas tree', 0.84); const x = await buildChristmas(city, mat, this.plan, c.spots, this.px); this.today(x.group); this.ranged.push(...x.ranged); this.snowfall = new Snowfall(this.px); this.today(this.snowfall.mesh) }
    await tick('Remembering the year 1520', 0.86); const old = new THREE.DataTexture(new Uint8Array([150, 104, 78, 255]), 1, 1); old.colorSpace = THREE.SRGBColorSpace; old.needsUpdate = true; const rest = () => new Promise<void>(r => setTimeout(r))
    this.pasts['1520'] = await town1520(city, mat, old, rest)
    await tick('Remembering the old castle', 0.89); this.pasts['1697'] = await castle1697(city, mat, rest); this.pasts['1697'].facade = facade
    for (const p of Object.values(this.pasts)) { p.group.visible = false; p.group.userData.past = true; this.scene.add(p.group) }
    this.lampIdx = city.d.lamps.map(([x, y, z]) => new THREE.Vector4(x, z, -y, 1))
    this.field = new SunField(city.n)
    const s = this.sun; s.castShadow = true; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.05; s.shadow.radius = 2.2
    s.shadow.camera.near = 1; s.shadow.camera.far = 520; this.scene.add(s, s.target); this.lighten(this.lean)
    // mouldings, dormers and lamp posts: many triangles for small shadows, which a phone does without
    for (const o of [this.houses, ...this.modern]) o.traverse(q => { if (q instanceof THREE.Mesh && q.castShadow && [mat.trim, mat.joinery, mat.iron].includes(q.material)) this.small.push(q) }); for (const q of this.small) q.castShadow = !this.lean
    this.scene.environmentIntensity = 1.45; this.setHour(this.atmos.hour)
    await tick('Waking up the town', 0.88); await this.folk.ready; this.scene.add(this.folk.group)
    await tick('Warming up the light', 0.92)
    this.resize(); this.camera.position.set(0, 16, 20); await this.renderer.compileAsync(this.scene, this.camera)
    await tick('Opening the gates', 1)
  }
  /** Goes to another time: the houses, the light, the weather and everything the town knows about itself change at once. */
  enter(e: Era) {
    if (this.era === 'now') this.present.hour = this.atmos.hour; this.era = e; const p = this.past, n = this.present; for (const o of this.modern) o.visible = !p; this.houses.visible = !p || p.houses; for (const q of Object.values(this.pasts)) { q.group.visible = q === p; if (q === p) this.scene.add(q.group); else this.scene.remove(q.group) }
    this.city.use(p ? p.layer : n.layer); useFields(p ? p.fields : n.fields); G.uFacade.value = p ? p.facade : n.facade; G.uSnow.value = !p && XMAS ? 1 : 0; G.uPast.value = p ? (e === '1697' ? 2 : 1) : 0; G.uWet.value = p ? (e === '1520' ? 0.32 : 0.05) : XMAS ? 0.24 : 0.45; G.uFire.value.w = G.uBurn.value.w = 0; this.fire = 0; if (p) p.setAct(0, true)
    this.atmos.mood = p ? p.mood : null; this.setHour(p ? p.hour : n.hour); this.envHour = -99; this.shAt.set(1e9, 0, 0); this.field.update(this.renderer, true); this.post.settle()
  }
  /** Moves the past on to another act, with the light that belongs to it. */
  act(n: number, now = false) {
    const p = this.past; if (!p || p.act === n) return; const was = p.moods?.[p.act], m = p.moods?.[n]; p.setAct(n, now); if (was === m) return
    this.atmos.mood = m?.mood ?? p.mood; this.setHour(m?.hour ?? p.hour); this.envHour = -99; this.shAt.set(1e9, 0, 0); this.field.update(this.renderer, true); this.post.settle()
  }
  setHour(h: number) {
    const a = this.atmos; a.set(h); G.uCover.value = a.cover
    G.uSunDir.value.copy(a.sun); G.uSunCol.value.copy(a.sunColor).multiplyScalar(a.sunI); G.uZen.value.copy(a.zenith); G.uHor.value.copy(a.horizon); G.uGlow.value.copy(a.glow); G.uCloud.value.copy(a.cloud); G.uFog.value = a.fog; G.uMist.value = a.mist; G.uLamp.value = a.lamp; G.uAmb.value = a.ambient
    const alt = a.altitude; G.uNight.value = THREE.MathUtils.smoothstep(-alt, -6, 6); G.uLit.value = THREE.MathUtils.smoothstep(-alt, -5, 5) * (h > 23 ? 0.52 - (h - 23) * 0.24 : h < 5 ? 0.12 : 0.52)
    if (a.mood) G.uLit.value = 0
    this.sun.color.copy(a.sunColor); this.sun.intensity = a.sunI; this.post.exposure = a.exposure
    this.post.bloom.intensity = 0.7 + a.lamp * 0.35; this.post.key = a.mood ? (this.era === '1520' ? 0.31 : 0.24) : 0.2 - 0.115 * G.uNight.value
  }
  private small: THREE.Object3D[] = []
  /** Switches between the full picture and the lighter one. Call resize after it. */
  private lighten(on: boolean) {
    this.lean = on; this.post.lean = on; this.folk.lean = on; G.uLean.value = on ? 1 : 0; if (this.snowfall) this.snowfall.lean = on; for (const q of this.small) q.castShadow = !on
    // the detailed shadow map: beyond it, the softer sun field takes over
    const s = this.sun.shadow, o = s.camera, R = on ? 58 : 78; s.mapSize.setScalar(on ? 2048 : 4096); s.map?.dispose(); s.map = null; o.left = o.bottom = -R; o.right = o.top = R; o.updateProjectionMatrix(); G.uShadowC.value.z = on ? 40 : 60; G.uShadowC.value.w = on ? 52 : 74; this.shAt.set(1e9, 0, 0)
  }
  /** Picture quality: auto keeps motion smooth by itself. */
  setQuality(q: string) {
    this.autoQuality = q === 'auto'; const dpr = devicePixelRatio
    this.pixelRatio = q === 'low' ? Math.min(dpr, 0.75) : q === 'medium' ? Math.min(dpr, 1) : q === 'high' ? Math.min(dpr, 2) : Math.min(dpr, this.best)
    const lean = q === 'low' || (HAND && q !== 'high'); if (lean !== this.lean) this.lighten(lean)
    this.slow = this.good = this.tried = 0; this.patience = 12; this.pacer.reset(); this.resize()
  }
  resize() { const w = innerWidth, h = innerHeight; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setPixelRatio(this.pixelRatio); this.renderer.setSize(w, h, false); this.post.resize(w, h) }
  /** Keeps motion smooth by trading resolution when the graphics chip falls behind, and carefully tries for more when it keeps up. */
  /** Set while the town changes over, when a slow picture says nothing about the graphics chip. */
  busy = false; /** How strongly something burns, 0 to 1. */ fire = 0
  private adapt(dt: number) {
    if (dt > 0.09 || this.busy) return // a throttled or hidden page says nothing about the GPU
    const ms = dt * 1000, p = this.pacer, top = Math.min(devicePixelRatio, p.half ? 1.1 : 1.5), low = 0.8; this.frameMs += (ms - this.frameMs) * 0.05; if (!this.autoQuality || document.hidden || !p.full) return
    if (this.frameMs > p.goal * 1.07) { this.slow += dt; this.good = 0 } else { this.slow = Math.max(0, this.slow - dt * 0.5); this.good += dt }
    if (this.slow > 0.7 && this.pixelRatio > low) {
      // if the last step up is what failed, wait longer before trying it again
      if (this.tried > 0) { this.patience = Math.min(this.patience * 3, 600); this.tried = 0 }
      this.sharpen(Math.max(low, this.pixelRatio - (this.frameMs > p.goal * 1.35 ? 0.25 : 0.1)))
    } else if (this.slow > 1.2 && HAND && !p.half) { p.half = true; this.slow = this.good = 0; this.frameMs = p.goal } // thirty even pictures a second look calmer than forty uneven ones
    else if (this.good > this.patience && this.pixelRatio < top && this.calm) { this.sharpen(Math.min(top, this.pixelRatio + 0.1)); this.tried = 8 }
    if (this.tried > 0) this.tried -= dt
  }
  private sharpen(r: number) { this.pixelRatio = this.best = r; this.slow = this.good = 0; this.frameMs = this.pacer.goal; this.resize() }
  /** Draws the whole town once behind the title, so nothing has to be prepared the first time you turn towards it. */
  warm() {
    for (const p of Object.values(this.pasts)) for (const t of [p.fields.heights, p.fields.a, p.fields.b, p.facade]) this.renderer.initTexture(t)
    const was: [THREE.Object3D, boolean, boolean][] = []; this.scene.traverse(o => { was.push([o, o.frustumCulled, o.visible]); o.frustumCulled = false; if (o.userData.range || o.userData.past) o.visible = true })
    this.post.keep(this.camera.position); this.folk.warm(this.renderer, () => this.post.render(0)); this.post.kept(); for (const [o, f, v] of was) { o.frustumCulled = f; o.visible = v }
    for (const p of Object.values(this.pasts)) this.scene.remove(p.group) // ready, and out of the way until you go there
    // the town stands still, so where everything is needs to be worked out only once
    this.scene.updateMatrixWorld(true); for (const p of Object.values(this.pasts)) p.group.updateMatrixWorld(true); this.scene.matrixWorldAutoUpdate = false
  }
  frame(dt: number, t: number, focus: THREE.Vector3) {
    const a = this.atmos, cp = this.camera.position; G.uTime.value = t; this.renderer.info.reset(); this.adapt(dt)
    this.sky.mesh.position.copy(cp); this.sky.mesh.updateMatrixWorld()
    const envNow = Math.abs(a.hour - this.envHour); if (envNow > 0.04) { this.sky.updateEnvironment(this.scene); this.envHour = a.hour }
    if (a.sunI > 0.01) this.field.update(this.renderer)
    // the detailed shadow map follows the walker in half-metre steps
    const moved = Math.hypot(focus.x - this.shAt.x, focus.z - this.shAt.z)
    if (moved > (this.lean ? 10 : 5) || envNow > 0.04) { this.shAt.copy(focus); const s = this.sun, y = focus.y; s.target.position.set(focus.x, y, focus.z); s.position.copy(s.target.position).addScaledVector(a.sun, 260); s.target.updateMatrixWorld(); s.updateMatrixWorld(); G.uShadowC.value.x = focus.x; G.uShadowC.value.y = focus.z; this.renderer.shadowMap.needsUpdate = a.sunI > 0.01 }
    for (const o of this.ranged) { const u = o.userData; o.visible = Math.hypot(u.cx - cp.x, u.cz - cp.z) < (this.lean && u.range < 500 ? u.range * 0.4 + 48 : u.range + 52) }
    if (a.lamp > 0.01) { const near = this.lampIdx.map(l => [(l.x - cp.x) ** 2 + (l.z - cp.z) ** 2, l] as const).filter(q => q[0] < 1600).sort((p, q) => p[0] - q[0]); for (let i = 0; i < 8; i++) { const q = near[i], v = G.uLampPos.value[i]; if (q) v.set(q[1].x, q[1].y, q[1].z, 1 - THREE.MathUtils.smoothstep(Math.sqrt(q[0]), 26, 40)); else v.set(0, -999, 0, 0) } }
    for (const f of this.anims) f(t)
    this.px.value = PX.value = this.renderer.domElement.height * 0.5 * this.camera.projectionMatrix.elements[5]; const past = this.past; if (past) { this.fire = past.update(dt, t, this.camera); past.group.updateMatrixWorld() } else this.prints?.update(this.renderer, focus.x, focus.z)
    this.folk.end(this.renderer, focus, a.sun, a.sunI)
    this.camera.updateMatrixWorld(); this.post.mist.update(); this.post.render(dt)
  }
}

/** A map of façade colours, so puddles and the harbour can mirror the right houses. */
function facadeMap(city: City, colors: Map<string, [number, number, number]>) {
  const n = city.n, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d')!; x.fillStyle = '#8a7760'; x.fillRect(0, 0, n, n); x.lineWidth = 2.5; x.lineJoin = 'round'
  for (const b of city.d.buildings) { const q = colors.get(b.id); if (!q) continue; const h = new THREE.Color(...q).getStyle(); x.fillStyle = x.strokeStyle = h; x.beginPath(); for (const r of b.rings.slice(0, 1)) r.forEach((p, i) => { const X = p[0] - city.x0, Y = n - (p[1] - city.y0); if (i) x.lineTo(X, Y); else x.moveTo(X, Y) }); x.closePath(); x.fill(); x.stroke() }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t
}
