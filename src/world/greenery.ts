// Spruce: boughs drawn once on a small canvas, then laid along branches, ropes and rings.
import * as THREE from 'three'
import { hash } from '../core/data'
import { cityMaterial, G } from '../render/lighting'
import { Geo } from './builder'

/** One bough lying along v, the tip at v = 1. */
function boughTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d')!; let s = 5; const R = () => hash(s++ * 31)
  const needles = (x0: number, y0: number, x1: number, y1: number, len: number, n: number) => { const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L; for (let i = 0; i < n; i++) { const t = i / n, side = i % 2 ? 1 : -1, l = len * (1 - t * 0.45) * (0.7 + R() * 0.5), a = 0.62 + R() * 0.5, X = x0 + (x1 - x0) * t, Y = y0 + (y1 - y0) * t, g = 58 + R() * 62; x.strokeStyle = `rgb(${g * 0.42 | 0},${g | 0},${g * 0.46 | 0})`; x.lineWidth = 2.6 + R() * 1.6; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + (ux * Math.cos(a) - uy * Math.sin(a) * side) * l, Y + (uy * Math.cos(a) + ux * Math.sin(a) * side) * l); x.stroke() } }
  const twig = (x0: number, y0: number, x1: number, y1: number, w: number, len: number) => { x.strokeStyle = '#4a3524'; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); needles(x0, y0, x1, y1, len, Math.round(Math.hypot(x1 - x0, y1 - y0) / 2.1)) }
  x.lineCap = 'round'
  for (let i = 0; i < 11; i++) for (const q of [-1, 1]) { const y = 486 - i * 40 - (q > 0 ? 18 : 0), l = 112 * (1 - i / 12.5); twig(128, y, 128 + q * l * 0.86, y - l * 0.72, 4, 21) }
  twig(128, 510, 128, 26, 7, 24)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
export const firMaterial = () => cityMaterial(new THREE.MeshStandardMaterial({ map: boughTexture(), alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 }), {
  key: 'fir', vertPars: 'attribute vec2 aFir; varying vec2 vF;', vert: 'vF=aFir;', fragPars: 'varying vec2 vF;', color: 'diffuseColor.rgb*=mix(0.32,1.10,vF.x);', normal: 'normal=normalize((viewMatrix*vec4(normalize(vWN),0.0)).xyz);',
  // the upper sides carry snow, most of it out towards the tips
  snow: 'vF.y*(gl_FrontFacing?1.0:0.12)*smoothstep(0.50,0.66,texture2D(uNoise,vW.xz*2.1+vW.y*1.3).r*0.80+vF.x*0.20)*0.9',
  emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*uLampCol*0.10*mix(0.3,1.0,uLamp);',
})
export const firGeo = () => new Geo({ uv: 2, aFir: 2 })

type V = [number, number, number]
/** A bough as two crossed cards that follow a bent branch. */
function bough(g: Geo, at: (u: number) => V, side: V, up: V, w: number, inner: number, outer: number, n: V, seg = 3) {
  for (const flat of [1, 0]) { const d = flat ? side : up, i: number[] = []; for (let k = 0; k <= seg; k++) { const u = k / seg, p = at(u), a = inner + (outer - inner) * u; for (const q of [-1, 1]) i.push(g.vert([p[0] + d[0] * w * q * (flat ? 1 : 0.7), p[1] + d[1] * w * q * (flat ? 1 : 0.7), p[2] + d[2] * w * q * (flat ? 1 : 0.7)], n, { uv: [q * 0.5 + 0.5, u], aFir: [a, flat] })) } for (let k = 0; k < seg; k++) g.quad(i[k * 2], i[k * 2 + 1], i[k * 2 + 3], i[k * 2 + 2]) }
}
/** A spruce, and points on its outside where lights and ornaments can hang. */
export function fir(g: Geo, x: number, y: number, z: number, H: number, R: number, seed: number, dense = 1) {
  let s = seed * 977; const rnd = () => hash(s++), reach = (t: number) => R * (1 - t) ** 0.86 * (1 - 0.35 * Math.max(0, 0.10 - t) / 0.10) + H * 0.006
  for (let h = H * 0.055; h < H * 0.975; h += H * 0.027 / dense * (1 - 0.35 * h / H)) {
    const t = h / H, n = Math.max(4, Math.round((5 + 10 * (1 - t)) * dense ** 0.6)), a0 = rnd() * 6.283
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + rnd() * 0.6) / n * 6.283, l = reach(t) * (0.84 + rnd() * 0.30), c = Math.cos(a), q = Math.sin(a), rise = -0.10 + t * 0.85 + rnd() * 0.10, w = Math.max(H * 0.014, l * 0.27 / dense ** 0.4)
      const at = (u: number): V => [x + c * l * u, y + h + l * (rise * u - 0.52 * u * u + 0.20 * u * u * u), z + q * l * u]
      bough(g, at, [q, 0.0, -c], [0, 1, 0], w, 0.05, 1, [c * 0.62, 0.78, q * 0.62])
    }
  }
  // the leading shoot
  bough(g, u => [x, y + H * (0.93 + u * 0.09), z], [1, 0, 0], [0, 0, 1], H * 0.02, 0.6, 1, [0, 1, 0], 1)
  return (t: number, a: number, out = 0.93): V => { const l = reach(t) * out; return [x + Math.cos(a) * l, y + H * t + l * (-0.10 + t * 0.85 - 0.30), z + Math.sin(a) * l] }
}
/** A rope of spruce along a curve. */
export function rope(g: Geo, at: (u: number) => V, len: number, r: number, seed: number) {
  const n = Math.max(3, Math.round(len / (r * 1.7)))
  for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 1.7) / n), L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L], k = hash(seed * 51 + i) * 3.14, h = Math.hypot(d[0], d[2]) || 1e-4, s0: V = [d[2] / h, 0, -d[0] / h], u0: V = [-d[1] * d[0] / h, h, -d[1] * d[2] / h], c = Math.cos(k), q = Math.sin(k)
    const s: V = [s0[0] * c + u0[0] * q, s0[1] * c + u0[1] * q, s0[2] * c + u0[2] * q], u: V = [u0[0] * c - s0[0] * q, u0[1] * c - s0[1] * q, u0[2] * c - s0[2] * q]; bough(g, t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], s, u, r, 0.45, 0.95, [0, 1, 0], 1) }
}

/** All the small lights of Christmas in one draw: fairy lights (0), flames (1) and soft halos (2). They stay visible far away without flickering. */
export class Lights {
  private p: number[] = []; private a: number[] = [];
  add(x: number, y: number, z: number, size: number, kind = 0, warm = 0.5) { this.p.push(x, y, z); this.a.push(size, kind, hash(this.p.length), warm) }
  get count() { return this.p.length / 3 }
  build(px: { value: number }) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(this.a, 4))
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...G, uPx: px },
      vertexShader: /* glsl */`attribute vec4 aL; varying vec4 vL; varying float vE; uniform float uPx,uTime,uLamp; void main(){ vL=aL; vec4 q=viewMatrix*vec4(position,1.0); q.z+=0.05; gl_Position=projectionMatrix*q; float want=uPx*aL.x*2.0/max(-q.z,0.05), s=clamp(want,2.6,220.0); gl_PointSize=s; float k=want/s; vE=pow(min(k,1.0),1.25)*mix(0.40,1.0,uLamp)*smoothstep(420.0,120.0,-q.z);
        if(aL.y>0.5&&aL.y<1.5) vE*=0.78+0.16*sin(uTime*11.0+aL.z*60.0)+0.10*sin(uTime*23.0+aL.z*91.0); else if(aL.y<0.5) vE*=0.86+0.14*sin(uTime*(0.7+aL.z)+aL.z*50.0); if(-q.z<0.2) gl_Position=vec4(2.0,2.0,2.0,1.0); }`,
      fragmentShader: /* glsl */`varying vec4 vL; varying float vE; void main(){ vec2 p=gl_PointCoord*2.0-1.0; vec3 w=mix(vec3(1.0,0.42,0.12),vec3(1.0,0.66,0.32),vL.w); vec3 c;
        if(vL.y<0.5){ float d=dot(p,p); c=w*(exp(-d*26.0)*9.0+exp(-d*5.0)*0.85); }
        else if(vL.y<1.5){ vec2 q=vec2(p.x*(1.9+p.y*0.9),p.y*0.95-0.10); float d=dot(q,q); c=vec3(1.0,0.50,0.14)*exp(-d*7.0)*5.0+vec3(1.0,0.80,0.45)*exp(-d*26.0)*10.0+vec3(1.0,0.36,0.08)*exp(-dot(p,p)*3.2)*0.55; }
        else c=w*exp(-dot(p,p)*5.2)*0.42; float e=smoothstep(1.0,0.45,length(p)); gl_FragColor=vec4(c*vE*e,1.0); }` })
    const q = new THREE.Points(g, m); q.frustumCulled = false; q.matrixAutoUpdate = false; q.renderOrder = 5; return q
  }
}
