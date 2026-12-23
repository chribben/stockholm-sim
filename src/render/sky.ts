import * as THREE from 'three'
import { G, GLSL_COMMON } from './lighting'

/** Sky dome with drifting, sun-lit clouds and stars. Also rendered (without the sun disc) as the city's ambient light. */
export class Sky {
  readonly mesh: THREE.Mesh; private env: THREE.Scene; private envMat: THREE.ShaderMaterial; private pmrem: THREE.PMREMGenerator; private rt?: THREE.WebGLRenderTarget
  constructor(renderer: THREE.WebGLRenderer) {
    const make = (env: number) => new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...G, uEnv: { value: env } },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); gl_Position=p.xyww; }',
      fragmentShader: GLSL_COMMON + /* glsl */`varying vec3 vD; uniform float uEnv, uCover;
      float fb(vec2 p){ return texture2D(uNoise,p).r*0.6+texture2D(uNoise,p*2.7+0.31).g*0.28+texture2D(uNoise,p*7.3+0.7).b*0.12; }
      void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d);
        float up=max(d.y,0.0);
        if(d.y>0.0){
          float s=max(dot(d,uSunDir),0.0);
          // soft cumulus bank
          vec2 w=vec2(uTime*0.00045,uTime*0.00016);
          vec2 p=d.xz/(d.y+0.16)*0.105+w;
          #ifdef SNOW
          float cov=mix(0.46,0.40,uSnow);
          #else
          float cov=0.46;
          #endif
          cov-=uCover; float n=fb(p), n2=fb(p+normalize(uSunDir.xz+1e-4)*0.022*(1.0-0.5*up));
          float den=smoothstep(cov,cov+0.24,n);
          float lit=clamp((n-n2)*3.2+0.62-den*0.24,0.0,1.3);
          vec3 shade=mix(uHor*0.62+uZen*0.30,uCloud,clamp(lit,0.0,1.0));
          shade+=uCloud*uGlow*(pow(s,8.0)*0.9*(1.0-den*0.55))*smoothstep(-0.1,0.05,uSunDir.y);
          float fade=smoothstep(0.015,0.17,d.y);
          c=mix(c,shade*(0.86+0.22*lit),den*0.88*fade);
          // high feathered cirrus
          vec2 q=d.xz/(d.y+0.30)*vec2(0.055,0.20)+w*2.0; float ci=smoothstep(0.50,0.86,texture2D(uNoise,q).g*0.65+texture2D(uNoise,q*vec2(3.1,1.7)).r*0.35);
          c=mix(c,uCloud*1.02+uGlow*0.10,ci*0.34*fade*(1.0-den));
          // stars
          if(uNight>0.02&&uEnv<0.5){ vec3 g=floor(d*210.0); float h=hash21(g.xy+g.z*17.3); vec3 f=fract(d*210.0)-0.5; float tw=0.7+0.3*sin(uTime*2.0+h*90.0);
            c+=vec3(0.85,0.92,1.0)*step(0.9972,h)*smoothstep(0.42,0.05,length(f))*uNight*tw*(1.0-den)*smoothstep(0.05,0.4,d.y)*1.1; }
          if(uEnv<0.5){ float disc=smoothstep(0.99990,0.99996,dot(d,uSunDir)); c+=uSunCol*disc*7.0*(1.0-den*0.85); }
        } else {
          vec3 gr=uHor*0.16+uZen*0.05+uSunCol*vec3(0.62,0.48,0.36)*max(uSunDir.y,0.0)*0.12;
          #ifdef SNOW
          gr=mix(gr,gr*1.6+uHor*0.24+uZen*0.10,uSnow);
          #endif
          c=mix(c,gr,smoothstep(0.0,uEnv>0.5?0.12:0.30,-d.y));
        }
        gl_FragColor=vec4(c*mix(1.0,uAmb,uEnv),1.0); }`,
    })
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), make(0)); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10
    this.env = new THREE.Scene(); this.envMat = make(1); const m = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), this.envMat); m.frustumCulled = false; this.env.add(m)
    this.pmrem = new THREE.PMREMGenerator(renderer)
  }
  updateEnvironment(scene: THREE.Scene) { const rt = this.pmrem.fromScene(this.env, 0, 0.1, 50, { size: 128 }); scene.environment = rt.texture; this.rt?.dispose(); this.rt = rt }
}
