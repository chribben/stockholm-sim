import * as THREE from 'three'
import { smooth, type City } from '../core/data'
import { HAND } from '../core/device'
import { G, GLSL_COMMON, GLSL_TRACE } from '../render/lighting'
import type { Textures } from '../render/textures'
import { Geo, T3 } from './builder'
import { box, trimGeo } from './buildings'
import type { Materials } from './materials'
import type { StreetDetail } from './detail'

export function buildTerrain(city: City, mat: Materials, detail: StreetDetail) {
  const group = new THREE.Group()
  for (let z = 0; z < city.n; z += 64) for (let x = 0; x < city.n; x += 64) {
    const x0 = city.x0 + x, y0 = city.y0 + z; let any = false
    // full detail where there are steps, so the treads sit exactly on the slope
    const fine = city.d.stairs.some(s => s.p.some(q => q[0] > x0 - 4 && q[0] < x0 + 68 && q[1] > y0 - 4 && q[1] < y0 + 68)), T = fine ? 64 : 32, step = 64 / T
    for (let j = 0; j <= 8 && !any; j++) for (let i = 0; i <= 8; i++) if (city.shoreAt(x0 + i * 8, y0 + j * 8) > -8) { any = true; break }
    if (!any) continue
    const g = new THREE.BufferGeometry(), q = T + 1, p = new Float32Array(q * q * 3), n = new Float32Array(q * q * 3), idx = new Uint16Array(T * T * 6)
    for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) {
      const k = (j * q + i) * 3, X = x0 + i * step, Y = y0 + j * step, h = city.ground(X, Y); p[k] = X; p[k + 1] = h; p[k + 2] = -Y
      const dx = (city.ground(X + 1, Y) - city.ground(X - 1, Y)) / 2, dy = (city.ground(X, Y + 1) - city.ground(X, Y - 1)) / 2, l = Math.hypot(dx, 1, dy); n[k] = -dx / l; n[k + 1] = 1 / l; n[k + 2] = dy / l
    }
    let o = 0; for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const a = j * q + i; idx.set([a, a + 1, a + q + 1, a, a + q + 1, a + q], o); o += 6 }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere()
    detail.tile(g, T)
    const m = new THREE.Mesh(g, mat.ground); m.renderOrder = 1; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m)
  }
  // surrounding land, sloping into the water at its shores
  const W = city.d.wide, q = HAND ? 130 : 260, s = W.n * W.c / q, lp: number[] = [], li: number[] = []
  for (let j = 0; j <= q; j++) for (let i = 0; i <= q; i++) {
    const X = W.x0 + i * s, Y = W.y0 + j * s, gi = Math.min(W.gn - 1, Math.floor((X - W.x0) / W.gc)), gj = Math.min(W.gn - 1, Math.floor((Y - W.y0) / W.gc)), wi = Math.min(W.n - 1, Math.floor((X - W.x0) / W.c)), wj = Math.min(W.n - 1, Math.floor((Y - W.y0) / W.c))
    const sd = city.wideShore[wj * W.n + wi] / 255 * 60 - 30, h = city.wideGround[gj * W.gn + gi] / 100
    lp.push(X, -1.2 + (h + 1.2) * smooth(-9, 7, sd), -Y)
  }
  for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const a = j * (q + 1) + i; if (Math.max(lp[a * 3 + 1], lp[(a + 1) * 3 + 1], lp[(a + q + 1) * 3 + 1], lp[(a + q + 2) * 3 + 1]) > -1.1) li.push(a, a + 1, a + q + 2, a, a + q + 2, a + q + 1) }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setIndex(li); lg.computeVertexNormals(); group.add(new THREE.Mesh(lg, mat.land))
  // granite quay walls with a coping stone
  const qg = new Geo({})
  for (const [ax, ay, bx, by] of city.d.shore) {
    const L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dy = (by - ay) / L, nx = dy, ny = -dx, ha = Math.max(1.6, city.ground(ax, ay)) + 0.14, hb = Math.max(1.6, city.ground(bx, by)) + 0.14
    const P = (x: number, y: number, h: number, o: number) => [x + nx * o, h, -(y + ny * o)]
    qg.face([P(ax, ay, -1.5, 0.25), P(bx, by, -1.5, 0.25), P(bx, by, hb, 0.25), P(ax, ay, ha, 0.25)], {}); qg.face([P(ax, ay, ha, 0.25), P(bx, by, hb, 0.25), P(bx, by, hb, -0.45), P(ax, ay, ha, -0.45)], {}); qg.face([P(bx, by, hb - 0.4, -0.45), P(ax, ay, ha - 0.4, -0.45), P(ax, ay, ha, -0.45), P(bx, by, hb, -0.45)], {})
  }
  const quay = new THREE.Mesh(qg.build()!, mat.quay); quay.receiveShadow = true; group.add(quay)
  // stairs: real treads on the ramps the generator prepared
  const sg = trimGeo(), stoneC = new THREE.Color('#8b837a'), m = new THREE.Matrix4()
  for (const st of city.d.stairs) {
    const pts = st.p, cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    const L = cum[cum.length - 1], at = (d: number) => { let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const f = (d - cum[i - 1]) / (cum[i] - cum[i - 1]), a = pts[i - 1], b = pts[i]; return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, r: Math.atan2(b[1] - a[1], b[0] - a[0]) } }
    const run = L / st.n, H = st.b - st.a
    // each tread reaches the house walls when they are close
    const reach = (x: number, y: number, dx: number, dy: number) => { const want = st.w / 2, max = want + (st.w < 1 ? 3 : 0.9); let best = max; for (const e of near) { const ex = e[2] - e[0], ey = e[3] - e[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-6) continue; const t = ((e[0] - x) * ey - (e[1] - y) * ex) / den, u = ((e[0] - x) * dy - (e[1] - y) * dx) / den; if (t > 0 && t < best && u >= 0 && u <= 1) best = t } return best < max ? best + 0.02 : want }
    const near: number[][] = []; for (const b of city.d.buildings) for (const r of b.rings) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if (pts.some(k => Math.hypot(k[0] - (p[0] + q[0]) / 2, k[1] - (p[1] + q[1]) / 2) < 30 + Math.hypot(p[0] - q[0], p[1] - q[1]) / 2)) near.push([p[0], p[1], q[0], q[1]]) }
    let prev = -99
    for (let n = 0; n < st.n; n++) {
      const i = H > 0 ? n : st.n - 1 - n, p = at((i + 0.5) * run), c = Math.cos(p.r), s = Math.sin(p.r), l = reach(p.x, p.y, -s, c), r = reach(p.x, p.y, s, -c), o = (l - r) / 2
      let h = st.a + H * (i + (H > 0 ? 1 : 0)) / st.n; for (const u of [-0.5, 0, 0.5]) for (const v of [-0.8, 0, 0.8]) h = Math.max(h, city.ground(p.x + c * u * run - s * v * (v > 0 ? l : r), p.y + s * u * run + c * v * (v > 0 ? l : r)) + 0.02)
      h = Math.min(Math.max(h, prev + 0.03), prev < 0 ? 99 : prev + 0.34); prev = h
      m.copy(T3(p.x - s * o, h - 0.9, -(p.y + c * o), p.r)); const v = 0.88 + ((i * 37) % 11) / 45; box(sg, m, run + 0.04, 0.9, l + r, { color: [stoneC.r * v, stoneC.g * v, stoneC.b * v] })
      m.copy(T3(p.x - s * o + c * run * 0.46 * (H > 0 ? -1 : 1), h - 0.045, -(p.y + c * o + s * run * 0.46 * (H > 0 ? -1 : 1)), p.r)); box(sg, m, 0.07, 0.055, l + r, { color: [stoneC.r * 1.25, stoneC.g * 1.25, stoneC.b * 1.25] })
    }
  }
  const sm = sg.build(); if (sm) { const me = new THREE.Mesh(sm, mat.stone); me.receiveShadow = true; group.add(me) }
  // bridges
  const bg = trimGeo(), bc = new THREE.Color('#7f776d'), col = [bc.r, bc.g, bc.b]
  for (const b of city.d.bridges) for (let i = 0; i + 1 < b.p.length; i++) { const [a, c] = [b.p[i], b.p[i + 1]], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.5) continue; box(bg, T3((a[0] + c[0]) / 2, 2.4 + Math.max(0, b.l - 1) * 4.5 + 0.02 * (i % 2), -(a[1] + c[1]) / 2, Math.atan2(c[1] - a[1], c[0] - a[0])), L + 0.6, 1.1, b.w, { color: col }, true) }
  const bm = bg.build(); if (bm) { const me = new THREE.Mesh(bm, mat.stone); me.receiveShadow = true; group.add(me) }
  return group
}

export function buildWater(tx: Textures) {
  const g = new THREE.PlaneGeometry(9000, 9000, 1, 1); g.rotateX(-Math.PI / 2)
  const m = new THREE.ShaderMaterial({
    uniforms: { ...G, uW: { value: tx.water } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 p=modelMatrix*vec4(position,1.); vW=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: GLSL_COMMON + GLSL_TRACE + /* glsl */`varying vec3 vW; uniform sampler2D uW;
    void main(){ vec3 v=vW-cameraPosition; float L=length(v); vec3 d=v/L; vec2 P=vW.xz;
      vec2 a=texture2D(uW,P/7.0+uTime*vec2(0.021,0.013)).xy*2.0-1.0, b=texture2D(uW,P/19.0-uTime*vec2(0.011,-0.008)).xy*2.0-1.0, c=texture2D(uW,P/61.0+uTime*vec2(0.004,0.006)).xy*2.0-1.0;
      float calm=0.55+0.7*texture2D(uNoise,P*0.0016).r; vec2 n=(a*0.55+b*0.75+c*0.6)*0.115*calm*mix(1.0,0.45,smoothstep(80.0,900.0,L));
      vec3 N=normalize(vec3(n.x,1.0,n.y)); vec3 R=reflect(d,N); R.y=abs(R.y)+0.01; R=normalize(R);
      float F=0.02+0.98*pow(1.0-max(dot(-d,N),0.0),5.0);
      vec3 refl=L<900.0?traceCity(vW,R,1.5):skyBase(R);
      vec3 deep=mix(vec3(0.010,0.026,0.030),uZen*0.10+uHor*0.045,0.6);
      vec3 col=mix(deep,refl,clamp(F*1.08,0.0,1.0));
      vec3 H=normalize(uSunDir-d); float sp=pow(max(dot(N,H),0.0),420.0)*26.0+pow(max(dot(N,H),0.0),60.0)*0.55; col+=uSunCol*sp*sunField(vW+vec3(0.0,0.5,0.0))*smoothstep(-0.02,0.05,uSunDir.y)*0.55;
      gl_FragColor=vec4(aerial(col,vW,cameraPosition),1.0); }`,
  })
  const w = new THREE.Mesh(g, m); w.position.y = 0.35; w.frustumCulled = false; return w
}
