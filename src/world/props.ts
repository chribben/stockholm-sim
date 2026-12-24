import * as THREE from 'three'
import { hash, type City } from '../core/data'
import { XMAS } from '../core/season'
import { G } from '../render/lighting'
import { Geo, Kit, Scatter, T3 } from './builder'
import type { StreetDetail } from './detail'
import type { Materials } from './materials'

/** The classic Stockholm lantern: a tapering glass housing with a little crown. */
function lanternFrame(k: Kit, y: number, z: number) {
  const M = (yy: number) => new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(0, yy, z)
  k.add(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 4), 0, M(y + 0.24)); k.add(new THREE.CylinderGeometry(0.07, 0.29, 0.17, 4), 0, M(y + 0.33)); k.add(new THREE.CylinderGeometry(0.075, 0.075, 0.09, 8), 0, M(y + 0.45)); k.add(new THREE.ConeGeometry(0.10, 0.07, 8), 0, M(y + 0.53)); k.add(new THREE.CylinderGeometry(0.17, 0.13, 0.05, 4), 0, M(y - 0.26))
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, b = new THREE.BoxGeometry(0.022, 0.50, 0.022); k.add(b, 0, new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.155 * Math.SQRT2 * 0.98, y - 0.01, z + Math.sin(a) * 0.155 * Math.SQRT2 * 0.98)) }
}
const glassGeo = (z: number) => { const g = new THREE.CylinderGeometry(0.235, 0.15, 0.48, 4, 1, true); g.rotateY(Math.PI / 4); g.translate(0, 0, z); return g }

export function buildLamps(city: City, mat: Materials) {
  const group = new THREE.Group(), ranged: THREE.Object3D[] = []
  const wall = new Kit(); lanternFrame(wall, 0, 0); wall.box(0.03, 0.03, 0.62, 0, 0.60, -0.31, 0, true); wall.box(0.05, 0.62, 0.03, 0, 0.42, -0.61, 0); wall.add(new THREE.TorusGeometry(0.34, 0.011, 5, 14, 1.57), 0, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 0.26, -0.27)); wall.box(0.02, 0.1, 0.02, 0, 0.57, 0, 0)
  const post = new Kit(); lanternFrame(post, 0, 0)
  const pr = [[0.21, -3.9], [0.21, -3.55], [0.14, -3.45], [0.12, -2.95], [0.075, -2.85], [0.055, -0.75], [0.085, -0.70], [0.05, -0.62], [0.05, -0.30], [0.12, -0.27]].map(p => new THREE.Vector2(p[0], p[1])); post.add(new THREE.LatheGeometry(pr, 10)); post.box(0.62, 0.03, 0.03, 0, -0.68, 0, 0, true)
  const sw = new Scatter(90, {}), sp = new Scatter(90, {}), gl = new Scatter(180, {})
  for (const [x, y, z, w, r] of city.d.lamps) { const m = T3(x, z, -y, w ? Math.atan2(Math.cos(r), -Math.sin(r)) : 0); (w ? sw : sp).add(m); gl.add(m) }
  for (const m of [...sw.build(wall.build(), mat.iron, { cast: true, range: 260 }), ...sp.build(post.build(), mat.iron, { cast: true, range: 260 })]) { group.add(m); ranged.push(m) }
  const lit = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...G }, vertexShader: 'varying vec3 vP,vN; void main(){ vP=position; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vN=mat3(instanceMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uLamp,uNight; uniform vec3 uLampCol,uHor; varying vec3 vP,vN; void main(){ float c=exp(-dot(vP,vP)*14.0); vec3 off=uHor*0.35+vec3(0.05,0.045,0.04); gl_FragColor=vec4(mix(off,uLampCol*(1.6+c*13.0),uLamp),1.0); }' })
  for (const m of gl.build(glassGeo(0), lit)) group.add(m)
  return { group, ranged }
}

export function buildTrees(city: City, mat: Materials, detail: StreetDetail) {
  const group = new THREE.Group(), k = new Kit(), R = (i: number) => hash(i * 91 + 5)
  k.add(new THREE.CylinderGeometry(0.13, 0.24, 3.4, 7), 0, T3(0, 1.7, 0)); const lg = new Geo({ uv: 2 })
  for (let i = 0; i < 7; i++) { const a = i * 2.4, l = 2.3 + R(i) * 1.2, g = new THREE.CylinderGeometry(0.03, 0.09, l, 5); g.translate(0, l / 2, 0); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62)).setPosition(0, 2.7 + R(i + 9) * 0.6, 0)); k.add(g) }
  // Keep the trunk and main branches in the distant tree, sharing the full vertex buffer.
  const branches = k.g.idx.slice()
  if (XMAS) {
    const grow = (p: THREE.Vector3, d: THREE.Vector3, l: number, r: number, n: number, s: number) => {
      const e = p.clone().addScaledVector(d, l), q = new THREE.CylinderGeometry(r * 0.55, r, l, n > 1 ? 5 : 3, 1, true)
      q.translate(0, l / 2, 0)
      q.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), new THREE.Vector3(1, 1, 1)))
      const start = k.g.idx.length
      k.add(q)
      if (n >= 2) branches.push(...k.g.idx.slice(start))
      if (n) for (let i = 0; i < (n > 1 ? 4 : 3); i++) {
        const a = R(s + i) * 6.283, w = 0.45 + R(s + i + 7) * 0.35
        const b = d.clone().add(new THREE.Vector3(Math.cos(a) * w, 0.18, Math.sin(a) * w)).normalize()
        grow(p.clone().lerp(e, 0.5 + 0.5 * R(s + i + 3)), b, l * (0.52 + R(s + i + 11) * 0.22), r * 0.52, n - 1, s * 5 + i * 17 + 1)
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, d = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62))
      grow(new THREE.Vector3(0, 2.7 + R(i + 9) * 0.6, 0), d, 2.0 + R(i) * 1.0, 0.085, 3, i * 40 + 300)
    }
  }
  const v = new THREE.Vector3(), e = new THREE.Euler(), m = new THREE.Matrix4()
  for (let i = 0; i < 86; i++) {
    const a = R(i) * 6.283, u = R(i + 200) * 2 - 1, r = 0.62 + 0.38 * R(i + 400), q = Math.sqrt(1 - u * u), cx = Math.cos(a) * q * 2.35 * r, cy = 5.3 + u * 2.15 * r, cz = Math.sin(a) * q * 2.35 * r, s = 0.85 + R(i + 600) * 0.65
    m.makeRotationFromEuler(e.set(R(i + 700) * 3, R(i + 800) * 6, R(i + 900) * 3)); const nl = Math.hypot(cx, (cy - 4.6), cz), n = [cx / nl, (cy - 4.6) / nl, cz / nl]
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { v.set(x * s, y * s, 0).applyMatrix4(m); return lg.vert([cx + v.x, cy + v.y, cz + v.z], n, { uv: [(x + 1) / 2, (y + 1) / 2] }) }); lg.quad(c[0], c[1], c[2], c[3])
  }
  const tr = new Scatter(120, { iTint: 3 }), lf = new Scatter(120, { iTint: 3 })
  city.d.trees.forEach(([x, y, z], i) => { const s = 0.78 + R(i + 50) * 0.55, h = R(i + 99), M = T3(x, z, -y, R(i) * 6.28, s, s * (0.9 + R(i + 3) * 0.25), s), t = [0.50 + h * 0.42, 0.62 + h * 0.10, 0.30]; tr.add(M, { iTint: t }); lf.add(M, { iTint: t }) })
  const distant = new THREE.Uint16BufferAttribute(branches, 1)
  for (const q of tr.build(k.build(), mat.bark, { cast: true })) {
    if (XMAS) detail.branches(q, distant)
    group.add(q)
  }
  if (!XMAS) for (const q of lf.build(lg.build()!, mat.leaf, { cast: true })) { q.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.leaf.map, alphaTest: 0.42, side: THREE.DoubleSide }); group.add(q) }
  return group
}

/** Swifts and gulls circling the towers. */
export function buildBirds() {
  const N = 46, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.16, -0.5, 0, -0.06, 0, 0, -0.12, 0, 0, 0.16, 0, 0, -0.12, 0.5, 0, -0.06], 3))
  g.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(N * 4).map((_, i) => hash(i * 7 + 3)), 4))
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...G }, vertexShader: `uniform float uTime; attribute vec4 iS; varying float vF; void main(){ float fl=floor(iS.w*3.0); vec2 c=fl<1.0?vec2(-43.0,-79.0):(fl<2.0?vec2(45.0,102.0):vec2(300.0,-60.0)); float R=18.0+iS.x*46.0, sp=(0.10+iS.y*0.10)*(iS.z>0.5?1.0:-1.0), a=uTime*sp+iS.x*40.0; float H=(fl<2.0?46.0:12.0)+iS.z*22.0+sin(uTime*0.4+iS.y*30.0)*3.0; vec3 p=position; float flap=sin(uTime*(9.0+iS.y*5.0)+iS.x*20.0)*smoothstep(-0.4,0.5,sin(uTime*0.7+iS.z*20.0)); p.y+=abs(p.x)*flap*0.8; float s=0.75+iS.w*0.7; p*=s; float h=atan(-sin(a),-cos(a)*1.0)*1.0; vec2 dir=vec2(-sin(a),cos(a))*sign(sp); vec3 f=vec3(dir.x,0.0,dir.y), r=vec3(f.z,0.0,-f.x); vec3 w=vec3(c.x+cos(a)*R,H,c.y+sin(a)*R)+r*p.x+vec3(0.0,1.0,0.0)*(p.y+p.x*0.35*sign(sp))+f*p.z; vF=iS.w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0); }`, fragmentShader: 'uniform vec3 uHor; varying float vF; void main(){ gl_FragColor=vec4(mix(vec3(0.03),uHor*0.7,step(0.66,vF)),1.0); }' })
  const im = new THREE.InstancedMesh(g, m, N); for (let i = 0; i < N; i++) im.setMatrixAt(i, new THREE.Matrix4()); im.frustumCulled = false; return im
}
