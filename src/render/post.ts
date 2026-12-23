import * as THREE from 'three'
import { BlendFunction, BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, Pass, RenderPass } from 'postprocessing'
// @ts-expect-error n8ao ships without types
import { N8AOPostPass } from 'n8ao'
import { G, GLSL_COMMON } from './lighting'

/** Ray-marched mist: sun shafts between the roofs by day, halos around the lanterns by night. It is soft, so half the size is enough. */
class MistPass extends Pass {
  readonly rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); readonly size = new THREE.Uniform(new THREE.Vector2(1, 1)); private mat: THREE.ShaderMaterial
  constructor(private cam: THREE.PerspectiveCamera) {
    super('Mist'); this.needsSwap = false; this.needsDepthTexture = true
    this.fullscreenMaterial = this.mat = new THREE.ShaderMaterial({ uniforms: { ...G, tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uNF: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u=position.xy*0.5+0.5; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: GLSL_COMMON + /* glsl */`
      uniform highp sampler2D tDepth; uniform mat4 uInv; uniform vec3 uCam; uniform vec2 uNF; varying vec2 u;
      void main(){
        float depth=texture2D(tDepth,u).r; vec4 q=uInv*vec4(u*2.0-1.0,depth*2.0-1.0,1.0); vec3 P=q.xyz/q.w; vec3 v=P-uCam; float L=length(v); vec3 d=v/L; L=min(L,240.0);
        float n=texture2D(uNoise,gl_FragCoord.xy/256.0).a; n=fract(n+fract(uTime*7.13)*0.618);
        float cs=dot(d,uSunDir); float g=0.72; float ph=(1.0-g*g)/pow(1.0+g*g-2.0*g*cs,1.5)*0.0796+0.022;
        vec3 sum=vec3(0.0); float prev=0.0;
        for(int i=0;i<18;i++){ float t=(float(i)+n)/18.0; float s=L*t*t; vec3 p=uCam+d*s; float ds=s-prev; prev=s; vec2 cu=cityUv(p.xz); float inC=inCity(cu);
          float gr=texture2D(uHeights,cu).r; float h=max(p.y-gr,0.0);
          float wisp=0.55+0.9*texture2D(uNoise,p.xz*0.011+vec2(uTime*0.004,p.y*0.03)).r;
          float den=exp(-h*0.055)*wisp*uMist;
          float e=texture2D(uFieldA,cu).g; e*=e; float dh=h-3.7;
          sum+=ds*den*(uSunCol*ph*sunField(p)+uLampCol*e*uLamp*1.05*exp(-dh*dh*0.10)*inC); }
        gl_FragColor=vec4(sum*0.0062,uNF.x*uNF.y/(uNF.y-(uNF.y-uNF.x)*depth)); }` })
  }
  update() { const u = this.mat.uniforms; (u.uInv.value as THREE.Matrix4).multiplyMatrices(this.cam.matrixWorld, this.cam.projectionMatrixInverse); (u.uCam.value as THREE.Vector3).setFromMatrixPosition(this.cam.matrixWorld); (u.uNF.value as THREE.Vector2).set(this.cam.near, this.cam.far) }
  override setDepthTexture(t: THREE.Texture) { this.mat.uniforms.tDepth.value = t }
  override setSize(w: number, h: number) { this.rt.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.size.value.set(this.rt.width, this.rt.height) }
  override render(r: THREE.WebGLRenderer) { r.setRenderTarget(this.rt); r.render(this.scene, this.camera) }
}
/** Lays the mist over the picture. Each point borrows from the neighbours at its own distance, so edges stay clean. */
class MistEffect extends Effect {
  constructor(mist: MistPass) {
    super('MistMix', /* glsl */`
      uniform sampler2D tMist; uniform vec2 uMistSize;
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
        float z=-getViewZ(depth); vec2 p=uv*uMistSize-0.5, f=fract(p), b=floor(p)+0.5; vec4 c=vec4(0.0);
        for(int j=0;j<2;j++) for(int i=0;i<2;i++){ vec2 o=vec2(float(i),float(j)); vec4 m=texture2D(tMist,(b+o)/uMistSize); vec2 w=mix(1.0-f,f,o); float k=(w.x*w.y+0.01)/(0.02+abs(m.a-z)/z); c+=vec4(m.rgb*k,k); }
        outputColor=vec4(inputColor.rgb+c.rgb/c.a,inputColor.a); }`,
    { attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.NORMAL, uniforms: new Map<string, THREE.Uniform>([['tMist', new THREE.Uniform(mist.rt.texture)], ['uMistSize', mist.size]]) })
  }
}
/** Measures how bright the view is, so the eye can adapt between open squares and deep lanes. */
class MeterPass extends Pass {
  private rt = new THREE.WebGLRenderTarget(24, 14, { depthBuffer: false }); private buf = new Uint8Array(24 * 14 * 4); private n = 0; private busy = false; level = 0.2; ready = false
  constructor(mist: THREE.Texture) {
    super('Meter'); this.needsSwap = false
    this.fullscreenMaterial = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, m: { value: mist } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u=position.xy*0.5+0.5; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: 'varying vec2 u; uniform sampler2D t,m; void main(){ float s=0.; for(int i=0;i<4;i++) for(int j=0;j<4;j++){ vec2 q=u+(vec2(float(i),float(j))-1.5)*vec2(0.0104,0.0178); vec3 c=min(texture2D(t,q).rgb+texture2D(m,q).rgb,vec3(3.0)); s+=log2(max(dot(c,vec3(0.2126,0.7152,0.0722)),0.0006)); } gl_FragColor=vec4(vec3((s/16.0+11.0)/14.0),1.); }' })
  }
  render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget | null) {
    if (this.busy || this.n++ % 5) return
    ;(this.fullscreenMaterial as THREE.ShaderMaterial).uniforms.t.value = input!.texture; r.setRenderTarget(this.rt); r.render(this.scene, this.camera); this.busy = true
    r.readRenderTargetPixelsAsync(this.rt, 0, 0, 24, 14, this.buf).then(() => { let s = 0, w = 0; for (let y = 0; y < 14; y++) for (let x = 0; x < 24; x++) { const k = (y > 9 ? 0.45 : 1) * (1 - Math.abs(x - 11.5) / 22); s += this.buf[(y * 24 + x) * 4] * k; w += k } this.level = 2 ** (s / w / 255 * 14 - 11); this.ready = true }).catch(() => {}).finally(() => { this.busy = false })
  }
}
/** Remembers how far away everything in a picture is, measured along the ground from where you stand. */
class GrabPass extends Pass {
  readonly rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); want = false; private mat: THREE.ShaderMaterial
  constructor(private cam: THREE.PerspectiveCamera, at: THREE.Vector3) {
    super('Grab'); this.needsSwap = false; this.needsDepthTexture = true
    this.fullscreenMaterial = this.mat = new THREE.ShaderMaterial({ uniforms: { tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uAt: { value: at } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u=position.xy*0.5+0.5; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: `varying vec2 u; uniform highp sampler2D tDepth; uniform mat4 uInv; uniform vec3 uCam, uAt; void main(){ float z=texture2D(tDepth,u).r; vec4 q=uInv*vec4(u*2.0-1.0,z*2.0-1.0,1.0); vec3 P=q.xyz/q.w, d=normalize(P-uCam); float far=length(P.xz-uAt.xz)+abs(P.y-uAt.y)*0.45; if(z>0.99999) far=120.0+240.0*max(d.y,0.0); gl_FragColor=vec4(min(far,420.0)); }` })
  }
  override setDepthTexture(t: THREE.Texture) { this.mat.uniforms.tDepth.value = t }
  override setSize(w: number, h: number) { this.rt.setSize(w, h) }
  override render(r: THREE.WebGLRenderer) { if (!this.want) return; const u = this.mat.uniforms; (u.uInv.value as THREE.Matrix4).multiplyMatrices(this.cam.matrixWorld, this.cam.projectionMatrixInverse); (u.uCam.value as THREE.Vector3).setFromMatrixPosition(this.cam.matrixWorld); r.setRenderTarget(this.rt); r.render(this.scene, this.camera) }
}
/** Exposure, filmic curve and a gentle warm/cool split, vignette and grain. */
class FinishEffect extends Effect {
  constructor() {
    super('Finish', /* glsl */`
      uniform float uExp, uFade, uFocus, uT, uWave, uRush; uniform sampler2D tOld, tFar, tNoise; uniform vec2 uHere;
      vec3 toLin(vec3 c){ return mix(c/12.92,pow((c+0.055)/1.055,vec3(2.4)),step(0.04045,c)); }
      // The picture from before stays where the wave has not come yet. At its edge the air glows, and days and nights pass over what is about to go.
      vec3 otherTime(vec3 now,vec2 uv){
        float asp=resolution.x/resolution.y, d=texture2D(tFar,uv).r; vec4 n=texture2D(tNoise,uv*vec2(asp,1.0)*0.55), m=texture2D(tNoise,uv*vec2(asp,1.0)*2.3+uRush*0.05); float e=d*(1.0+(n.r-0.5)*0.55+(m.g-0.5)*0.16)-uWave, w=0.12+uWave*0.045;
        float close=exp(-max(e,0.0)/(w*5.0)); vec2 dir=(uv-uHere)/max(length(uv-uHere),0.02); vec2 q=clamp(uv-dir*close*0.010*(0.6+0.8*m.r),0.001,0.999); vec3 o=toLin(texture2D(tOld,q).rgb);
        float day=0.5+0.5*sin(uRush), dl=dot(o,vec3(0.2126,0.7152,0.0722)); o=mix(o,mix(o*vec3(0.50,0.62,0.95)*0.74,mix(vec3(dl),o,0.62)*vec3(1.16,1.05,0.86),day),smoothstep(0.0,5.0,uRush)*0.62);
        float keep=smoothstep(-0.10,0.10,e/w), rim=exp(-e*e/(w*w)*3.0), veil=exp(-abs(e)/(w*3.2)), grit=smoothstep(0.62,0.80,m.b*0.6+n.g*0.4);
        vec3 c=mix(now,o,keep); c+=(vec3(1.0,0.62,0.26)*rim*(0.55+0.9*grit)+vec3(1.0,0.50,0.20)*veil*0.16)*smoothstep(0.0,0.6,uWave); return c; }
      vec3 rrt(vec3 v){ vec3 a=v*(v+0.0245786)-0.000090537; vec3 b=v*(0.983729*v+0.4329510)+0.238081; return a/b; }
      vec3 film(vec3 c){ const mat3 A=mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777); const mat3 B=mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602); return clamp(B*rrt(A*(c*1.08)),0.0,1.0); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 c=film(max(inputColor.rgb,0.0)*uExp);
        float l=dot(c,vec3(0.2126,0.7152,0.0722));
        c=mix(c,c*vec3(0.94,0.99,1.10),(1.0-smoothstep(0.0,0.34,l))*0.55);
        c=mix(c,c*vec3(1.045,1.0,0.945),smoothstep(0.3,0.9,l)*0.7);
        c=mix(vec3(l),c,1.08);
        vec2 q=(uv-0.5)*vec2(1.0,0.86); float vg=smoothstep(0.92,0.28,length(q)); c*=mix(0.74,1.0,vg);
        float side=smoothstep(0.62,0.0,uv.x)*uFocus; c*=1.0-side*0.35;
        float gr=fract(sin(dot(uv*vec2(1231.7,917.3)+uT,vec2(12.9898,78.233)))*43758.5453)-0.5; c=max(c+gr*(0.0006+0.030*c),0.0);
        if(uWave>=0.0) c=otherTime(c,uv);
        outputColor=vec4(c*(1.0-uFade),1.0); }`,
    { blendFunction: BlendFunction.NORMAL, uniforms: new Map<string, THREE.Uniform>([['uWave', new THREE.Uniform(-1)], ['uRush', new THREE.Uniform(0)], ['tOld', new THREE.Uniform(null)], ['tFar', new THREE.Uniform(null)], ['tNoise', new THREE.Uniform(null)], ['uHere', new THREE.Uniform(new THREE.Vector2(0.5, 0.4))], ['uExp', new THREE.Uniform(1)], ['uFade', new THREE.Uniform(0)], ['uFocus', new THREE.Uniform(0)], ['uT', new THREE.Uniform(0)]]) })
  }
}

export class Post {
  readonly composer: EffectComposer; readonly ao: { configuration: Record<string, unknown>; enabled: boolean }; private finish = new FinishEffect(); readonly mist: MistPass; readonly meter: MeterPass; private base = 1; private adapt = 1; key = 0.2; readonly bloom: BloomEffect
  private readonly grab: GrabPass; private old: THREE.FramebufferTexture | null = null; private readonly here = new THREE.Vector3()
  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 4 })
    this.composer.outputBuffer.samples = 0 // only the town itself has edges to smooth, the effects after it do not
    this.composer.addPass(new RenderPass(scene, camera))
    const ao = new N8AOPostPass(scene, camera, innerWidth, innerHeight)
    Object.assign(ao.configuration, { aoRadius: 1.4, distanceFalloff: 0.8, intensity: 2.1, halfRes: true, depthAwareUpsampling: true, gammaCorrection: false, aoSamples: 14, denoiseSamples: 8, denoiseRadius: 12, color: new THREE.Color(0.02, 0.015, 0.02) })
    this.composer.addPass(ao); this.ao = ao
    this.composer.addPass(this.grab = new GrabPass(camera, this.here)); this.finish.uniforms.get('tFar')!.value = this.grab.rt.texture
    this.mist = new MistPass(camera); this.meter = new MeterPass(this.mist.rt.texture)
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.05, luminanceSmoothing: 0.35, intensity: 0.85, radius: 0.72 })
    this.composer.addPass(this.mist); this.composer.addPass(this.meter); this.composer.addPass(new EffectPass(camera, new MistEffect(this.mist), this.bloom, this.finish))
  }
  set exposure(v: number) { this.base = v }
  /** Jump straight to the right exposure after a cut. */
  settle() { this.meter.ready = false; this.snap = 3 }
  private snap = 3
  set fade(v: number) { this.finish.uniforms.get('uFade')!.value = v }
  get fade() { return this.finish.uniforms.get('uFade')!.value as number }
  set focus(v: number) { this.finish.uniforms.get('uFocus')!.value = v }
  render(dt: number) {
    if (this.meter.ready) { const want = Math.min(2.7, Math.max(0.78, (this.key / (this.meter.level * this.base)) ** 0.62)); if (this.snap > 0) { this.adapt = want; this.snap--; this.meter.ready = false } else this.adapt += (want - this.adapt) * (1 - Math.exp(-dt * (want < this.adapt ? 2.6 : 1.3))) }
    this.finish.uniforms.get('uExp')!.value = this.base * this.adapt
    this.finish.uniforms.get('uT')!.value = Math.random(); this.composer.render(dt) }
  resize(w: number, h: number) { this.composer.setSize(w, h) }
  /** Keeps the next picture, seen from `here`, so another time can spread out over it. */
  keep(here: THREE.Vector3) { this.here.copy(here); this.grab.want = true; this.finish.uniforms.get('tNoise')!.value = G.uNoise.value; const p = here.clone().project(this.camera); (this.finish.uniforms.get('uHere')!.value as THREE.Vector2).set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5) }
  /** Call right after the picture has been drawn. True once it is kept. */
  kept() {
    if (!this.grab.want) return false; this.grab.want = false; const r = this.renderer, s = r.getDrawingBufferSize(new THREE.Vector2()); if (!this.old || this.old.image.width !== s.x || this.old.image.height !== s.y) { this.old?.dispose(); this.old = new THREE.FramebufferTexture(s.x, s.y); this.old.minFilter = this.old.magFilter = THREE.LinearFilter; this.finish.uniforms.get('tOld')!.value = this.old }
    r.setRenderTarget(null); r.copyFramebufferToTexture(this.old); return true
  }
  /** How far the other time has spread, in metres. Below zero there is none. */
  wave(m: number, rush = 0) { this.finish.uniforms.get('uWave')!.value = m; this.finish.uniforms.get('uRush')!.value = rush }
}
