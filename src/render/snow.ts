// Falling snow around the camera, and the footprints everybody leaves behind.
import * as THREE from 'three'
import { hash } from '../core/data'
import { G, GLSL_COMMON } from './lighting'

/** A box of flakes that travels with the camera while the flakes themselves stay where they are in the air. */
export class Snowfall {
  readonly mesh: THREE.Points; private amount = { value: 1 }
  constructor(px: { value: number }, n = 7000) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { a[i * 3] = hash(i * 3 + 1); a[i * 3 + 1] = hash(i * 3 + 2); a[i * 3 + 2] = hash(i * 3 + 3); s[i] = hash(i + 70001) } g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1))
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...G, uPx: px, uAmount: this.amount },
      vertexShader: GLSL_COMMON + /* glsl */`attribute float aS; uniform float uPx,uAmount; varying float vA; varying vec3 vC;
      void main(){ vec3 B=vec3(34.0,17.0,34.0); float t=uTime, k=0.75+aS*0.5; vec3 p=position*B; p.x+=t*0.34+sin(t*0.9+aS*40.0)*0.35; p.z+=t*0.16+cos(t*0.7+aS*31.0)*0.35; p.y-=t*(0.62+aS*0.55);
        vec3 r=mod(p-cameraPosition+B*0.5,B)-B*0.5; vec3 w=cameraPosition+r; vec2 cu=cityUv(w.xz); vec2 H=texture2D(uHeights,cu).rg; float in1=step(1.5,H.g-H.r)*step(w.y,H.g);
        vec4 q=viewMatrix*vec4(w,1.0); gl_Position=projectionMatrix*q; float z=max(-q.z,0.05), want=uPx*0.0165*k*2.0/z, s=clamp(want,2.1,17.0); gl_PointSize=s; vec3 e=abs(r)/B; vA=min(1.0,want/s*1.5)*smoothstep(0.5,0.40,max(e.x,max(e.y,e.z)))*smoothstep(0.35,1.1,z)*(1.0-in1)*step(aS,uAmount)*0.92;
        float l=texture2D(uFieldA,cu).g; l=l*l*3.0; float dh=w.y-H.r-3.6; vC=(uHor*0.62+uZen*0.30)*uAmb+uSunCol*0.16*sunField(w)+uLampCol*l*uLamp*1.35/(1.0+dh*dh*(dh>0.0?0.10:0.045))+vec3(0.05,0.065,0.10)*uNight; if(vA<0.01) gl_Position=vec4(2.0,2.0,2.0,1.0); }`,
      fragmentShader: 'varying float vA; varying vec3 vC; void main(){ vec2 p=gl_PointCoord*2.0-1.0; float a=smoothstep(1.0,0.35,length(p)); gl_FragColor=vec4(vC,vA*a); }' })
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 6
  }
  /** Fewer flakes, for phones. They are strewn at random, so any part of them fills the air evenly. */
  set lean(on: boolean) { this.mesh.geometry.setDrawRange(0, on ? 3200 : Infinity) }
  set density(v: number) { this.amount.value = v; this.mesh.visible = v > 0 }
}

const MAX = 700, SIZE = 32
/** A map of footprints from above, redrawn when somebody takes a step. The street reads it to press them into the snow. */
export class Footprints {
  private rt = new THREE.WebGLRenderTarget(1024, 1024, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: false }); private at = new Float32Array(MAX * 4); private geo = new THREE.InstancedBufferGeometry(); private attr: THREE.InstancedBufferAttribute; private n = 0; private dirty = true; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private c = { value: new THREE.Vector2() }
  constructor() {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]); this.attr = new THREE.InstancedBufferAttribute(this.at, 4); this.attr.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('iP', this.attr); this.geo.instanceCount = 0
    // a rounded sole and a heel; later steps cover earlier ones
    const m = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uC: this.c }, vertexShader: `attribute vec4 iP; uniform vec2 uC; varying vec2 vQ; void main(){ vQ=position.xy; float c=cos(iP.z), s=sin(iP.z), k=iP.w; vec2 p=position.xy*vec2(0.105,0.205)*k; vec2 w=iP.xy+vec2(c*p.x+s*p.y,s*p.x-c*p.y); gl_Position=vec4((w-uC)/${(SIZE / 2).toFixed(1)},0.0,1.0); }`,
      fragmentShader: 'varying vec2 vQ; void main(){ vec2 p=vQ*vec2(0.105,0.205); float a=length((p-vec2(0.0,0.055))/vec2(0.050,0.095)), b=length((p-vec2(0.0,-0.095))/vec2(0.038,0.048)); float d=min(a,b); gl_FragColor=vec4(vec3(smoothstep(1.55,0.80,d)),1.0); }' })); m.frustumCulled = false; this.scene.add(m); G.uPrints.value = this.rt.texture; this.rt.texture.wrapS = this.rt.texture.wrapT = THREE.ClampToEdgeWrapping
  }
  /** A foot set down at map position x, y, pointing along yaw. */
  step(x: number, y: number, yaw: number, left: boolean, size = 1) { const f = 0.33 * size; x += Math.sin(yaw) * f; y += Math.cos(yaw) * f; const o = this.n++ % MAX * 4, s = left ? -0.085 : 0.085; this.at[o] = x + Math.cos(yaw) * s * size; this.at[o + 1] = -(y - Math.sin(yaw) * s * size); this.at[o + 2] = yaw; this.at[o + 3] = size; this.attr.needsUpdate = true; this.geo.instanceCount = Math.min(this.n, MAX); this.dirty = true }
  update(r: THREE.WebGLRenderer, x: number, z: number) {
    const q = SIZE / 1024 * 64, X = Math.round(x / q) * q, Z = Math.round(z / q) * q; if (X !== this.c.value.x || Z !== this.c.value.y) { this.c.value.set(X, Z); G.uPrintC.value.set(X, Z, SIZE); this.dirty = true } if (!this.dirty) return; this.dirty = false
    const old = r.getRenderTarget(), a = r.autoClear, col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(); r.setClearColor(0, 0); r.autoClear = true; r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(old); r.autoClear = a; r.setClearColor(col, al)
  }
}
