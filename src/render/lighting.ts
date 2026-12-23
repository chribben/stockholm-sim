// The city-wide lighting model shared by every surface:
//  - sky visibility baked from the real street widths (deep lanes are dark, squares are open)
//  - a "sun field" that knows, for every square metre, below which height the city is in shadow
//  - lantern light baked per square metre, so hundreds of lamps cost nothing
//  - aerial perspective that matches the sky
import * as THREE from 'three'
import type { City } from '../core/data'
import { XMAS } from '../core/season'

type U<T> = { value: T }
const u = <T,>(value: T): U<T> => ({ value })
export const G = {
  uTime: u(0), uSunDir: u(new THREE.Vector3(0, 1, 0)), uSunCol: u(new THREE.Color()), uZen: u(new THREE.Color()), uHor: u(new THREE.Color()), uGlow: u(new THREE.Color()), uCloud: u(new THREE.Color()),
  uFog: u(0.001), uMist: u(0.5), uLamp: u(0), uAmb: u(1), uNight: u(0), uWet: u(XMAS ? 0.24 : 0.45), uLit: u(0),
  uHeights: u<THREE.Texture | null>(null), uFieldA: u<THREE.Texture | null>(null), uFieldB: u<THREE.Texture | null>(null), uSunField: u<THREE.Texture | null>(null), uFacade: u<THREE.Texture | null>(null),
  uNoise: u<THREE.Texture | null>(null), uLampPos: u(Array.from({ length: 8 }, () => new THREE.Vector4(0, -100, 0, 0))), uShadowC: u(new THREE.Vector4(0, 0, 60, 74)),
  uFrame: u(new THREE.Vector4()), // x0, z0, size
  uLampCol: u(new THREE.Color('#ffb066')),
  uFolkSh: u<THREE.Texture | null>(null), uFolkM: u(new THREE.Matrix4()), uFolkOn: u(0), uFolkAo: u<THREE.Texture | null>(null), uFolkC: u(new THREE.Vector2()), // shadows of people, redrawn every frame
  // other times: more cloud, 1 = snow lies, 1 = the old unlevelled paving; a fire that lights its surroundings (place, strength)
  uCover: u(0), uSnow: u(XMAS ? 1 : 0), uPast: u(0), uFire: u(new THREE.Vector4(0, 0, 0, 0)), uBurn: u(new THREE.Vector4(0, 0, 0, 0)),
  uLean: u(0), // 1 = the lighter picture for phones
  uPrints: u<THREE.Texture | null>(null), uPrintC: u(new THREE.Vector3(0, 0, 32)), // footprints in the snow: centre and size
}
export type GlobalUniforms = typeof G

export const GLSL_COMMON = (XMAS ? '#define SNOW\n' : '') + /* glsl */`
uniform float uTime, uFog, uMist, uLamp, uAmb, uNight, uWet, uLit, uSnow, uPast; uniform vec4 uFire, uBurn;
uniform vec3 uSunDir, uSunCol, uZen, uHor, uGlow, uCloud, uLampCol; uniform float uLean;
uniform vec4 uFrame, uShadowC, uLampPos[8];
uniform sampler2D uHeights, uFieldA, uFieldB, uSunField, uFacade, uNoise;
vec2 cityUv(vec2 xz){ return vec2((xz.x-uFrame.x)/uFrame.z, 1.0-(xz.y-uFrame.y)/uFrame.z); }
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float inCity(vec2 uv){ vec2 d=min(uv,1.0-uv); return smoothstep(0.0,0.02,min(d.x,d.y)); }
// 1 = in sunlight. Works for any point in the air, which also drives the light shafts.
float sunField(vec3 p){ vec2 uv=cityUv(p.xz); float h=texture2D(uSunField,uv).r; return mix(1.0,smoothstep(h-0.7,h+0.7,p.y),inCity(uv)); }
// How far the fire of 1697 has eaten into the castle: below 0 untouched, then burning, above 1 burnt out. Only there: the church and the town are spared.
float burnAt(vec3 p){ if(uBurn.w<=0.0) return -1.0; vec2 q=p.xz-vec2(28.0,-114.0); if(dot(q,vec2(-0.515,-0.857))<-6.5||dot(q,vec2(0.857,-0.515))<-14.0) return -1.0; return (uBurn.w-length(p.xz-uBurn.xz))/9.0; }
// which windows are lit, shared by near (modelled) and far (painted) windows
vec2 litWin(float bay,float st,float seed){ float h=hash21(vec2(bay*1.71+seed*0.137,st*3.13+seed*0.071)); float k=hash21(vec2(seed*0.031+bay,st+7.7)); return vec2(smoothstep(1.0-uLit,1.0-uLit+0.02,h),k); }
// How deep the snow lies on the ground: thick along the walls, trodden down where people walk. A.a = distance to the nearest wall.
float snowDepth(vec2 P,vec4 A){ vec4 n=texture2D(uNoise,P*0.021+0.13), m=texture2D(uNoise,P*0.105); float w=A.a*10.2;
  float edge=smoothstep(1.75,0.25,w+(m.r-0.5)*1.5), open=smoothstep(3.0,7.5,w)*0.10; return clamp(mix(0.57+open+(n.r-0.5)*0.95+(m.g-0.5)*0.42,1.0,edge),0.0,1.0); }
vec3 skyBase(vec3 d){
  float y=clamp(d.y,0.0,1.0), t=pow(1.0-y,3.2);
  vec3 c=mix(uZen,uHor,t*0.92+0.03);
  float s=max(dot(d,uSunDir),0.0);
  vec2 dh=normalize(d.xz+1e-5), sh=normalize(uSunDir.xz+1e-5);
  float az=pow(clamp(0.5+0.5*dot(dh,sh),0.0,1.0),2.4);
  c=mix(c,uGlow,az*pow(1.0-y,6.0)*0.78);
  c+=uGlow*(pow(s,24.0)*0.35+pow(s,220.0)*0.8)*smoothstep(-0.14,0.03,uSunDir.y);
  return c;
}
vec3 aerial(vec3 col, vec3 p, vec3 cam){
  vec3 v=p-cam; float L=length(v); vec3 d=v/max(L,1e-3);
  float hf=exp(-max(p.y+cam.y,0.0)*0.5*0.012);
  float f=1.0-exp(-L*uFog*hf*(0.55+uMist*0.75));
  vec3 fc=skyBase(normalize(vec3(d.x,abs(d.y)*0.35+0.02,d.z)))*0.94;
  return mix(col,fc,f);
}
`

const VERT_PARS = /* glsl */`varying vec3 vW; varying vec3 vWN;\n`
const VERT_MAIN = /* glsl */`
{ vec4 cw=vec4(transformed,1.0); vec3 cn=objectNormal;
#ifdef USE_INSTANCING
  cw=instanceMatrix*cw; cn=mat3(instanceMatrix)*cn;
#endif
  vW=(modelMatrix*cw).xyz; vWN=normalize(mat3(modelMatrix)*cn); }
`
const FRAG_PARS = GLSL_COMMON + /* glsl */`
varying vec3 vW; varying vec3 vWN; uniform sampler2D uFolkAo; uniform vec2 uFolkC;
float gSky=1.0, gLampE=0.0, gLampK=1.0, gAoExtra=1.0, gGloss=1.0;
void cityFields(vec3 n){
  vec3 q=vW+n*0.75; vec2 uv=cityUv(q.xz); float inC=inCity(uv);
  vec4 A=texture2D(uFieldA,uv); vec2 H=texture2D(uHeights,uv).rg;
  float g=H.r, h=max(vW.y-g,0.0);
  // sky visibility rises from street level to the eaves
  float rise=clamp(h/17.0,0.0,1.0);
  float s=mix(A.r,1.0,rise*rise*0.85+rise*0.15);
  // contact darkening where walls meet the ground
  float contact=mix(0.72,1.0,smoothstep(0.0,1.3,h+abs(n.y)*1.6));
  vec2 fu=(vW.xz-uFolkC)/64.0+0.5; float fo=texture2D(uFolkAo,vec2(fu.x,fu.y)).r*exp(-h*3.2)*step(0.0,min(min(fu.x,fu.y),min(1.0-fu.x,1.0-fu.y))); gAoExtra*=1.0-0.62*fo;
  gSky=mix(1.0,s*contact,inC);
  float e=A.g; e=e*e*3.0;
  float dh=h-3.6;
  gLampE=e*gLampK*(1.0/(1.0+dh*dh*(dh>0.0?0.16:0.045)))*inC;
}
#ifdef SNOW
// snow settles on everything that faces up
float snowTop(float a,float b){ return smoothstep(a,b,vWN.y+(texture2D(uNoise,vW.xz*0.23+vW.y*0.11).r-0.5)*0.34)*uSnow; }
#endif
uniform sampler2D uFolkSh; uniform mat4 uFolkM; uniform float uFolkOn;
float folkShadow(vec3 n){
  if(uFolkOn<0.5) return 1.0; vec3 c=(uFolkM*vec4(vW+n*0.018+uSunDir*0.012,1.0)).xyz*0.5+0.5; vec2 e=abs(c.xy-0.5); float ed=smoothstep(0.5,0.44,max(e.x,e.y)); if(ed<=0.0) return 1.0;
  float a=hash21(gl_FragCoord.xy*0.137)*6.283, s=0.0; // four taps on the rim decide most places, only soft edges need the other four
  for(int i=0;i<4;i++){ float t=a+float(i)*1.5708; s+=step(c.z-0.00022,texture2D(uFolkSh,c.xy+vec2(cos(t),sin(t))*0.00080).r); } if(s<0.5) return 1.0-ed; if(s>3.5) return 1.0;
  for(int i=0;i<4;i++){ float t=a+0.7854+float(i)*1.5708; s+=step(c.z-0.00022,texture2D(uFolkSh,c.xy+vec2(cos(t),sin(t))*0.00046).r); }
  return mix(1.0,s*0.125,ed); }
float cityFarSun(){ vec2 d=vW.xz-uShadowC.xy; float r=smoothstep(uShadowC.z,uShadowC.w,length(d)); return r<=0.0?1.0:mix(1.0,sunField(vW+vWN*0.6),r); }
`
const LIGHT_END = /* glsl */`
{
  vec3 wn=normalize((vec4(normal,0.0)*viewMatrix).xyz), wv=normalize(cameraPosition-vW), wr=reflect(-wv,wn);
  float occ=gSky*gAoExtra;
  // warm light bounced between the plaster walls where the sky is hidden
#ifdef SNOW
  vec3 bounce=mix(mix(vec3(0.68,0.57,0.47),vec3(0.76,0.71,0.68),uSnow),vec3(1.0),occ);
  float amb=mix(mix(0.24,0.32,uSnow),1.0,pow(occ,0.78));
#else
  vec3 bounce=mix(vec3(0.68,0.57,0.47),vec3(1.0),occ);
  float amb=mix(0.24,1.0,pow(occ,0.78));
#endif
  reflectedLight.indirectDiffuse*=amb*bounce;
  float sunBounce=(1.0-occ)*max(uSunDir.y+0.08,0.0)*0.38;
  reflectedLight.indirectDiffuse+=BRDF_Lambert(material.diffuseColor)*uSunCol*vec3(1.0,0.72,0.48)*sunBounce;
  // reflections of the open sky only where the sky can actually be seen
  float hor=sqrt(max(1.0-gSky,0.0))*0.85;
  float vis=mix(1.0,smoothstep(hor-0.28,hor+0.22,wr.y),step(0.02,1.0-gSky));
  reflectedLight.indirectSpecular*=mix(0.16,1.0,vis)*mix(0.5,1.0,gAoExtra);
  // lantern light
  float side=0.62+0.38*max(wn.y,0.0);
  // shop windows and the pale northern night keep even a street without lanterns readable
  vec3 lampL=uLampCol*gLampE*uLamp*4.2*side+(uLampCol*0.10+vec3(0.10,0.13,0.21))*uNight*(0.45+0.55*gSky);
  reflectedLight.indirectDiffuse+=BRDF_Lambert(material.diffuseColor)*lampL*PI*0.62*gAoExtra;
  if(uFire.w>0.0){ vec3 l=uFire.xyz-vW; float d2=dot(l,l), nl=0.22+0.78*max(dot(wn,l)/sqrt(d2),0.0); reflectedLight.indirectDiffuse+=BRDF_Lambert(material.diffuseColor)*vec3(1.0,0.40,0.10)*uFire.w*nl/(1.0+d2*0.0011)*gAoExtra; }
  if(uLamp>0.01){ for(int i=0;i<8;i++){ vec3 l=uLampPos[i].xyz-vW; float d2=dot(l,l); if(d2<500.0){ vec3 L=l/sqrt(d2), Hh=normalize(L+wv); float nl=max(dot(wn,L),0.0), nh=max(dot(wn,Hh),0.0), a=max(material.roughness*material.roughness,0.012), a2=a*a, dd=nh*nh*(a2-1.0)+1.0;
    float D=a2/(3.1416*dd*dd); float F=0.04+0.96*pow(1.0-max(dot(wv,Hh),0.0),5.0);
    reflectedLight.directSpecular+=uLampCol*uLamp*uLampPos[i].w*nl*min(D,60.0)*F*0.25*22.0/(1.0+d2)*gGloss; } } }
}
`

export interface CityPatch { vertPars?: string; vertNormal?: string; vert?: string; probe?: string; fragPars?: string; color?: string; normal?: string; rough?: string; emissive?: string; post?: string; snow?: string | false; uniforms?: Record<string, U<unknown>>; key: string }

/** Reflections of the street: walks a ray through the city's height map. Used by puddles and the harbour. */
export const GLSL_TRACE = /* glsl */`
vec3 traceCity(vec3 P, vec3 R, float t0){
  float t=t0; vec3 sky=skyBase(normalize(vec3(R.x,max(R.y,0.015),R.z)));
  for(int i=0;i<30;i++){ vec3 p=P+R*t; vec2 uv=cityUv(p.xz); if(uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0) break; vec2 H=texture2D(uHeights,uv).rg;
    if(p.y<H.g&&H.g>H.r+1.5){ vec3 fc=texture2D(uFacade,uv).rgb; float up=clamp((p.y-H.r)/15.0,0.0,1.0); vec4 A=texture2D(uFieldA,uv);
      vec3 c=fc*(mix(uHor,uZen,0.4)*(0.16+0.62*mix(A.r,1.0,up))+uSunCol*0.17*sunField(p-R*1.6)+uLampCol*A.g*A.g*uLamp*2.2*exp(-up*3.0));
      vec2 g=vec2(p.x+p.z,p.y-H.r)/vec2(2.7,3.3); vec2 w=abs(fract(g)-0.5); float win=step(w.x,0.23)*step(w.y,0.29);
      vec2 l=litWin(floor(g.x),floor(g.y),3.0); c=mix(c,uHor*0.10+vec3(1.0,0.62,0.28)*l.x*1.5*uNight,win); return c; }
    t+=0.35+t*0.17; if(p.y>62.0) break; }
  return sky; }
`
/** Lays snow over a finished surface. `amount` is a GLSL expression from 0 to 1. */
const snowCoat = (amount: string) => /* glsl */`{ float sa=clamp(${amount},0.0,1.0)*uSnow; if(sa>0.003){ vec2 sp=vW.xz+vW.y*0.37; vec4 sn=texture2D(uNoise,sp*0.6); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.80,0.835,0.885)*(0.90+0.16*sn.r),sa); roughnessFactor=mix(roughnessFactor,0.86,sa); metalnessFactor*=1.0-sa;
  vec3 sv=normalize(vWN+vec3(sn.g-0.5,0.0,sn.b-0.5)*0.5); normal=normalize(mix(normal,(viewMatrix*vec4(sv,0.0)).xyz,sa*0.8)); } }
`
/** Adds the city lighting model (and optional surface code) to a standard material. */
export function cityMaterial<T extends THREE.MeshStandardMaterial>(m: T, p: CityPatch): T {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, p.uniforms ?? {})
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS + (p.vertPars ?? ''))
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (p.vertNormal ?? ''))
      .replace('#include <project_vertex>', (p.vert ?? '') + '\n#include <project_vertex>\n' + VERT_MAIN)
    const lights = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= cityFarSun()*folkShadow(normalize(vWN));')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS + (p.fragPars ?? ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (p.color ?? ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (p.rough ?? ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (p.normal ?? ''))
      .replace('#include <emissivemap_fragment>', (XMAS && p.snow !== false ? snowCoat(p.snow ?? 'snowTop(0.50,0.80)') : '') + '#include <emissivemap_fragment>\n' + (p.emissive ?? ''))
      .replace('#include <lights_fragment_begin>', `cityFields(${p.probe ?? 'normalize(vWN)'});\n` + lights)
      .replace('#include <aomap_fragment>', LIGHT_END)
      .replace('#include <opaque_fragment>', (p.post ?? '') + '\n#include <opaque_fragment>')
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb=aerial(gl_FragColor.rgb,vW,cameraPosition);')
  }
  m.customProgramCacheKey = () => 'city-' + p.key
  return m
}

const half = THREE.DataUtils.toHalfFloat
/** For every square metre, how far it is to the nearest wall: 25 steps to a metre, 10 metres at most. */
function wallDistance(city: City) {
  const n = city.n, d = new Float32Array(n * n), R2 = Math.SQRT2; for (let k = 0; k < n * n; k++) d[k] = city.roof[k] - city.terrain[k] >= 150 ? -0.5 : 99
  const near = (k: number, i: number, v: number) => { if (d[i] + v < d[k]) d[k] = d[i] + v }
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const k = y * n + x; near(k, k - 1, 1); near(k, k - n, 1); near(k, k - n - 1, R2); near(k, k - n + 1, R2) }
  for (let y = n - 2; y > 0; y--) for (let x = n - 2; x > 0; x--) { const k = y * n + x; near(k, k + 1, 1); near(k, k + n, 1); near(k, k + n + 1, R2); near(k, k + n - 1, R2) }
  return Uint8Array.from(d, v => Math.max(0, Math.min(255, v * 25)))
}
export interface Fields { heights: THREE.Texture; a: THREE.Texture; b: THREE.Texture }
export const useFields = (f: Fields) => { G.uHeights.value = f.heights; G.uFieldA.value = f.a; G.uFieldB.value = f.b }
/** Puts the town's maps of height, light and paving on the graphics chip. */
export function makeFields(city: City): Fields {
  const n = city.n
  G.uFrame.value.set(city.x0, -(city.y0 + n), n, 0)
  const tex = (data: Uint8Array | Uint16Array, format: THREE.PixelFormat, type: THREE.TextureDataType) => {
    const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, n, n, format, type)
    t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t
  }
  const h = new Uint16Array(n * n * 2), a = new Uint8Array(n * n * 4), b = new Uint8Array(n * n * 4)
  const far = XMAS ? wallDistance(city) : null
  for (let k = 0; k < n * n; k++) {
    h[k * 2] = half(city.terrain[k] / 100); h[k * 2 + 1] = half(city.roof[k] / 100)
    a[k * 4] = city.svf[k]; a[k * 4 + 1] = city.lamp[k]; a[k * 4 + 2] = city.shore[k]; a[k * 4 + 3] = far ? far[k] : 255
    b[k * 4] = city.asphalt[k]; b[k * 4 + 1] = city.slab[k]; b[k * 4 + 2] = city.grass[k]; b[k * 4 + 3] = 255
  }
  return { heights: tex(h, THREE.RGFormat, THREE.HalfFloatType), a: tex(a, THREE.RGBAFormat, THREE.UnsignedByteType), b: tex(b, THREE.RGBAFormat, THREE.UnsignedByteType) }
}

/** GPU pass: for each square metre, the height below which the sun is blocked by the city. */
export class SunField {
  private rt: THREE.WebGLRenderTarget; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private mat: THREE.ShaderMaterial; private last = new THREE.Vector3()
  constructor(n: number) {
    this.rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uHeights: G.uHeights, uSunDir: G.uSunDir, uN: { value: n } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D uHeights; uniform vec3 uSunDir; uniform float uN;
      void main(){ vec2 d=normalize(uSunDir.xz+1e-6); float tn=max(uSunDir.y,0.004)/max(length(uSunDir.xz),1e-4); vec2 du=vec2(d.x,-d.y)/uN; float m=-50.0, s=1.2;
        for(int i=0;i<230;i++){ vec2 uv=vUv+du*s; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) break; m=max(m,texture2D(uHeights,uv).g-s*tn); s+=0.8+s*0.012; if(s*tn>75.0) break; }
        gl_FragColor=vec4(m,0.,0.,1.); }`,
    })
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat)); G.uSunField.value = this.rt.texture
  }
  update(r: THREE.WebGLRenderer, force = false) {
    if (!force && this.last.distanceToSquared(G.uSunDir.value) < 1e-7) return
    this.last.copy(G.uSunDir.value)
    const old = r.getRenderTarget(); r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(old)
  }
}
