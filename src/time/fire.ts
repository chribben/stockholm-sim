// Flames on the roofs, sparks over them, and books that fall from the windows.
import * as THREE from 'three'
import { hash } from '../core/data'
import { G, GLSL_COMMON } from '../render/lighting'
import { box, trimGeo } from '../world/buildings'
import { PX } from './smoke'

/** Tongues of flame that catch when the fire reaches them. */
export class Blaze {
  readonly mesh: THREE.Points; private clock = { value: 0 }
  constructor(at: THREE.Vector3[]) {
    const each = 5, n = at.length * each, p = new Float32Array(n * 3), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const q = at[Math.floor(i / each)]; p[i * 3] = q.x + (hash(i) - 0.5) * 2.4; p[i * 3 + 1] = q.y - 0.8 + hash(i + 40) * 1.2; p[i * 3 + 2] = q.z + (hash(i + 900) - 0.5) * 2.4; s[i * 2] = hash(i + 300); s[i * 2 + 1] = 4.2 + 8.5 * hash(i + 77) ** 1.7 }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2)); g.computeBoundingSphere(); g.boundingSphere!.radius += 12
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...G, uT: this.clock, uPx: PX },
      vertexShader: GLSL_COMMON + /* glsl */`attribute vec2 aS; uniform float uT, uPx; varying vec4 vK;
      void main(){ float b=burnAt(position); float on=smoothstep(0.0,0.9,b)*mix(1.0,0.74,smoothstep(4.5,9.0,b)); float flick=0.82+0.18*sin(uT*(5.0+4.0*aS.x)+aS.x*40.0); float size=aS.y*on*flick; vec4 q=viewMatrix*vec4(position+vec3(size*0.10,size*0.36+0.6,0.0),1.0); gl_Position=on>0.01?projectionMatrix*q:vec4(2.0,2.0,2.0,1.0); gl_PointSize=min(uPx*size/max(-q.z,0.1),700.0); vK=vec4(aS.x,uT*(0.9+0.5*aS.x)+aS.x*17.0,on,size); }`,
      fragmentShader: /* glsl */`uniform sampler2D uNoise; varying vec4 vK;
      void main(){ vec2 p=gl_PointCoord; p.y=1.0-p.y; float x=(p.x-0.5)*2.0, y=p.y; float n=texture2D(uNoise,vec2(x*0.13+vK.x*3.0,y*0.20-vK.y*0.42)).r, m=texture2D(uNoise,vec2(x*0.34+vK.x*5.0,y*0.42-vK.y*0.95)).g; x+=(n-0.5)*1.15*y+(m-0.5)*0.35*y; float w=mix(0.78,0.10,pow(y,0.9))*smoothstep(0.0,0.14,y+0.03); float l=texture2D(uNoise,vec2(x*0.55+vK.x*7.0,y*0.16-vK.y*0.60)).b; float d=abs(x)/max(w,0.02)+(1.0-m)*0.75*y; float a=smoothstep(1.05,0.30,d)*smoothstep(0.98,0.45,y+(1.0-l)*0.75*smoothstep(0.05,0.5,y)); if(a<0.01) discard;
        float heat=a*(1.15-y*0.85); vec3 c=mix(vec3(0.75,0.085,0.008),vec3(1.0,0.33,0.045),smoothstep(0.10,0.55,heat)); c=mix(c,vec3(1.0,0.74,0.30),smoothstep(0.55,1.0,heat)); gl_FragColor=vec4(c*a*(0.9+2.4*heat),a*0.62); }` }))
    this.mesh.renderOrder = 8
  }
  update(dt: number) { this.clock.value += dt }
}
/** Sparks and burning flakes, drifting off with the smoke. */
export class Sparks {
  readonly mesh: THREE.Points; readonly boost = { value: 1 }; private clock = { value: 0 }
  constructor(at: THREE.Vector3[]) {
    const n = 620, p = new Float32Array(n * 3), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const q = at[Math.floor(hash(i + 3) * at.length)]; p[i * 3] = q.x + (hash(i) - 0.5) * 5; p[i * 3 + 1] = q.y; p[i * 3 + 2] = q.z + (hash(i + 500) - 0.5) * 5; s[i * 2] = hash(i + 100); s[i * 2 + 1] = hash(i + 200) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2)); g.computeBoundingSphere(); g.boundingSphere!.radius += 60
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...G, uT: this.clock, uPx: PX, uBoost: this.boost },
      vertexShader: GLSL_COMMON + /* glsl */`attribute vec2 aS; uniform float uT, uPx, uBoost; varying float vA; void main(){ float life=3.5+4.0*aS.y, k=fract(uT/life+aS.x), t=k*life; vec3 w=position; w.y+=t*(3.0+3.5*aS.y); w.x+=t*(1.4+1.6*aS.x)+sin(uT*1.7+aS.x*50.0)*0.8*k*3.0; w.z+=cos(uT*1.3+aS.y*40.0)*0.8*k*3.0+t*0.5; float b=burnAt(position), on=step(0.1,b)*step(aS.x*1.6,0.55*uBoost+0.25*smoothstep(0.0,2.0,b)); vec4 q=viewMatrix*vec4(w,1.0); gl_Position=on>0.0?projectionMatrix*q:vec4(2.0,2.0,2.0,1.0); gl_PointSize=clamp(uPx*(0.05+0.09*aS.y)/max(-q.z,0.1),1.6,9.0); vA=(1.0-k)*(1.0-k)*(0.6+0.4*sin(uT*17.0+aS.x*90.0)); }`,
      fragmentShader: 'varying float vA; void main(){ vec2 q=gl_PointCoord*2.0-1.0; gl_FragColor=vec4(vec3(1.0,0.42,0.10)*3.0*vA*smoothstep(1.0,0.2,length(q)),1.0); }' })); this.mesh.renderOrder = 9
  }
  update(dt: number) { this.clock.value += dt }
}
/** The library was saved by throwing books out of the windows. Among them was the Codex Gigas, 75 kilos of parchment. */
export class Books {
  readonly mesh: THREE.InstancedMesh; private t = 0; private on = false; private readonly n = 130; private items: { from: THREE.Vector3; v: THREE.Vector3; at: number; fly: number; to: THREE.Vector3; spin: THREE.Vector3; rest: THREE.Quaternion; s: THREE.Vector3 }[] = []
  constructor(windows: THREE.Vector3[], ground: (x: number, z: number) => number, out: THREE.Vector3) {
    const g = trimGeo(), m = new THREE.Matrix4(); box(g, m, 0.26, 0.09, 0.36, { color: [1, 1, 1] }, true); const geo = g.build()!; geo.translate(0, -0.045, 0); this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), this.n); this.mesh.frustumCulled = false; this.mesh.castShadow = false
    const cs = ['#5a2f1e', '#7a5a34', '#3c2a1c', '#8a7350', '#6b2320', '#d2c199', '#2f3a2c', '#c9b88e'].map(c => new THREE.Color(c)), side = new THREE.Vector3(-out.z, 0, out.x); let at = 0
    for (let i = 0; i < this.n; i++) { const h = (k: number) => hash(i * 13 + k), big = i === 24, from = windows[big ? 1 : i % windows.length].clone().addScaledVector(side, (h(1) - 0.5) * 0.7), v = out.clone().multiplyScalar(big ? 1.6 : 1.8 + 1.9 * h(2)).addScaledVector(side, (h(3) - 0.5) * 1.5); v.y = 0.6 + 1.4 * h(4); at += big ? 1.6 : 0.18 + 0.55 * h(5) ** 2; let fly = 1.6; const to = new THREE.Vector3(); for (let q = 0; q < 6; q++) { to.copy(from).addScaledVector(v, fly); const y = ground(to.x, to.z) + 0.06 + Math.min(0.5, i * 0.004) * h(6); fly = (v.y + Math.sqrt(v.y * v.y + 2 * 9.8 * Math.max(0.1, from.y - y))) / 9.8; to.y = y } to.x = from.x + v.x * fly; to.z = from.z + v.z * fly
      this.items.push({ from, v, at, fly, to, spin: new THREE.Vector3(h(7) * 6 - 3, h(8) * 3, h(9) * 8 - 4).multiplyScalar(big ? 0.3 : 1), rest: new THREE.Quaternion().setFromEuler(new THREE.Euler((h(10) - 0.5) * 0.5, h(11) * 6.28, (h(12) - 0.5) * 0.5)), s: big ? new THREE.Vector3(1.9, 2.5, 2.5) : new THREE.Vector3(0.75 + 0.6 * h(13), 0.7 + 0.8 * h(14), 0.8 + 0.5 * h(15)) }); this.mesh.setColorAt(i, big ? new THREE.Color('#cbb98f') : cs[Math.floor(h(16) * cs.length)]) }
    this.reset()
  }
  reset() { this.t = 0; this.on = false; this.write() }
  private write() { const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), z = new THREE.Vector3(0, 0, 0); this.items.forEach((b, i) => { const t = this.t - b.at; if (!this.on || t < 0) { m.compose(p.set(0, -50, 0), q.identity(), z) } else if (t < b.fly) { p.copy(b.from).addScaledVector(b.v, t); p.y -= 4.9 * t * t; q.setFromEuler(e.set(b.spin.x * t, b.spin.y * t, b.spin.z * t)); m.compose(p, q, b.s) } else m.compose(b.to, b.rest, b.s); this.mesh.setMatrixAt(i, m) }); this.mesh.instanceMatrix.needsUpdate = true }
  update(dt: number, on: boolean) { if (!on) return; this.on = true; const end = this.items[this.n - 1].at + 4; if (this.t > end) return; this.t += dt; this.write() }
}
