// Pigeons on the squares: they peck, stroll about and take off when somebody comes too close.
import * as THREE from 'three'
import { clamp, smooth, type City } from '../core/data'
import { HAND } from '../core/device'
import { XMAS } from '../core/season'
import { cityMaterial } from '../render/lighting'
import { surface } from '../world/sculpt'

export interface GroundBird { x: number; y: number; z: number; fly: number; alarm: number }
interface Bird extends GroundBird { yaw: number; home: [number, number]; t: number; T: number; ax: number; ay: number; bx: number; by: number; top: number; wait: number; go: number; peck: number; seed: number; flap: number }
const FLOCKS: [number, number, number, number][] = [XMAS ? [13, -2.5, 14, 5] : [2.5, -4.5, 20, 7], [152, -270, 9, 6], [88, 76, 12, 9]]

const VERT = /* glsl */`
attribute float aWing; attribute vec4 iAt,iDo; varying vec3 vB; varying float vTone;
vec3 bird(vec3 p, out float spin){
  float open=iDo.x, side=sign(aWing); spin=0.0;
  if(aWing!=0.0){ float s=abs(p.x)-0.035; float a=sin(iDo.y)*0.95*open; vec3 o=vec3(side*(0.035+s*cos(a)),0.140+s*sin(a),p.z-s*0.10); vec3 f=vec3(side*(0.052-s*0.05),0.132+p.z*0.45-s*0.02,0.035-s*0.62); p=mix(f,o,smoothstep(0.0,0.5,open)); }
  else if(p.z>0.045){ float k=smoothstep(0.045,0.09,p.z), a=iDo.z*1.25*k; vec2 q=p.yz-vec2(0.13,0.05); p.yz=vec2(0.13,0.05)+vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a)); }
  if(p.y<0.075&&aWing==0.0) p.y=mix(p.y,0.075,open);
  float c=cos(iAt.w), s=sin(iAt.w); return vec3(-c*p.x+s*p.z,p.y,-s*p.x-c*p.z); }
`
export class Pigeons {
  get flock(): readonly GroundBird[] { return this.mesh.visible ? this.birds : [] }
  readonly mesh: THREE.Mesh; readonly shade: THREE.Mesh; private birds: Bird[] = []; private at: THREE.InstancedBufferAttribute; private act: THREE.InstancedBufferAttribute; private seed = 91; onFlight: (d: number, pan: number) => void = () => {}
  constructor(private city: City, private resolve: (x: number, y: number) => [number, number]) {
    const P: number[] = [], N: number[] = [], W: number[] = [], I: number[] = [], e = 0.0006
    const cap = (a: number[], b: number[], r0: number, r1: number) => (x: number, y: number, z: number) => { const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [x - a[0], y - a[1], z - a[2]], t = clamp((w[0] * v[0] + w[1] * v[1] + w[2] * v[2]) / (v[0] ** 2 + v[1] ** 2 + v[2] ** 2)); return Math.hypot(w[0] - v[0] * t, w[1] - v[1] * t, w[2] - v[2] * t) - r0 - (r1 - r0) * t }
    const ell = (c: number[], s: number[]) => (x: number, y: number, z: number) => (Math.hypot((x - c[0]) / s[0], (y - c[1]) / s[1], (z - c[2]) / s[2]) - 1) * Math.min(...s), smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
    const add = (parts: ((x: number, y: number, z: number) => number)[], lo: [number, number, number], hi: [number, number, number], cell: number, wing: number) => { const d = (x: number, y: number, z: number) => parts.reduce((v, f) => smin(v, f(x, y, z), 0.022), 1), { pos, idx } = surface(d, lo, hi, cell * (HAND ? 1.7 : 1)), o = P.length / 3; for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = pos.slice(i, i + 3), n = [d(x + e, y, z) - d(x - e, y, z), d(x, y + e, z) - d(x, y - e, z), d(x, y, z + e) - d(x, y, z - e)], l = Math.hypot(...n) || 1; P.push(x, y, z); N.push(n[0] / l, n[1] / l, n[2] / l); W.push(wing) } for (const k of idx) I.push(o + k) }
    add([ell([0, 0.125, 0], [0.052, 0.050, 0.100]), cap([0, 0.150, 0.066], [0, 0.205, 0.096], 0.031, 0.021), ell([0, 0.216, 0.104], [0.020, 0.020, 0.024]), cap([0, 0.213, 0.122], [0, 0.207, 0.146], 0.006, 0.003), ell([0, 0.118, -0.135], [0.028, 0.010, 0.072])], [-0.06, 0.06, -0.22], [0.06, 0.25, 0.16], 0.0095, 0)
    for (const s of [-1, 1]) { add([cap([0.021 * s, 0.085, 0.004], [0.021 * s, 0.006, 0.010], 0.0055, 0.0050), cap([0.021 * s, 0.006, 0.002], [0.021 * s, 0.005, 0.034], 0.0050, 0.0040)], [0.021 * s - 0.012, 0, -0.01], [0.021 * s + 0.012, 0.09, 0.045], 0.0055, 0); add([ell([0.165 * s, 0, 0], [0.135, 0.007, 0.052])], [0.165 * s - 0.14, -0.01, -0.06], [0.165 * s + 0.14, 0.01, 0.06], 0.010, s) }
    // wings are drawn flat around y = 0, the shader folds them to the body or beats them
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('aWing', new THREE.Float32BufferAttribute(W, 1)); geo.setIndex(I)
    for (const [cx, cy, n, r] of FLOCKS) for (let i = 0; i < n; i++) { const [x, y] = this.spot(cx, cy, r), h = this.rnd(); this.birds.push({ x, y, z: 0, yaw: this.rnd() * 6.28, home: [cx, cy], fly: 0, t: 0, T: 1, ax: x, ay: y, bx: x, by: y, top: 3, wait: this.rnd() * 3, go: 0, peck: 0, seed: h, flap: this.rnd() * 6, alarm: -1 }) }
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(this.birds.length * 4), 4); this.act = new THREE.InstancedBufferAttribute(new Float32Array(this.birds.length * 4), 4); this.at.setUsage(THREE.DynamicDrawUsage); this.act.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iAt', this.at); geo.setAttribute('iDo', this.act); geo.instanceCount = this.birds.length
    const mat = cityMaterial(new THREE.MeshStandardMaterial({ roughness: 0.62 }), { key: 'pigeon', probe: 'vec3(0.0)', vertPars: VERT, vertNormal: '{ float c=cos(iAt.w), s=sin(iAt.w); objectNormal=vec3(-c*normal.x+s*normal.z,normal.y,-s*normal.x-c*normal.z); }', vert: 'float sp; transformed=bird(position,sp)+iAt.xyz; vB=vec3(aWing,position.y,position.z); vTone=iDo.w;',
      fragPars: 'varying vec3 vB; varying float vTone;', color: '{ vec3 g=mix(vec3(0.20,0.215,0.245),vec3(0.085,0.090,0.105),step(0.62,vTone)); g=mix(g,vec3(0.42,0.36,0.31),step(0.90,vTone)); vec3 c=g; if(abs(vB.x)<0.5){ float nk=smoothstep(0.145,0.175,vB.y)*smoothstep(0.215,0.195,vB.y); c=mix(c*0.92,vec3(0.035,0.11,0.085),nk*0.85); c=mix(c,vec3(0.42,0.10,0.07),step(vB.y,0.078)); c=mix(c,vec3(0.05),step(0.128,vB.z)); c*=mix(1.0,0.45,step(vB.z,-0.175)); } else { float b=smoothstep(0.004,0.0,abs(vB.z+0.020)-0.006)+smoothstep(0.004,0.0,abs(vB.z-0.012)-0.005); c=mix(c*1.15,vec3(0.03),b*0.8); } diffuseColor.rgb=c; }' })
    const dark = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: VERT + 'void main(){ float sp; gl_Position=projectionMatrix*viewMatrix*vec4(bird(position,sp)+iAt.xyz,1.0); }', fragmentShader: 'void main(){ gl_FragColor=vec4(1.0); }' })
    this.mesh = new THREE.Mesh(geo, mat); this.shade = new THREE.Mesh(geo, dark); for (const m of [this.mesh, this.shade]) { m.frustumCulled = false; m.matrixAutoUpdate = false } this.mesh.receiveShadow = true
  }
  private rnd() { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647 }
  /** A free patch of ground near a point. */
  private spot(cx: number, cy: number, r: number, away?: { x: number; y: number }): [number, number] { let p: [number, number] = [cx, cy]; for (let i = 0; i < 14; i++) { const a = this.rnd() * 6.283, d = Math.sqrt(this.rnd()) * r * (away ? 1.9 : 1), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, k = this.city.cell(x, y), [u, v] = this.resolve(x, y); p = [u, v]; if (Math.hypot(u - x, v - y) < 0.05 && this.city.roof[k] - this.city.terrain[k] < 150 && (!away || Math.hypot(x - away.x, y - away.y) > 6)) break } return p }
  private flee(b: Bird, from: { x: number; y: number }) { const [x, y] = this.spot(b.home[0], b.home[1], 8, from), d = Math.hypot(x - b.x, y - b.y); Object.assign(b, { fly: 1, t: 0, T: 1.1 + d / 7.5, ax: b.x, ay: b.y, bx: x, by: y, top: 1.6 + d * 0.16 + this.rnd() * 1.2, alarm: -1, peck: 0 }) }
  update(dt: number, eye: { x: number; y: number; yaw: number; speed: number }, people: Iterable<{ on: boolean; row: number; body: { x: number; y: number; sit: number; speed: number } }>, hour: number, cam: THREE.Vector3) {
    const near = this.birds.some(b => Math.hypot(b.x - cam.x, b.y + cam.z) < 110), show = near && hour > 5.2 && hour < 21.4; this.mesh.visible = this.shade.visible = show; if (!show) return
    const walkers = [...people].filter(p => p.on && p.row > 0 && !p.body.sit && p.body.speed > 0.3), A = this.at.array as Float32Array, D = this.act.array as Float32Array; dt = Math.min(dt, 0.06)
    let shown = 0
    this.birds.forEach(b => {
      if (b.fly) {
        b.t += dt / b.T; const u = Math.min(1, b.t), e = u * u * (3 - 2 * u); b.x = b.ax + (b.bx - b.ax) * e; b.y = b.ay + (b.by - b.ay) * e; b.z = b.top * Math.sin(Math.PI * u) ** 0.8; const yaw = Math.atan2(b.bx - b.ax, b.by - b.ay); b.yaw += Math.atan2(Math.sin(yaw - b.yaw), Math.cos(yaw - b.yaw)) * (1 - Math.exp(-dt * 9)); b.flap += dt * (u < 0.55 ? 48 : 30); if (b.t >= 1) { b.fly = 0; b.z = 0; b.wait = 0.4 + this.rnd() }
      } else {
        const d = Math.hypot(eye.x - b.x, eye.y - b.y), brave = 1.5 + b.seed * 0.9 + eye.speed * 0.28
        if (b.alarm < 0 && (d < brave || walkers.some(p => Math.hypot(p.body.x - b.x, p.body.y - b.y) < 0.75))) { b.alarm = 0.01; if (d < 14) this.onFlight(d, Math.sin(Math.atan2(b.x - eye.x, b.y - eye.y) - eye.yaw)); for (const o of this.birds) if (o !== b && !o.fly && o.alarm < 0 && Math.hypot(o.x - b.x, o.y - b.y) < 2.2) o.alarm = 0.08 + this.rnd() * 0.3 }
        if (b.alarm > 0 && (b.alarm -= dt) <= 0) this.flee(b, d < 20 ? eye : { x: 1e9, y: 0 })
        else if (b.go > 0) { b.go -= dt; const v = 0.34, x = b.x + Math.sin(b.yaw) * v * dt, y = b.y + Math.cos(b.yaw) * v * dt, [p, q] = this.resolve(x, y); if (Math.hypot(p - x, q - y) > 0.004) { b.yaw += 2; b.go = 0 } else { b.x = x; b.y = y } b.peck = 0.16 * Math.max(0, Math.sin(b.go * 17)) }
        else if ((b.wait -= dt) <= 0) { if (this.rnd() < 0.5) { b.go = 0.6 + this.rnd() * 1.8; const out = Math.hypot(b.x - b.home[0], b.y - b.home[1]) > 9; b.yaw = out ? Math.atan2(b.home[0] - b.x, b.home[1] - b.y) : b.yaw + (this.rnd() - 0.5) * 2.4 } b.wait = 0.6 + this.rnd() * 1.8 } else b.peck = 1.25 * smooth(0.35, 0.9, Math.sin(b.wait * 9 + b.seed * 9))
      }
      if (Math.hypot(b.x - cam.x, b.y + cam.z) > (HAND ? 55 : 110)) return; const o = shown++ * 4; A[o] = b.x; A[o + 1] = this.city.ground(b.x, b.y) + b.z; A[o + 2] = -b.y; A[o + 3] = b.yaw; D[o] = b.fly ? Math.min(1, b.t * 9, (1 - b.t) * 7 + 0.05) : 0; D[o + 1] = b.flap; D[o + 2] = b.peck; D[o + 3] = b.seed
    }); (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = shown; this.at.needsUpdate = this.act.needsUpdate = true
  }
}
