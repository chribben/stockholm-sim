// Smoke, sparks and flames made of soft round sprites. Every particle follows its own path worked out on the graphics chip, so there is nothing to move here.
import * as THREE from 'three'
import { hash } from '../core/data'
import { G, GLSL_COMMON } from '../render/lighting'

export interface SmokeOpts { size: number; rise: number; life: number; dark: number; each?: number; spread?: number; wind?: number; burn?: boolean; thick?: number }
/** Columns of smoke from a list of places. */
export class Smoke {
  readonly mesh: THREE.Points; private clock = { value: 0 }
  constructor(at: THREE.Vector3[], o: SmokeOpts) {
    const each = o.each ?? 22, n = at.length * each, p = new Float32Array(n * 3), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const q = at[Math.floor(i / each)]; p[i * 3] = q.x + (hash(i) - 0.5) * (o.spread ?? 0.3); p[i * 3 + 1] = q.y; p[i * 3 + 2] = q.z + (hash(i + 5000) - 0.5) * (o.spread ?? 0.3); s[i * 2] = hash(i + 9000); s[i * 2 + 1] = (i % each + hash(i + 700) * 0.6) / each }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2)); g.computeBoundingSphere(); g.boundingSphere!.radius += o.rise * o.life * 2 + 20
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...G, uT: this.clock, uAmount: { value: o.thick ?? 1 }, uGate: { value: o.burn ? 1 : 0 }, uO: { value: new THREE.Vector4(o.size, o.rise, o.life, o.dark) }, uWind: { value: o.wind ?? 0.8 }, uPx: PX },
      vertexShader: GLSL_COMMON + /* glsl */`attribute vec2 aS; uniform float uT, uPx, uWind, uAmount, uGate; uniform vec4 uO; varying vec4 vC; varying float vR;
      void main(){ float k=fract(uT/uO.z+aS.y), a=k*uO.z; vec3 w=position; float r=uO.y*a*(0.8+0.4*aS.x); w.y+=r; w.x+=uWind*a*(0.35+0.65*k)+sin(uT*0.6+aS.x*40.0+a)*0.25*k*uO.x; w.z+=cos(uT*0.5+aS.x*31.0+a*0.8)*0.3*k*uO.x+uWind*0.3*a*k;
        vec4 q=viewMatrix*vec4(w,1.0); gl_Position=projectionMatrix*q; float size=uO.x*(0.35+2.1*pow(k,0.75)); gl_PointSize=min(uPx*size/max(-q.z,0.1),900.0); float al=smoothstep(0.0,0.10,k)*pow(1.0-k,uGate>0.5?0.75:1.4)*0.42*uAmount; if(uGate>0.5) al*=smoothstep(k*1.6,k*1.6+0.7,burnAt(position)); if(al<0.003) gl_Position=vec4(2.0,2.0,2.0,1.0); al=min(al,0.92); vec3 c=mix(uHor*0.9+uZen*0.2,vec3(0.05),uO.w)*uAmb+uSunCol*0.10*(1.0-uO.w); c+=vec3(1.0,0.32,0.06)*uFire.w*exp(-r*0.11)*0.5; vC=vec4(aerial(c,w,cameraPosition),al); vR=aS.x*6.28+k*1.5; }`,
      fragmentShader: 'uniform sampler2D uNoise; varying vec4 vC; varying float vR; void main(){ vec2 p=gl_PointCoord*2.0-1.0; float c=cos(vR), s=sin(vR); vec2 q=mat2(c,-s,s,c)*p; float n=texture2D(uNoise,q*0.16+vR).r*0.65+texture2D(uNoise,q*0.42+vR).g*0.35; float a=smoothstep(1.0,0.05,length(p)+ (n-0.5)*0.9); if(a*vC.a<0.004) discard; gl_FragColor=vec4(vC.rgb*(0.75+0.55*n),vC.a*a); }' }))
    this.mesh.renderOrder = 7
  }
  update(dt: number, _t: number) { this.clock.value += dt }
}
/** Height of the picture in pixels for something one metre tall one metre away. */
export const PX = { value: 600 }
