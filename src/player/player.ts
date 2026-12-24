import * as THREE from 'three'
import { clamp, lerp, smooth, type City } from '../core/data'
import { stride } from '../people/pose'
import { sampleStick } from './stick'

type Seg = [number, number, number, number]
const EYE = 1.68, RADIUS = 0.3, WALK = 3.6, RUN = 7.6, NONE: [number, number, number][] = []
export type View = 'third' | 'first'

/** Walking on the real street grid, seen from behind or through your own eyes, with collisions against every wall and the quay edge. */
/** Moves a value towards its goal without ever changing speed abruptly. */
function spring(x: number, v: number, to: number, w: number, dt: number): [number, number] { const d = x - to, j = v + w * d, e = Math.exp(-w * dt); return [to + (d + j * dt) * e, (v - w * j * dt) * e] }

export class Player {
  x = 16; y = -6                         // map coordinates (east, north)
  yaw = 0; pitch = 0                     // yaw 0 = north, positive = turning right
  heading = 0; phase = 0; lean = 0; turning = 0; h = 0  // the body: where it faces, where it is in its stride
  view: View = 'third'; zoom = 3.3; pace = 1; private mix = 1; private reach = 3.3; private off = 0.4; private offV = 0; private reachV = 0; private lead = 0; private still = 9; private snap = true; private ch = 0
  private active = false
  get enabled() { return this.active }
  set enabled(value: boolean) { this.active = value; if (!value) this.stop() }
  speed = 0; private vx = 0; private vy = 0; private tYaw = 0; private tPitch = 0
  private keys = new Set<string>(); private grid = new Map<string, Seg[]>(); private readonly grids: Record<string, { grid: Map<string, Seg[]>; circles: [number, number, number][] }> = {}
  private stick = { x: 0, y: 0, run: false }
  private drag: { id: number; x: number; y: number } | null = null
  private joy: { id: number; radius: number; x: number; y: number } | null = null
  onStep: (running: boolean) => void = () => {}; onView: (v: View) => void = () => {}
  /** People you can bump into: x, y, radius. */
  bodies: () => Iterable<[number, number, number]> = () => []
  sensitivity = 1; reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  circles: [number, number, number][] = []
  /** Where another time ends: beyond this circle the past is lost in mist. */
  fence: { x: number; y: number; r: number } | null = null

  constructor(readonly cam: THREE.PerspectiveCamera, readonly city: City, private el: HTMLElement, private joystick: HTMLElement) {
    for (const b of city.d.buildings) for (const r of b.rings) for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length]; this.addSeg([a[0], a[1], c[0], c[1]]) }
    for (const s of city.d.shore) this.addSeg(s)
    this.grids.now = { grid: this.grid, circles: this.circles }
    this.h = city.ground(this.x, this.y)
    addEventListener('keydown', e => {
      if (!this.enabled || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof Element && e.target.closest('input, select, summary')) return
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return
      this.keys.add(e.code)
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault()
    })
    addEventListener('keyup', e => this.keys.delete(e.code))
    addEventListener('blur', () => this.stop())
    addEventListener('resize', () => this.releaseStick())
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.stop() })
    el.addEventListener('wheel', e => { if (!this.enabled) return; e.preventDefault(); const d = clamp(e.deltaY, -60, 60) * 0.006; if (this.view === 'first') { if (d > 0.05) { this.zoom = 1.7; this.look('third') } } else if (this.zoom + d < 1.5) this.look('first'); else this.zoom = clamp(this.zoom + d, 1.5, 7) }, { passive: false })
    document.addEventListener('mousemove', e => { if (this.locked && this.enabled) this.turn(e.movementX * 0.0021, e.movementY * 0.0021) })
    el.addEventListener('pointerdown', e => {
      if (!this.enabled) return
      if (e.pointerType === 'touch') {
        const box = this.joystick.getBoundingClientRect(), radius = box.width / 2
        const x = box.left + radius, y = box.top + radius
        // With the HUD hidden, keep the old free-standing left thumb control.
        if (radius ? Math.hypot(e.clientX - x, e.clientY - y) <= radius + 5 : e.clientX < innerWidth * 0.42) {
          if (this.joy) return
          this.joy = { id: e.pointerId, x: radius ? x : e.clientX, y: radius ? y : e.clientY, radius: radius || 96 }
          el.setPointerCapture(e.pointerId)
          this.joystick.classList.add('held')
          this.moveStick(e)
          return
        }
        if (this.drag) return
      }
      if (this.locked) return
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId)
    })
    el.addEventListener('pointermove', e => {
      if (this.joy?.id === e.pointerId) this.moveStick(e)
      else if (this.drag?.id === e.pointerId) { const k = e.pointerType === 'touch' ? 0.0052 : 0.0040; this.turn(-(e.clientX - this.drag.x) * k, -(e.clientY - this.drag.y) * k); this.drag.x = e.clientX; this.drag.y = e.clientY }
    })
    const up = (e: PointerEvent) => {
      if (this.drag?.id === e.pointerId) this.drag = null
      if (this.joy?.id === e.pointerId) this.releaseStick()
    }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up)
  }
  private moveStick(e: PointerEvent) {
    const { x, y, radius } = this.joy!
    const sample = sampleStick(e.clientX - x, e.clientY - y, radius, this.stick.run)
    this.stick = sample
    this.joystick.style.setProperty('--shift-x', `${sample.dx}px`)
    this.joystick.style.setProperty('--shift-y', `${sample.dy}px`)
    this.joystick.classList.toggle('running', sample.run)
  }
  private releaseStick() {
    if (!this.joy) return
    this.joy = null
    this.stick = { x: 0, y: 0, run: false }
    this.joystick.classList.remove('held', 'running')
  }
  /** True when neither you nor the view is moving. */
  get calm() { return this.speed < 0.1 && Math.abs(this.tYaw - this.yaw) + Math.abs(this.tPitch - this.pitch) < 0.002 && this.still > 0.5 }
  /** True while you look through your own eyes, so the body is not drawn. */
  get inside() { return this.view === 'first' && this.mix < 0.04 }
  get locked() { return document.pointerLockElement === this.el }
  /** Mouse capture is a progressive enhancement; dragging always works. */
  async lock() { try { await (this.el.requestPointerLock() as unknown as Promise<void> | undefined) } catch { /* dragging to look still works */ } }
  unlock() { if (this.locked) document.exitPointerLock() }
  /** Let go of the walking controls when a conversation interrupts a step. */
  stop() {
    this.keys.clear()
    this.drag = null
    this.releaseStick()
    this.vx = this.vy = this.speed = this.lean = this.turning = 0
    this.tYaw = this.yaw
    this.tPitch = this.pitch
  }
  /** Switches between seeing yourself and seeing through your own eyes. */
  look(v: View) { if (this.view === v) return; this.view = v; if (v === 'third') this.zoom = Math.max(this.zoom, 1.7); this.onView(v) }
  private turn(dx: number, dy: number) { this.still = 0; this.tYaw += dx * this.sensitivity; this.tPitch = clamp(this.tPitch - dy * this.sensitivity, -1.25, 1.35) }
  private addSeg(s: Seg) { const G = 8; for (let i = Math.floor((Math.min(s[0], s[2]) - 1) / G); i <= Math.floor((Math.max(s[0], s[2]) + 1) / G); i++) for (let j = Math.floor((Math.min(s[1], s[3]) - 1) / G); j <= Math.floor((Math.max(s[1], s[3]) + 1) / G); j++) { const k = i + ',' + j; const a = this.grid.get(k); if (a) a.push(s); else this.grid.set(k, [s]) } }
  /** The walls and other obstacles of another time. */
  addTime(era: string, segs: Seg[], circles: [number, number, number][]) { const g = this.grid; this.grid = new Map(); for (const s of segs) this.addSeg(s); for (const s of this.city.d.shore) this.addSeg(s); this.grids[era] = { grid: this.grid, circles }; this.grid = g }
  enterTime(era: string, fence: Player['fence']) { const q = this.grids[era]; this.grid = q.grid; this.circles = q.circles; this.fence = fence; this.raysAt = ''; this.keys.clear() }
  /** Is there room to stand here? */
  free(x: number, y: number) { const k = this.city.cell(x, y); if (k < 0 || this.city.roof[k] - this.city.terrain[k] >= 150) return false; const [u, v] = this.resolve(x, y); return Math.hypot(u - x, v - y) < 0.05 }
  /** Steps out of whatever stands here in this time, to the nearest free spot. */
  unstick() { if (this.free(this.x, this.y)) return; for (let r = 0.4; r < 24; r += 0.4) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + r, x = this.x + Math.cos(a) * r, y = this.y + Math.sin(a) * r; if (this.free(x, y)) { this.place(x, y, this.yaw, this.pitch); return } } }
  place(x: number, y: number, yaw: number, pitch = 0) { this.x = x; this.y = y; this.yaw = this.tYaw = yaw; this.pitch = this.tPitch = pitch; this.heading = yaw; this.vx = this.vy = this.speed = 0; this.h = this.ch = this.city.ground(x, y); this.snap = true }
  private round = new Map<string, [number, number, number][]>(); private sorted: unknown = null; private count = -1
  /** Sorts the round obstacles by place, so only those close by are looked at. */
  private sort() { this.sorted = this.circles; this.count = this.circles.length; this.round.clear(); for (const c of this.circles) { const R = c[2] + RADIUS + 0.5; for (let i = Math.floor((c[0] - R) / 8); i <= Math.floor((c[0] + R) / 8); i++) for (let j = Math.floor((c[1] - R) / 8); j <= Math.floor((c[1] + R) / 8); j++) { const k = i + ',' + j, a = this.round.get(k); if (a) a.push(c); else this.round.set(k, [c]) } } }
  /** Moves out of any wall; returns the resolved position. */
  resolve(x: number, y: number): [number, number] {
    for (let it = 0; it < 4; it++) {
      let hit = false
      for (const s of this.grid.get(Math.floor(x / 8) + ',' + Math.floor(y / 8)) ?? []) {
        const dx = s[2] - s[0], dy = s[3] - s[1], t = clamp(((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy || 1)), px = x - s[0] - dx * t, py = y - s[1] - dy * t, d = Math.hypot(px, py)
        if (d < RADIUS && d > 1e-5) { x += px / d * (RADIUS - d); y += py / d * (RADIUS - d); hit = true }
      }
      if (this.sorted !== this.circles || this.count !== this.circles.length) this.sort()
      for (const [cx, cy, r] of this.round.get(Math.floor(x / 8) + ',' + Math.floor(y / 8)) ?? NONE) { const px = x - cx, py = y - cy, d = Math.hypot(px, py), R = r + RADIUS; if (d < R && d > 1e-5) { x = cx + px / d * R; y = cy + py / d * R; hit = true } }
      if (!hit) break
    }
    const F = this.fence; if (F) { const px = x - F.x, py = y - F.y, d = Math.hypot(px, py); if (d > F.r) { x = F.x + px / d * F.r; y = F.y + py / d * F.r } }
    return [x, y]
  }
  move(dx: number, dy: number) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.2)), F = this.fence
    for (let i = 0; i < n; i++) {
      const p = this.resolve(this.x + dx / n, this.y + dy / n)
      // sliding along the edge of the mist must not lead through a house
      if (F && Math.hypot(p[0] - F.x, p[1] - F.y) > F.r - 0.01) { this.fence = null; const q = this.resolve(p[0], p[1]); this.fence = F; if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.01) return }
      if (this.through(this.x, this.y, p[0], p[1])) return
      [this.x, this.y] = p
    }
  }
  /** Would this step lead through a wall? Something round standing close to one could push you that far. */
  private through(x: number, y: number, u: number, v: number) {
    for (const s of this.grid.get(Math.floor(x / 8) + ',' + Math.floor(y / 8)) ?? []) { const side = (px: number, py: number) => (s[2] - s[0]) * (py - s[1]) - (s[3] - s[1]) * (px - s[0]), a = side(x, y), b = side(u, v); if (a * b >= 0) continue; const k = a / (a - b), X = x + (u - x) * k, Y = y + (v - y) * k, L = (s[2] - s[0]) ** 2 + (s[3] - s[1]) ** 2 || 1, t = ((X - s[0]) * (s[2] - s[0]) + (Y - s[1]) * (s[3] - s[1])) / L; if (t >= 0 && t <= 1) return true }
    return false
  }
  /** Distance to the nearest wall, up to a metre. */
  private wall(x: number, y: number) { let d = 1; for (const s of this.grid.get(Math.floor(x / 8) + ',' + Math.floor(y / 8)) ?? []) { const dx = s[2] - s[0], dy = s[3] - s[1], t = clamp(((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy || 1)); d = Math.min(d, Math.hypot(x - s[0] - dx * t, y - s[1] - dy * t)) } return d }
  /** How far the camera can go from a point in some direction before it meets a wall, a monument or the ground. */
  private room(px: number, py: number, pz: number, dx: number, dy: number, dz: number, L: number) {
    const shut = (d: number) => {
      const x = px + dx * d, y = py + dy * d, z = pz + dz * d, k = this.city.cell(x, y); if (z < this.city.ground(x, y) + 0.22) return true
      const over = k >= 0 && z > this.city.roof[k] / 100 + 0.4 && this.city.roof[k] - this.city.terrain[k] > 150
      if (!over && this.wall(x, y) < Math.min(0.24, 0.1 + d * 0.2)) return true
      for (const [cx, cy, r] of this.circles) if (r > 1.4 && Math.hypot(x - cx, y - cy) < r + 0.2 && z < this.h + 5) return true
      return false
    }
    for (let d = 0.1; d < L; d += 0.1) if (shut(d)) { let a = d - 0.1, b = d; for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (shut(m)) b = m; else a = m } return a }
    return shut(L) ? L - 0.05 : L
  }
  /**
   * The free distance in every direction is measured along fixed compass points and joined by gentle slopes. When you look around,
   * the camera therefore starts to close in well before a corner, and always moves evenly. The faster you turn, the earlier it starts.
   */
  private eased(yaw: number, most: number, slope: number, at: (compass: number) => number) {
    const st = Math.PI / 36, hold = 0.045 + this.lead, c = Math.round(yaw / st); let m = most
    for (let i = 0, j = c; i < 80; i++, j = c + (i & 1 ? (i + 1) >> 1 : -(i >> 1))) { const add = slope * Math.max(0, Math.abs(yaw - j * st) - hold); if (add >= m) { if (Math.abs(j - c) * st > hold + st) break; continue } m = Math.min(m, at(((j % 72) + 72) % 72) + add) }
    return m
  }
  private rays = new Map<number, number>(); private sides = new Map<number, number>(); private raysAt = ''
  update(dt: number) {
    const k = (...c: string[]) => c.some(q => this.keys.has(q)) ? 1 : 0, third = this.view === 'third'
    let f = 0, s = 0, run = false
    if (this.enabled) { f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.stick.y; s = k('KeyD') - k('KeyA') + this.stick.x; const t = k('ArrowRight') - k('ArrowLeft'); if (t) this.tYaw += t * dt * 1.9; run = !!k('ShiftLeft', 'ShiftRight') || this.stick.run }
    const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l }
    // seen from behind, the view swings gently round when you walk sideways without steering it
    this.still += dt; if (third && this.still > 0.7 && s && this.speed > 0.5) this.tYaw += s * dt * 0.95 * smooth(0.7, 1.6, this.still)
    const ease = 1 - Math.exp(-dt * 22); const swing = Math.abs(this.tYaw - this.yaw) * 22; this.lead += (Math.min(swing * 0.085, 0.3) - this.lead) * (1 - Math.exp(-dt * 10)); this.yaw += (this.tYaw - this.yaw) * ease; this.pitch += (this.tPitch - this.pitch) * ease
    const sp = (run ? RUN : WALK) * this.pace, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), a = 1 - Math.exp(-dt * (l ? 7 : 11))
    this.vx += ((sy * f + cy * s) * sp - this.vx) * a; this.vy += ((cy * f - sy * s) * sp - this.vy) * a
    const x0 = this.x, y0 = this.y; this.move(this.vx * dt, this.vy * dt)
    if (dt > 0) for (const [cx, cy, r] of this.bodies()) { const px = this.x - cx, py = this.y - cy, d = Math.hypot(px, py), R = r + 0.25; if (d < R && d > 1e-4) [this.x, this.y] = this.resolve(cx + px / d * R, cy + py / d * R) }
    const v = dt > 0 ? Math.hypot(this.x - x0, this.y - y0) / dt : this.speed, v0 = this.speed; this.speed = v
    // the body turns towards where it is going, and leans into it
    const want = third ? (l && v > 0.15 ? Math.atan2(this.x - x0, this.y - y0) : this.heading) : this.yaw, off = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading)), dh = off * (1 - Math.exp(-dt * (third ? 9 : 30))); this.heading += dh
    if (dt > 0) { const g = 1 - Math.exp(-dt * 6); this.turning += (clamp(-dh / dt * Math.min(v, 5) * 0.016, -0.2, 0.2) - this.turning) * g; this.lean += (clamp((v - v0) / dt * 0.018, -0.13, 0.13) - this.lean) * g }
    const g = this.city.ground(this.x, this.y); this.h += (g - this.h) * (1 - Math.exp(-dt * 14)); this.ch += (this.h - this.ch) * (1 - Math.exp(-dt * 7))
    if (v > 0.35) { const p0 = this.phase; this.phase += v * dt / stride(v); if (Math.floor(p0 * 2) !== Math.floor(this.phase * 2)) this.onStep(v > 5) }
    // ---- your own eyes
    const amp = this.reduceMotion ? 0 : Math.min(1, v / 3) * 0.022, bob = this.phase * Math.PI * 2, C = this.cam
    const ex = this.x + cy * Math.sin(bob) * amp * 0.5, ey = this.y - sy * Math.sin(bob) * amp * 0.5, ez = this.h + EYE - Math.abs(Math.sin(bob)) * amp * 1.6
    const to = third ? 1 : 0; this.mix = this.snap ? to : this.mix + clamp(to - this.mix, -dt * 3.2, dt * 3.2); const m = smooth(0, 1, this.mix)
    if (m <= 0) C.position.set(ex, ez, -ey)
    else {
      // ---- behind the shoulder: back off along the view, never through a wall
      const cp = Math.cos(this.pitch), sp2 = Math.sin(this.pitch), D = this.zoom * (innerWidth < innerHeight ? 1.25 : 1), hz = this.ch + 1.58
      const up = 0.12, L = Math.hypot(D, up), want2 = 0.46 * smooth(1.0, 2.2, D), st = Math.PI / 36, key = [this.x, this.y, hz, this.pitch, D].map(q => q.toFixed(3)).join(); if (key !== this.raysAt) { this.raysAt = key; this.rays.clear(); this.sides.clear() }
      const once = (m: Map<number, number>, j: number, f: () => number) => { let q = m.get(j); if (q === undefined) m.set(j, q = f()); return q }
      const beside = (yaw: number) => this.eased(yaw, want2, 0.8, j => once(this.sides, j, () => this.room(this.x, this.y, hz, Math.cos(j * st), -Math.sin(j * st), 0, want2)))
      const back = (yaw: number, off: number) => { const S = Math.sin(yaw), K = Math.cos(yaw); return this.room(this.x + K * off, this.y - S * off, hz, -S * cp * D / L, -K * cp * D / L, (up - sp2 * D) / L, L) }
      // first a step to the right, so you do not stand in your own view, then straight back
      const side = beside(this.yaw), free = this.eased(this.yaw, L, Math.max(3, L / 1.1), j => once(this.rays, j, () => back(j * st, beside(j * st))))
      if (this.snap) { this.off = side; this.reach = free; this.offV = this.reachV = 0 }
      else { [this.off, this.offV] = spring(this.off, this.offV, side, side < this.off ? 20 : 9, dt); [this.reach, this.reachV] = spring(this.reach, this.reachV, free, free < this.reach ? 22 : 8, dt) }
      const bound = this.room(this.x, this.y, hz, cy, -sy, 0, want2); if (this.off > bound) { this.off = bound; this.offV = Math.min(this.offV, 0) }
      const hard = back(this.yaw, this.off); if (this.reach > hard) { this.reach = Math.max(hard, this.reach - dt * 17); this.reachV = Math.min(this.reachV, 0) } // rather through a corner for a moment than a jump
      const ox = this.x + cy * this.off, oy = this.y - sy * this.off
      const q = this.reach / L; C.position.set(lerp(ex, ox - sy * cp * D * q, m), lerp(ez, hz + (up - sp2 * D) * q, m), -lerp(ey, oy - cy * cp * D * q, m))
    }
    this.snap = false; C.rotation.set(this.pitch, -this.yaw, 0, 'YXZ')
  }
}
