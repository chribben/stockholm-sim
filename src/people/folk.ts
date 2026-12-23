// Draws people. Each garment is one instanced mesh; the bones of everybody live in one small texture.
import * as THREE from 'three'
import { HAND } from '../core/device'
import { XMAS } from '../core/season'
import { cityMaterial, G } from '../render/lighting'
import { ARM, B, PERIOD, REST, type Mesh, PART, type Wear, WEAR, WINTER } from './body'
import { EYE, FACE, LINE, SPAN } from './head'
import { type Body, pose } from './pose'
import type { Done, Job } from './sculptor'

/** The most people there can be at once. */
export const ROWS = 300
const TEXELS = 48, SLOT = B.count * 3, F = (v: number) => v.toFixed(5)
/** Colours in the order the shader reads them: skin, hair, top, legs, shoes, accent, thing in the hand. */
export interface Look { wear: Wear[]; colours: THREE.Color[]; old: number; man: number; beard: number; fat: number; bald: number }
/** Only these are cut into strands and threads. The rest is solid, which spares the graphics chip everything hidden behind it. */
const CUT: Wear[] = ['short', 'crop', 'bob', 'long', 'bun', 'curls', 'whiskers', 'beard', 'scarf', 'wig']
const HATS: Wear[] = ['beanie', 'cap', 'santa', 'crown', 'cone', 'veil', 'hood', 'barett', 'kettle'], LONG: Wear[] = ['coat', 'raincoat', 'gown', 'tomte', 'dress', 'kirtle', 'mantua', 'cotte', 'robe', 'justau']
interface Cloth { geo: THREE.InstancedBufferGeometry; who: THREE.InstancedBufferAttribute; mesh: THREE.Mesh; n: number; plain: THREE.Material; cut: boolean; fading: boolean }

/** Strands (fine, middling, in clumps) and an even noise for cloth. Kept in half floats: fine relief cannot be read from 256 steps. */
function strands() {
  const W = 512, H = 128, out = new Uint16Array(W * H * 4), rnd = (i: number) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v) }, q = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  const noise = (x: number, y: number, fx: number, fy: number, k: number) => { x *= fx; y *= fy; const i = Math.floor(x), j = Math.floor(y), u = q(x - i), v = q(y - j), g = (a: number, b: number) => rnd(((a + fx) % fx) + ((b + fy) % fy) * 977 + k * 7919); return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = i / W, y = j / H, o = (j * W + i) * 4, v = [noise(x, y, 128, 3, 1) * 0.7 + noise(x, y, 64, 2, 2) * 0.3, noise(x, y, 32, 2, 3) * 0.7 + noise(x, y, 17, 3, 4) * 0.3, noise(x, y, 9, 2, 5), noise(x, y, 32, 8, 6) * 0.5 + noise(x, y, 64, 16, 7) * 0.28 + noise(x, y, 128, 32, 8) * 0.22]; for (let k = 0; k < 4; k++) out[o + k] = THREE.DataUtils.toHalfFloat(v[k]) }
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}

/** Bones, and the shape of this particular person: everybody wears the same meshes, stretched to their own face and figure. */
const SKIN_VERT = /* glsl */`
attribute vec4 aSkin; attribute vec3 aWgt; attribute vec3 iWho; uniform highp sampler2D uBones;
mat3x4 bones(){ mat3x4 m=mat3x4(0.0); int r=int(iWho.x+0.5); for(int i=0;i<3;i++){ int c=int(aSkin[i]+0.5)*3; float w=aWgt[i]; m[0]+=w*texelFetch(uBones,ivec2(c,r),0); m[1]+=w*texelFetch(uBones,ivec2(c+1,r),0); m[2]+=w*texelFetch(uBones,ivec2(c+2,r),0); } return m; }
float bell(float v,float w){ v/=w; return exp(-v*v); }
vec3 figure(vec3 p){
  int r=int(iWho.x+0.5); float man=texelFetch(uBones,ivec2(${SLOT + 1},r),0).a, fat=texelFetch(uBones,ivec2(${SLOT + 3},r),0).a, talk=p.y>1.5?texelFetch(uBones,ivec2(${SLOT + 5},r),0).a:0.0; vec4 g=fract(iWho.z*vec4(13.71,29.37,53.13,91.7))*2.0-1.0; float ax=abs(p.x), sx=p.x<0.0?-1.0:1.0;
  int own=int(texelFetch(uBones,ivec2(${SLOT + 6},r),0).a+0.5);
  { float part=mod(aSkin.w,32.0); if(p.y>1.60&&(part==1.0||(part>19.5&&part<24.5))&&part!=23.0&&(own&1)>0){ float k=smoothstep(1.645,1.705,p.y-p.z*0.25); p.xz=vec2(0.0,-0.014)+(p.xz-vec2(0.0,-0.014))*(1.0-0.085*k); p.y=1.675+(p.y-1.675)*(1.0-0.10*k); }
    // hands in the pockets slip out of sight, and legs keep clear of a long coat
    if((own&2)>0&&part==0.0&&p.y<1.06){ vec2 q=vec2(ax-${F(REST.wrist[0])},p.y-${F(REST.wrist[1])}), u=vec2(${F(Math.sin(ARM))},-${F(Math.cos(ARM))}); float l=max(dot(q,u),0.0); q-=u*l*0.86; p.x=sx*(${F(REST.wrist[0])}+q.x); p.y=${F(REST.wrist[1])}+q.y; p.z=mix(p.z,-0.015,smoothstep(0.0,0.06,l)*0.65); }
    if((own&4)>0&&part==3.0){ float k=0.20*smoothstep(0.45,0.62,p.y); p.x=sx*0.085+(p.x-sx*0.085)*(1.0-k); p.z*=1.0-k; }
    if(part==3.0){ float k=0.085*smoothstep(0.86,0.94,p.y); p.xz*=1.0-k; }
    if((own&16)>0&&part==4.0&&p.y>0.09){ float k=0.36*smoothstep(0.09,0.14,p.y); p.x=sx*0.09+(p.x-sx*0.09)*(1.0-k); p.z=-0.012+(p.z+0.012)*(1.0-k); p.y=min(p.y,0.16); }
    if((own&32)>0&&part==5.0&&p.y<1.47&&p.y>1.0){ p.z+=sign(p.z)*0.017*smoothstep(0.03,0.09,abs(p.z)); p.x*=1.04; }
    if((own&8)>0&&part==3.0&&p.y<0.34){ float k=0.34*smoothstep(0.30,0.24,p.y); p.x=sx*0.09+(p.x-sx*0.09)*(1.0-k); p.z=-0.010+(p.z+0.010)*(1.0-k); } }
  if(p.y>1.50){ float k=smoothstep(1.50,1.57,p.y), low=smoothstep(1.645,1.57,p.y), full=max(fat,0.0);
    float nose=bell(p.x,0.015)*bell(p.y-1.622,0.024)*smoothstep(0.076,0.096,p.z), chin=bell(p.x,0.030)*bell(p.y-1.548,0.022)*smoothstep(0.03,0.065,p.z), cheek=bell(ax-0.046,0.024)*bell(p.y-1.600,0.028)*smoothstep(0.0,0.03,p.z), brow=bell(p.y-1.674,0.012)*smoothstep(0.055,0.080,p.z);
    p.z+=nose*(0.0050*g.w+0.0015)+chin*0.0050*g.y+brow*0.0022*g.x*man; p.y+=nose*0.0040*g.x-chin*0.0040*g.z; p.x+=sx*(cheek*(0.0045*g.z+0.0065*fat)+nose*ax*0.35*g.y); p.z+=cheek*(0.0025*g.z+0.0035*fat);
    p.x*=1.0+k*(0.030*g.x+low*(0.045*g.w+0.080*full)); p.y+=k*0.040*g.y*(p.y-1.65); p.z+=low*full*0.010*smoothstep(0.02,0.05,p.z)*smoothstep(1.56,1.53,p.y)*smoothstep(1.500,1.530,p.y);
    if(talk>0.002){ float jaw=smoothstep(1.5870,1.5815,p.y)*smoothstep(0.0,0.05,p.z)*smoothstep(1.500,1.545,p.y); p.y-=jaw*talk*0.0125; p.z-=jaw*talk*0.0035; } }
  if(p.y<1.56){ float F=fat*(fat<0.0?0.075:0.140), w=1.0-man, down=smoothstep(1.52,1.43,p.y); vec2 a=vec2(ax-0.156,p.y-1.392); float arm=0.0; for(int i=0;i<3;i++){ float b=aSkin[i]; if(b>2.5&&b<6.5) arm+=aWgt[i]; }
    float shoulder=0.035*man-0.050*w+F*0.45, body=F*mix(0.45,1.0,smoothstep(1.42,1.12,p.y))+mix(shoulder-F*0.45,0.0,smoothstep(1.42,1.22,p.y))-0.045*w*bell(p.y-1.12,0.10)+0.045*w*bell(p.y-0.90,0.13)-0.020*man*bell(p.y-0.92,0.13);
    float legs=smoothstep(0.90,0.80,p.y)*(1.0-smoothstep(0.24,0.34,ax)); float bx=mix(p.x*(1.0+body),sx*0.09*(1.0+F*0.4)+(p.x-sx*0.09)*(1.0+F*0.75),legs*(aSkin.w>14.5&&aSkin.w<17.5||aSkin.w==11.0||(aSkin.w>24.5&&aSkin.w<28.5)?0.0:1.0));
    float ap=(a.x*${F(Math.cos(ARM))}+a.y*${F(Math.sin(ARM))})*(F*0.75-0.05*w); vec3 q=vec3(mix(bx,p.x+sx*(0.156*shoulder+ap*${F(Math.cos(ARM))}),arm),p.y+arm*ap*${F(Math.sin(ARM))},p.z*(1.0+mix(body*0.9,F*0.7-0.05*w,arm)));
    q.z+=(1.0-arm)*(bell(p.y-1.055,0.13)*smoothstep(0.0,0.11,p.z)*0.050*max(fat,0.0)*max(fat,0.0)+w*0.016*bell(ax-0.062,0.045)*bell(p.y-1.275,0.055)*smoothstep(0.04,0.10,p.z)); p=mix(p,q,down); }
  return p; }
`
/** The hairline as a function of the angle round the head, the same one the hair is cut to. */
const HAIRLINE = `float hairline(float a){ float y=${F(LINE[0][1])}; ${LINE.slice(1).map((q, i) => `y=mix(y,${F(q[1])},smoothstep(${F(LINE[i][0])},${F(q[0])},a));`).join(' ')} return y; }`
/** Skin, painted in the coordinates of the resting head: blood under it, eyes that look about and blink, brows, lips, stubble. */
const SKIN_FRAG = /* glsl */`
  gFr=0.50; float young=step(vTr.z,-0.5), hairy=max(vTr.z,0.0); float fair=smoothstep(0.10,0.55,c.r), male=vTr.y, old=vTr.x; vec3 hairC=vCol2; c*=mix(0.95,1.05,n.r)*mix(0.97,1.03,f.g);
  if(vP.y>1.42){
    float a=atan(ax,vP.z+0.005), y=vP.y, front=smoothstep(0.0,0.03,vP.z), hy=hairline(a)+(n.b-0.5)*0.010; vec4 fine=texture2D(uNoise,vec2(a*2.7,y*30.0)+vSeed*5.0), hairs=texture2D(uNoise,vec2(a*7.0+y*9.0*sign(vP.x),y*7.0));
    // relief: which way the skin faces, and how deep it lies
    float inside=smoothstep(1.515,1.535,y)*smoothstep(1.762,1.745,y)*smoothstep(1.92,1.75,a); vec4 t=vec4(vWN,1.0);
    if(inside>0.0){ vec2 u=vec2(clamp(a/${F(SPAN.a)},0.004,0.996)*0.25,(y-${F(SPAN.y0)})/${F(SPAN.y1 - SPAN.y0)}); float s=male>0.5?0.5:0.0; t=mix(texture2D(uFace,u+vec2(s,0.0)),texture2D(uFace,u+vec2(s+0.25,0.0)),old); vec3 e=t.rgb*2.0-1.0; if(vP.x<0.0) e.x=-e.x; int r=int(vRow+0.5); e=normalize(vec3(dot(texelFetch(uBones,ivec2(${B.head * 3},r),0).xyz,e),dot(texelFetch(uBones,ivec2(${B.head * 3 + 1},r),0).xyz,e),dot(texelFetch(uBones,ivec2(${B.head * 3 + 2},r),0).xyz,e))); gWn=e; gWk=inside*smoothstep(0.15,0.55,dot(e,normalize(vWN))); t.a=mix(1.0,t.a,inside); }
    // blood close to the surface: cheeks, nose, ears and chin, more of it in the cold
    vec2 ck=vec2(ax-0.047,y-1.6215)/vec2(0.019,0.015); float nose=exp(-(ax*ax+pow(y-1.6150,2.0))*6500.0)*smoothstep(0.085,0.100,vP.z), ear=smoothstep(0.070,0.078,ax)*smoothstep(1.605,1.62,y)*smoothstep(1.68,1.665,y)*smoothstep(0.02,0.0,vP.z), chin=exp(-(ax*ax*1400.0+pow(y-1.550,2.0)*3600.0))*front;
    float blood=(0.55*exp(-dot(ck,ck))*front+0.42*nose+0.60*ear+0.20*chin)*(${XMAS ? '1.0' : '0.62'})*(0.6+0.8*f.r)*(0.75+0.5*fract(vSeed*23.0)); c=mix(c,c*mix(vec3(0.97,0.82,0.80),vec3(1.10,0.66,0.62),fair),blood);
    c*=mix(vec3(1.0),vec3(1.02,0.99,0.93),smoothstep(1.685,1.71,y)*0.6);
    float pouch=exp(-pow((ax-0.0290)/0.0125,2.0)-pow((y-1.6395)/0.0050,2.0))*front; c*=mix(vec3(1.0),vec3(0.80,0.73,0.80),pouch*(0.30+0.55*old));
    c*=1.0-0.13*fair*step(0.62,fract(vSeed*7.7))*smoothstep(0.60,0.68,grain(vec2(a*0.09,y)*13.0+vSeed))*exp(-dot(ck,ck)*0.5)*front*(1.0-male*0.5); c*=1.0-0.08*old*smoothstep(0.60,0.74,grain(vec2(a*0.09,y)*4.0+vSeed)); c*=0.95+0.10*grain(vec2(a*0.09,y)*1.3+vSeed*2.0);
    // ---- lips
    float line=1.5842+0.0011*cos(min(ax/0.0125,1.4)*2.2)+0.012*max(0.0,ax-0.018), up=line+0.0078-ax*0.20-0.0016*exp(-ax*ax/0.00001), lo=line-0.0098+ax*ax*13.0; float lip=smoothstep(up+0.0008,up-0.0008,y)*smoothstep(lo-0.0010,lo+0.0010,y)*smoothstep(0.0255,0.0225,ax)*smoothstep(0.045,0.055,vP.z);
    float paint=(1.0-male)*step(-0.5,vTr.z)*(1.0-old*0.5)*smoothstep(0.35,0.75,fract(vSeed*31.3)); vec3 rouge=mix(vec3(0.42,0.055,0.060),vec3(0.36,0.10,0.10),fract(vSeed*47.0))*mix(vec3(0.62,0.50,0.45),vec3(1.0),fair), lc=mix(c*mix(vec3(0.86,0.66,0.66),vec3(0.94,0.60,0.58),fair),rouge*mix(0.55,1.0,fair),paint*0.72);
    c=mix(c,lc*(0.92+0.16*fine.r),lip*(0.88-0.30*male*fair-0.2*old)); gFr=mix(gFr,0.34,lip*(0.6+0.4*paint)); float gap=smoothstep(0.0255,0.0215,ax)*front; c*=1.0-gap*(0.62*bell(y-line,0.0009)*near+0.28*bell(y-line,0.0022)); { float g=gap*bell(y-line,0.0024); gFr=mix(gFr,0.95,g); gWk*=1.0-0.75*g; }
    float within=0.0; if(vMouth>0.01){ float hole=vMouth*0.0036; vec2 m=vec2(ax/(0.0215-0.004*vMouth),(y-line+hole*0.55)/(hole+0.0002)); float o=smoothstep(1.15,0.80,length(m)); vec3 deep=mix(vec3(0.050,0.012,0.012),vec3(0.34,0.30,0.25),smoothstep(0.30,0.60,vMouth)*smoothstep(0.25,0.40,(y-line+hole*0.55)/hole)*smoothstep(0.90,0.55,ax/0.018)); within=o*front; c=mix(c,deep,within); gFr=mix(gFr,0.85,within); }
    // ---- stubble and brows, and the shadow of cut hair at the hairline
    float L=mix(1.5995,1.6480,smoothstep(0.034,0.070,ax)), grow=smoothstep(L+0.006,L-0.005,y)*smoothstep(1.490,1.525,y)*smoothstep(-0.02,0.01,vP.z)*(1.0-lip)*(1.0-0.8*bell(ax-0.012,0.010)*bell(y-1.571,0.005)); c=mix(c,mix(c*0.55,hairC,0.55),grow*hairy*(0.50+0.60*smoothstep(0.40,0.62,grain(vec2(a*0.09,y)*26.0)*mix(1.0,0.75+0.5*fine.r,near)))); c=mix(c,c*vec3(0.90,0.95,0.98),grow*male*0.55*fair);
    float by=y-mix(1.6722,1.6700,male)-mix(0.0050,0.0036,male)*sin(clamp((ax-0.010)/0.040,0.0,1.0)*2.4)-0.0016*(fract(vSeed*67.0)-0.5)+max(0.0,ax-0.038)*0.22, th=mix(0.0030,0.0043,male)*mix(1.0,0.45,smoothstep(0.022,0.050,ax))*(0.85+0.4*fract(vSeed*19.0)), bs=texture2D(uStrand,vec2(ax*7.0+y*(8.0-ax*200.0)*0.55,y*1.5+vSeed)).r, brow=smoothstep(th*1.45,th*0.35,abs(by)+(bs-0.5)*0.0048)*smoothstep(0.0085,0.0140,ax)*smoothstep(0.0530,0.0450,ax)*front; c=mix(c,hairC*mix(0.55,0.75,old),brow*(0.66+0.22*male)*(0.60+0.70*bs));
    float cut=smoothstep(hy-0.0075,hy+0.0065,y+(hairs.g-0.5)*0.014)*smoothstep(1.52,1.56,y); if(vTr.w>0.5) cut*=smoothstep(1.7150,1.6950,y+(hairs.g-0.5)*0.02)*smoothstep(0.95,1.15,a); c=mix(c,hairC*(0.55+0.5*hairs.r),cut*(vTr.w>0.5?0.72:0.90)); gFr=mix(gFr,0.7,max(cut,grow*hairy));
    // ---- eyes
    float ex=ax-${F(EYE.x)}, ey=y-${F(EYE.y)}, big=mix(1.08,1.0,male)*mix(1.0,0.90,old);
    if(vP.z>0.045&&abs(ex)<0.0240&&abs(ey)<0.014){
      float beat=uTime*(0.23+0.08*fract(vSeed*71.0))+vSeed*31.0, blink=smoothstep(0.030,0.012,abs(fract(beat)-0.5))+smoothstep(0.022,0.008,abs(fract(beat*0.37+0.2)-0.5)); blink=min(blink,1.0);
      float u=ex/${F(EYE.w)}, v=clamp(1.0-u*u,-0.5,1.0), tl=${F(EYE.tilt)}*u, hi=tl+mix(${F(EYE.up)}*big*v*(1.0-0.22*u),-${F(EYE.low)}*big*v*0.85,blink), bot=tl-${F(EYE.low)}*big*v, aa=0.00045+fwidth(y)*0.5; float open=smoothstep(-aa,aa,hi-ey)*smoothstep(-aa,aa,ey-bot)*step(abs(u),1.0);
      // the eyes rest on something for a moment, then jump to something else
      float hop=floor(uTime*0.55+vSeed*13.0+0.35*sin(uTime*0.41+vSeed*9.0)); vec2 gz=(vec2(hash21(vec2(hop,vSeed*91.0)),hash21(vec2(hop+7.0,vSeed*57.0)))-0.5)*vec2(0.24,0.09)-vec2(0.0,0.02); vec3 d=normalize(vec3(vP.x-sign(vP.x)*${F(EYE.x)},ey,max(vP.z-${F(EYE.z)},0.004))); vec2 i=d.xy-gz; float ri=length(i), th2=atan(i.y,i.x);
      float hue=fract(vSeed*3.77), dark=smoothstep(0.10,0.02,dot(hairC,vec3(0.333)))*step(0.30,fract(vSeed*17.3)); dark=max(dark,1.0-smoothstep(0.30,0.55,vCol.r)); vec3 iris=hue<0.50?vec3(0.11,0.20,0.30):(hue<0.72?vec3(0.16,0.21,0.20):(hue<0.86?vec3(0.15,0.18,0.09):vec3(0.20,0.12,0.045))); iris=mix(iris,vec3(0.070,0.032,0.014),dark); float fib=texture2D(uNoise,vec2(th2*1.1+vSeed*9.0,ri*0.7)).r; iris*=0.55+1.0*fib; iris=mix(iris*0.35,iris,smoothstep(0.52,0.42,ri)); iris=mix(iris,iris*vec3(1.5,1.3,0.9),smoothstep(0.30,0.20,ri)*(1.0-dark)); iris=mix(vec3(0.006),iris,smoothstep(0.170,0.205,ri));
      vec3 white=vec3(0.52,0.485,0.465)*mix(0.74,1.0,smoothstep(0.08,0.45,vCol.r))*mix(1.0,0.72,smoothstep(0.35,1.0,abs(u)))*mix(vec3(1.0),vec3(1.0,0.72,0.68),smoothstep(-0.80,-0.98,u)); vec3 eye=mix(iris,white,smoothstep(0.475,0.535,ri)); eye*=mix(0.42,1.0,smoothstep(0.0002,0.0042,hi-ey)); c=mix(c,eye,open); gFr=mix(gFr,0.10,open); t.a=mix(t.a,1.0,open); gEye=open*near*(smoothstep(0.125,0.070,length((d.xy-vec2(0.17,0.20))*vec2(1.0,0.75)))+0.06);
      vec3 e=vec3(d.xy,d.z); int r=int(vRow+0.5); e=normalize(vec3(dot(texelFetch(uBones,ivec2(${B.head * 3},r),0).xyz,e),dot(texelFetch(uBones,ivec2(${B.head * 3 + 1},r),0).xyz,e),dot(texelFetch(uBones,ivec2(${B.head * 3 + 2},r),0).xyz,e))); gWn=normalize(mix(gWn,e,open)); gWk=max(gWk,open);
      float mk=(1.0-male)*(1.0-young)*(0.35+0.65*paint), lash=smoothstep(0.0012+0.0013*mk,0.0002,abs(ey-hi-0.0002-0.0005*mk))*smoothstep(1.0,0.86,abs(u))*step(-0.0005,ey-hi+0.0008); c=mix(c,mix(hairC*0.20,vec3(0.010,0.007,0.006),0.6),lash*(0.42+0.55*mk)); c*=1.0-0.30*smoothstep(0.0012,0.0,abs(ey-bot))*step(abs(u),0.95)*(1.0-open); c=mix(c,c*vec3(0.72,0.62,0.62),mk*0.35*smoothstep(0.006,0.001,ey-hi)*step(0.0,ey-hi)*smoothstep(1.2,0.8,abs(u))); }
    c*=mix(vec3(1.0),pow(vec3(max(t.a,0.02)),vec3(0.62,1.0,1.12)),0.90);
    // pores
    { vec2 h=vec2(ax,y)/vec2(1.0,1.0)-vec2(0.0070,1.6030); c=mix(c,c*vec3(0.20,0.10,0.09),smoothstep(1.15,0.55,length(h/vec2(0.0042,0.0028)))*front*0.80); } gH+=(fine.a-0.5)*0.00030*smoothstep(1.8,0.6,dist)*(1.0-lip); gSkin=(1.0-cut)*(1.0-gEye)*(1.0-within)*(1.0-0.6*grow*hairy);
  } else { // hands
    vec2 q=vec2(vP.x*sign(vP.x)-0.4999,vP.y-1.0008); float along=q.x*${F(Math.sin(ARM))}-q.y*${F(Math.cos(ARM))}, out1=q.x*${F(Math.cos(ARM))}+q.y*${F(Math.sin(ARM))}; c=mix(c,c*mix(vec3(0.97,0.84,0.82),vec3(1.06,0.74,0.70),fair),0.55*smoothstep(0.075,0.10,along)); gH+=(f.b-0.5)*0.0006; c*=1.0-0.10*old*f.r; gSkin=1.0; gFr=mix(gFr,0.40,step(0.150,along)*step(0.0,out1)); }
`
/** Trousers: denim with worn thighs, seams and turned hems, or plain cloth. */
const LEGS_FRAG = /* glsl */`{ float leg=vP.x-sign(vP.x)*0.09, w=atan(leg,vP.z), denim=smoothstep(1.08,1.35,c.b/max(c.r,0.001)); vec4 q=texture2D(uStrand,vec2(w*0.10+vP.y*0.25,vP.y*1.5)+vSeed), m=texture2D(uNoise,vec2(w*0.055+vP.y*0.8,vP.y-w*0.045)*26.0); float outer=abs(abs(w)-1.5708)*0.055;
    c*=mix(0.88,1.08,n.g); float worn=smoothstep(0.06,0.02,abs(leg))*step(0.0,vP.z)*(bell(vP.y-0.70,0.13)+0.8*bell(vP.y-0.49,0.06)); c=mix(c,c*1.55+0.025,denim*(0.55*worn+0.30*smoothstep(0.50,0.75,q.a))); c*=1.0+(m.g-0.5)*mix(0.20,0.50,denim)*smoothstep(5.0,1.0,dist);
    gH+=(q.a-0.5)*0.0045+(m.r-0.5)*0.0004*near; float sm=line1(outer,0.0011)*step(vP.y,0.94); c*=1.0-0.42*sm*near; gH-=bell(outer,0.004)*0.0012*step(vP.y,0.94); float st=line1(outer-0.005,0.0006)*denim; c=mix(c,vec3(0.34,0.19,0.07),st*0.55*step(0.35,fract(vP.y*150.0))*smoothstep(3.0,1.0,dist)*step(vP.y,0.94));
    c*=1.0-0.45*near*line1(ax,0.0014)*step(0.0,vP.z)*smoothstep(0.86,0.90,vP.y); float pocket=vP.y-1.00+(ax-0.075)*1.3; c*=1.0-0.45*near*line1(pocket,0.0014)*step(0.06,ax)*step(ax,0.125)*step(0.0,vP.z); vec2 bp=abs(vec2(ax-0.072,vP.y-0.935))-vec2(0.036,0.045); float bd=max(bp.x,bp.y+abs(ax-0.072)*0.25*step(vP.y,0.92)); c*=1.0-0.40*near*line1(bd,0.0012)*step(vP.z,-0.03); gH+=0.0010*smoothstep(0.001,-0.001,bd)*step(vP.z,-0.03);
    gFr=0.93; gWool=0.25*(1.0-denim); }`
/** Shoes: a rubber sole, a welt, laces and creases where the foot bends. */
const SHOES_FRAG = /* glsl */`{ float sole=step(vP.y,0.0235), light=smoothstep(0.25,0.5,vCol.r), X=vP.x-sign(vP.x)*0.09-(vP.z+0.05)*0.10*sign(vP.x), snk=step(0.45,light); vec4 q=texture2D(uStrand,vec2(X*2.0+vP.z,vP.z*3.0+vP.y*5.0)); gFr=mix(0.40,0.72,snk)+0.2*(q.a-0.5); c*=mix(0.78,1.12,q.a);
    gH+=(q.a-0.5)*0.0016+0.0011*sin(vP.z*230.0+4.0*q.g)*bell(vP.z-0.078,0.022)*smoothstep(0.034,0.05,vP.y); float lace=smoothstep(0.018,0.014,abs(X))*smoothstep(-0.005,0.002,vP.z)*smoothstep(0.078,0.070,vP.z)*step(0.045,vP.y); float bar=smoothstep(0.0028,0.0014,abs(mod(vP.z+abs(X)*0.35,0.0125)-0.00625)); c=mix(c,mix(c*0.55,mix(vec3(0.03,0.02,0.015),vec3(0.62,0.60,0.56),snk),bar),lace*near); gH+=bar*lace*0.0020; c*=1.0-0.35*near*line1(abs(X)-0.019,0.0010)*step(0.040,vP.y)*step(-0.01,vP.z)*step(vP.z,0.075);
    c*=1.0-0.40*near*line1(vP.z+0.030-vP.y*0.15,0.0011)*step(vP.y,0.11); c=mix(c,mix(vec3(0.020,0.018,0.017),vec3(0.60,0.58,0.54),light),sole)*(1.0-0.55*near*line1(vP.y-0.0235,0.0014)); if(vP.y>0.12) c*=1.0-0.35*near*line1(vP.y-0.235,0.0016); c=mix(c,vec3(0.55,0.56,0.58),${XMAS ? '0.35*uSnow' : '0.0'}*smoothstep(0.030,0.004,vP.y+(q.a-0.5)*0.03)); }`
/** Hats, scarves and bags. Wool is knitted in ribs, bags are woven and stitched. */
const KNIT_FRAG = /* glsl */`{ bool sack=vP.y<1.42&&vP.z<-0.10||vP.y<1.06; gFr=0.9; c*=mix(0.86,1.08,n.g);
    if(sack||(vP.y>1.0&&abs(vP.z)<0.16&&fwidth(vP.y)<0.0&&false)){ vec4 m=texture2D(uNoise,(vP.xy+vP.z)*vec2(22.0,22.0)); gFr=0.62; c*=1.0+(m.g-0.5)*0.35*smoothstep(4.0,1.0,dist); gH+=(texture2D(uStrand,vec2(vP.x*0.8,vP.y*2.4)).a-0.5)*0.006; float z1=vP.y-1.335, z2=vP.y-1.215; c*=1.0-0.60*near*line1(z1,0.0024); c*=1.0-0.55*near*line1(z2,0.0020)*step(vP.z,-0.27); gH-=0.002*(bell(z1,0.004)+bell(z2,0.004)*step(vP.z,-0.27)); c=mix(c,vec3(0.35),near*step(abs(z1+0.012),0.010)*step(abs(vP.x-0.10),0.0035)*0.8); c*=1.0-0.35*near*line1(ax-0.112,0.0012); }
    else { bool hat=vP.y>1.56; vec2 k; if(hat) k=vec2(atan(vP.x,vP.z+0.014)*24.0,vP.y*330.0); else if(vP.y>1.41) k=vec2((vP.y-vP.z*-0.13)*330.0,atan(vP.x,vP.z)*30.0); else k=vec2(vP.x*330.0,vP.y*300.0); float fadeK=smoothstep(5.0,1.6,dist), rib=abs(sin(k.x)), v=sin(k.y+abs(sin(k.x))*2.6); gH+=fadeK*(rib*0.0016+v*0.0005*rib); c*=mix(1.0,0.72+0.40*rib+0.08*v,fadeK*0.85); gWool=1.0; gFr=0.96; float fluff=texture2D(uNoise,(vP.xy+vP.zx*0.6)*9.0).g; c*=0.90+0.2*fluff; if(!hat&&vP.y<1.41){ float fr=smoothstep(1.125,1.100,vP.y)*step(0.0,vP.x)+smoothstep(1.215,1.195,vP.y)*step(vP.x,0.0); if(fr>0.5&&fract(vP.x*150.0)<0.36) discard; float st=step(0.55,fract(vSeed*83.0)); c=mix(c,vec3(0.62,0.58,0.50),st*0.75*step(0.5,fract((vP.y)*14.0))*step(vP.y,1.24)); } } }`
/** Coats, jackets and jumpers: folds, seams, pockets, lapels and buttons, each with the feel of its cloth. */
const TOPS_FRAG = /* glsl */`{
    bool torso=ax<0.185+max(0.0,0.95-vP.y)*0.3; float front=step(0.03,vP.z), body=float(torso), s=(ax-0.156)*0.6442+(1.392-vP.y)*0.7648, t=(ax-0.156)*0.7648-(1.392-vP.y)*0.6442; vec2 k=torso?vec2(atan(vP.x,vP.z)*0.145,vP.y):vec2(atan(vP.z+0.015,t)*0.052,s); float close1=smoothstep(4.5,1.2,dist); gFr=0.9;
    vec4 q=texture2D(uStrand,vec2(k.x*0.55+vP.y*0.30,k.y*1.15)+vSeed*vec2(1.0,3.0)), m=texture2D(uNoise,k*24.0); float soft=q.a-0.5; c*=mix(0.88,1.07,n.g)*(1.0+soft*0.14); gH+=soft*0.0060;
    float cuff=s-0.505, hem=0.0; if(!torso){ c*=1.0-0.35*near*line1(cuff,0.0018); gH-=0.0012*bell(cuff,0.003); c*=mix(0.72,1.0,smoothstep(-0.02,0.03,ax-0.176+(1.33-vP.y)*0.20)); }
    if(p!=${PART.puffer}){ float sh=ax-0.158-(vP.y-1.39)*0.25; float on=step(1.30,vP.y)*step(abs(sh),0.02); c*=1.0-0.30*near*line1(sh,0.0014)*on; gH-=0.0016*bell(sh,0.004)*on; }
    if(p==${PART.coat}){ gFr=0.96; gWool=1.0; c*=0.93+0.14*m.r*close1+0.10*(grain(k*3.7)-0.5); float ly=vP.y-1.150, V=vP.x*1.0, in1=ly*0.29-ax, out1=0.022+ly*0.52-0.9*max(0.0,vP.y-1.345)-ax; float zone=front*body*step(0.0,ly)*step(vP.y,1.445); float open=zone*step(0.0,in1), lap=zone*step(in1,0.0)*step(0.0,out1);
      float pick=fract(vSeed*29.0); vec3 under=(pick<0.30?vec3(0.46,0.43,0.38):pick<0.52?vec3(0.050,0.052,0.060):pick<0.72?vec3(0.045,0.065,0.110):pick<0.84?vec3(0.24,0.035,0.045):vCol2*0.8)*(0.85+0.25*abs(sin(vP.x*330.0))*close1); under*=0.45+0.55*smoothstep(0.0,0.022,in1); c=mix(c,under,open); gH+=0.0045*lap*smoothstep(0.0,0.0015,out1)*smoothstep(0.0015,-0.0005,in1)-0.004*open; c*=1.0-0.45*near*zone*exp(-max(-out1,0.0)*220.0)*step(out1,0.0); c*=1.0-0.35*near*lap*line1(out1-0.004,0.0007); float notch=vP.y-1.375+(ax-0.06)*0.55; c*=1.0-0.55*near*lap*line1(notch,0.0016)*step(0.075,ax);
      float edge=vP.x-0.034; c*=1.0-0.50*near*front*body*step(ly,0.0)*exp(-max(edge,0.0)*200.0)*step(0.0,edge); gH+=0.0030*front*body*step(ly,0.0)*smoothstep(0.0008,-0.0008,edge); float bn=min(abs(vP.x-0.012),abs(vP.x+0.075)); vec2 bt=vec2(step(0.5,fract(vSeed*5.1))>0.5?bn:abs(vP.x-0.008),mod(vP.y-0.02,0.125)-0.0625); float bd=length(bt), btn=front*body*step(vP.y,1.145)*step(0.70,vP.y)*smoothstep(0.0128,0.0116,bd); c*=1.0-0.40*near*front*body*step(vP.y,1.145)*step(0.70,vP.y)*smoothstep(0.018,0.011,bd)*(1.0-btn); c=mix(c,mix(vec3(0.030,0.020,0.014),c*0.35,0.4),btn); gH+=btn*(0.0022-0.0010*smoothstep(0.009,0.006,bd)); gFr=mix(gFr,0.32,btn); gWool*=1.0-btn;
      vec2 pk=abs(vec2(ax-0.115,vP.y-0.905-(ax-0.115)*0.22))-vec2(0.052,0.024); float pd=max(pk.x,pk.y); c*=1.0-0.50*near*front*body*exp(-max(pd,0.0)*260.0)*step(0.0,pd)*step(vP.y,0.93); gH+=0.0030*front*body*smoothstep(0.0008,-0.0008,pd); float bk=(1.0-front)*body; c*=1.0-0.40*near*bk*line1(vP.x,0.0014); gH-=0.0015*bk*bell(vP.x,0.004); c*=1.0-0.60*near*bk*line1(vP.x,0.0030)*step(vP.y,0.74); hem=0.545; }
    else if(p==${PART.jacket}){ gFr=0.66; gH+=(m.g-0.5)*0.0003*close1; c*=1.0+(m.g-0.5)*0.16*close1; float zip=front*body*step(abs(vP.x),0.0085), teeth=step(abs(vP.x),0.0032); c*=1.0-0.45*near*front*body*line1(ax-0.0085,0.0012); c=mix(c,mix(vec3(0.03),vec3(0.42,0.42,0.43),step(0.5,fract(vP.y*170.0))),teeth*zip*near); gFr=mix(gFr,0.30,teeth*zip); gH+=zip*0.0012; float pk=vP.y-1.0+ax*0.8-0.09; c*=1.0-0.60*near*front*body*line1(pk,0.0020)*step(0.08,ax)*step(ax,0.155); gH-=0.0014*front*bell(pk,0.004)*step(0.075,ax)*step(ax,0.160)*body; float yk=vP.y-1.335; c*=1.0-0.30*near*body*line1(yk,0.0014); gH-=0.0012*body*bell(yk,0.004); float rb=body*step(vP.y,0.905); c*=1.0-0.45*near*body*line1(vP.y-0.905,0.0018); gH+=rb*0.0012*abs(sin(k.x*330.0))*close1; c*=mix(1.0,0.82+0.25*abs(sin(k.x*330.0)),rb*close1); }
    else if(p==${PART.puffer}){ float v=abs(sin((torso?vP.y:s)*45.0)), sm=smoothstep(0.42,0.0,v); gFr=0.40+0.12*q.a; float cr=texture2D(uStrand,vec2(k.x*2.6+q.b*0.05,k.y*2.2)).a-0.5; gH+=cr*0.0050*(0.35+0.65*sm)+soft*0.003; c*=mix(1.0,0.52,sm*0.8)*(1.0+cr*0.18); c*=1.0-0.35*near*smoothstep(0.05,0.0,v); float zip=front*body*step(abs(vP.x),0.0075); c*=1.0-0.55*near*front*body*line1(ax-0.0075,0.0014); c=mix(c,mix(c*0.35,vec3(0.36),step(0.5,fract(vP.y*150.0))*0.8),front*body*step(abs(vP.x),0.0030)*near); gH-=0.0040*front*body*bell(vP.x,0.010); }
    else if(p==${PART.sweater}){ gFr=0.97; gWool=1.0; float rb=max(body*step(vP.y,0.955),max((1.0-body)*step(0.455,s),step(1.445,vP.y))), kx=k.x*(torso?250.0:270.0), rib=abs(sin(kx)), v=sin(k.y*430.0+rib*2.6); gH+=close1*(rib*mix(0.0009,0.0019,rb)+v*0.0004); c*=mix(1.0,0.76+0.30*rib+0.08*v,close1*mix(0.7,1.0,rb)); float band=step(0.62,fract(vSeed*17.0)); float yy=(vP.y-1.24)*1.0, z=abs(fract(k.x*26.0)-0.5)*0.05; vec3 pale=vec3(0.66,0.63,0.56); c=mix(c,pale,band*smoothstep(0.058,0.054,abs(yy))*(0.85*step(0.5,fract((yy+z)*34.0)))); c*=1.0-0.35*near*body*line1(vP.y-0.955,0.0022); }
    else if(p==${PART.blouse}){ gFr=0.82; gH+=soft*0.003; c*=1.0+(m.g-0.5)*0.10*close1; c*=1.0-0.35*near*front*body*line1(vP.x-0.012,0.0012); vec2 bt=vec2(vP.x,mod(vP.y,0.075)-0.0375); float b1=front*body*smoothstep(0.0055,0.0045,length(bt)); c=mix(c,vec3(0.6,0.58,0.54),b1*0.8); gH+=b1*0.0012; }
    else if(p==${PART.skirt}){ gFr=0.9; float a=atan(vP.x,vP.z), pl=sin(a*17.0); c*=mix(0.70,1.06,smoothstep(-0.9,0.7,pl)); gH+=pl*0.0035; gWool=0.5; c*=1.0-0.35*near*line1(vP.y-1.02,0.003); }
    else if(p==${PART.raincoat}){ gFr=0.42; gH-=soft*0.0040; c*=1.0-soft*0.11; c/=mix(0.88,1.07,n.g); c*=1.0+(m.g-0.5)*0.05*close1; float fl=vP.x-0.030; gH+=0.0028*front*body*smoothstep(0.0008,-0.0008,fl); c*=1.0-0.42*near*front*body*exp(-max(fl,0.0)*220.0)*step(0.0,fl); c*=1.0-0.25*near*front*body*line1(fl+0.006,0.0008); vec2 bt=vec2(vP.x-0.006,mod(vP.y+0.02,0.12)-0.06); float bd=length(bt), btn=front*body*step(vP.y,1.40)*step(0.72,vP.y)*smoothstep(0.0100,0.0088,bd); c*=1.0-0.35*near*front*body*step(vP.y,1.40)*step(0.72,vP.y)*smoothstep(0.015,0.009,bd)*(1.0-btn); c=mix(c,vec3(0.50,0.49,0.47),btn); gFr=mix(gFr,0.22,btn); gH+=btn*0.0016;
      vec2 pk=abs(vec2(ax-0.108,vP.y-0.885))-vec2(0.056,0.030); float pd=max(pk.x,pk.y); c*=1.0-0.45*near*front*body*exp(-max(pd,0.0)*240.0)*step(0.0,pd); gH+=0.0028*front*body*smoothstep(0.0008,-0.0008,pd); c*=1.0-0.25*near*front*body*line1(pd+0.006,0.0008); float bk=(1.0-front)*body; c*=1.0-0.40*near*bk*line1(vP.x,0.0015)*step(vP.y,0.88); c*=1.0-0.32*near*bk*line1(vP.y-1.30,0.0018); gH-=0.0016*bk*bell(vP.y-1.30,0.004); hem=0.645; }
    if(hem>0.0){ c*=1.0-0.30*near*line1(vP.y-hem,0.0014); gH-=0.0008*bell(vP.y-hem,0.003); } }`
/** What people wore in 1520 and 1697: wool with laces, belts, fur and buttons, linen, felt, iron. */
const OLD_FRAG = /* glsl */`{
    bool torso=ax<0.185+max(0.0,0.95-vP.y)*0.34; float front=step(0.03,vP.z), body=float(torso), s=(ax-0.156)*0.6442+(1.392-vP.y)*0.7648, t=(ax-0.156)*0.7648-(1.392-vP.y)*0.6442, close1=smoothstep(4.5,1.2,dist); vec2 k=torso?vec2(atan(vP.x,vP.z)*0.145,vP.y):vec2(atan(vP.z+0.015,t)*0.052,s);
    vec4 q=texture2D(uStrand,vec2(k.x*0.55+vP.y*0.30,k.y*1.15)+vSeed*vec2(1.0,3.0)), m=texture2D(uNoise,k*21.0); float soft=q.a-0.5; vec3 linen=vec3(0.60,0.565,0.485);
    if(p<=${PART.robe}){ gFr=0.97; gWool=1.0; c*=mix(0.80,1.08,n.g)*(1.0+soft*0.18)*(0.90+0.20*m.r*close1); gH+=soft*0.0062+(m.g-0.5)*0.0006*close1; c*=mix(1.0,0.62,smoothstep(0.34,0.06,vP.y+(n.r-0.5)*0.2)); if(!torso) c*=mix(0.72,1.0,smoothstep(-0.02,0.03,ax-0.176+(1.33-vP.y)*0.20));
      float cuff=(1.0-body)*smoothstep(0.0012,-0.0012,0.497-s);
      if(p==${PART.kirtle}){ float y=vP.y, lace=front*body*step(1.075,y)*step(y,1.385)*step(c.g,0.40), gap=0.0065+0.012*smoothstep(1.10,1.36,y); float in1=lace*smoothstep(gap+0.0012,gap-0.0012,ax); c=mix(c,linen,in1); float z=abs(fract(y*26.0)-0.5)*2.0; c=mix(c,vCol2*0.6,lace*near*smoothstep(0.0026,0.0010,abs(abs(vP.x)-gap*z))*step(ax,gap*1.35)); c*=1.0-0.35*near*lace*line1(ax-gap-0.004,0.0012); float neckl=body*step(1.425,y-abs(vP.z)*0.05)*smoothstep(0.104,0.098,ax); c=mix(c,linen*0.95,max(neckl,cuff)); c*=1.0-0.30*near*body*line1(y-1.060,0.0022); }
      else if(p==${PART.tunic}){ float belt=body*smoothstep(0.0205,0.0190,abs(vP.y-1.032+0.010*cos(atan(vP.x,vP.z)))); vec3 leather=vec3(0.075,0.042,0.024)*(0.8+0.5*m.g); c=mix(c*(1.0-0.35*body*bell(vP.y-1.006,0.012)),leather,belt); gH+=belt*0.003; gFr=mix(gFr,0.55,belt); gWool*=1.0-belt; float bk=belt*front*smoothstep(0.0150,0.0138,ax)*step(0.0085,max(ax,abs(vP.y-1.022))); c=mix(c,vec3(0.34,0.25,0.11),bk); gFr=mix(gFr,0.30,bk); float sl=front*body*step(1.27,vP.y); c*=1.0-0.45*near*sl*line1(vP.x,0.0016); c=mix(c,linen*0.9,body*step(1.448,vP.y)*smoothstep(0.098,0.092,ax)); }
      else { bool late=uPast>1.5; float y=vP.y, w=late?0.022+0.060*smoothstep(1.15,0.55,y)+0.030*smoothstep(1.28,1.42,y):0.016+0.030*smoothstep(1.10,0.30,y)+0.040*smoothstep(1.22,1.42,y), fur=late?0.010:0.046; float fr=front*body, in1=fr*smoothstep(w+0.001,w-0.001,ax), face=fr*(1.0-in1)*smoothstep(w+fur+0.002,w+fur-0.002,ax);
        vec3 under=late?mix(vec3(0.30,0.235,0.135),vec3(0.34,0.31,0.25),step(0.5,fract(vSeed*7.3)))*(0.8+0.3*n.g):vec3(0.055,0.030,0.026); under*=0.45+0.55*smoothstep(0.0,0.02,w-ax); if(late){ vec2 b=vec2(vP.x,mod(y,0.046)-0.023); float bt=smoothstep(0.0075,0.0062,length(b))*step(0.60,y); under=mix(under,vec3(0.40,0.28,0.10),bt); under*=1.0-0.4*near*line1(vP.x-0.012,0.0010); } c=mix(c,under,in1); gH-=0.004*in1;
        vec3 trim=vCol2*(late?1.0:(0.55+0.9*texture2D(uStrand,vec2(vP.x*2.2+vP.y*0.7,vP.y*3.0)).r)); c=mix(c,trim,face); gH+=face*(late?0.0008:0.0045); if(!late){ float col=step(1.405,y)*(1.0-in1); c=mix(c,trim,col); float cu=(1.0-body)*step(0.462,s); c=mix(c,trim,cu); } else { float cu=(1.0-body)*step(0.405,s); c=mix(c,vCol2*(0.85+0.25*n.g),cu*step(s,0.512)); c=mix(c,linen,(1.0-body)*step(0.512,s)); vec2 b=vec2(ax-w-0.019,mod(y+0.01,0.052)-0.026); float bt=fr*(1.0-in1)*smoothstep(0.0088,0.0074,length(b))*step(0.62,y)*step(y,1.40); c*=1.0-0.35*near*fr*smoothstep(0.013,0.008,length(b))*step(0.62,y)*(1.0-bt); c=mix(c,vec3(0.42,0.30,0.10),bt); gFr=mix(gFr,0.30,bt); gH+=bt*0.002; c=mix(c,c*0.55,near*fr*line1(y-0.845-(ax-0.12)*0.1,0.0022)*step(0.085,ax)*step(ax,0.17)); } }
    }
    else if(p==${PART.linen}){ gFr=0.92; gWool=0.35; float ap=step(vP.y,1.10); c=linen*mix(0.80,1.06,n.g)*(1.0+(m.g-0.5)*0.10*close1); gH+=(texture2D(uStrand,vec2((vP.x+vP.z*0.6)*0.6,vP.y*0.9)+vSeed).a-0.5)*0.0065; c=mix(c,vec3(0.30,0.25,0.18),ap*0.55*smoothstep(0.46,0.72,n.r*0.6+f.g*0.4)*smoothstep(1.0,0.5,vP.y)); }
    else if(p==${PART.felt}){ gFr=0.98; gWool=0.9; if(uPast>1.5) c=vec3(0.034,0.031,0.030); c*=mix(0.80,1.10,n.g)*(0.93+0.14*m.r); gH+=(f.r-0.5)*0.0026+soft*0.002; }
    else if(p==${PART.steel}){ gFr=0.36; c=mix(vec3(0.150,0.152,0.158),vec3(0.235,0.238,0.242),n.g)*mix(0.75,1.05,f.r); c=mix(c,vec3(0.13,0.060,0.028),0.45*smoothstep(0.60,0.80,n.r*0.5+f.b*0.5)); gEye=0.20; gH+=(n.b-0.5)*0.002; c*=1.0-0.5*near*body*line1(vP.y-1.030,0.0024)*step(vP.y,1.2); }
    else { gFr=0.75; vec4 g=texture2D(uStrand,vec2(vP.x*0.6+vP.y*0.3,vP.z*0.2)); c*=0.70+0.55*g.g; if(vP.z>0.16&&vP.y>0.90&&ax<0.20){ float i=vP.y<0.985?0.0:(vP.y<1.052?1.0:(vP.y<1.102?2.0:(vP.y<1.158?3.0:4.0))), h=fract(sin(i*12.9+vSeed*91.0)*437.5); vec3 b=mix(mix(vec3(0.17,0.065,0.035),vec3(0.27,0.17,0.085),step(0.35,h)),vec3(0.40,0.33,0.21),step(0.72,h)); float mid=i<0.5?0.965:(i<1.5?1.020:(i<2.5?1.078:(i<3.5?1.130:1.188))), hh=i<0.5?0.018:(i<1.5?0.030:(i<2.5?0.022:0.026)); float pages=step(abs(vP.y-mid),hh-0.005)*step(vP.x,0.13)*step(-0.5,-abs(vWN.y)); c=mix(b*(0.7+0.5*g.g),vec3(0.46,0.40,0.29)*(0.8+0.3*sin(vP.y*2400.0)*close1),pages*step(0.10,abs(vP.x)+step(0.375,vP.z))); } else if(vP.y<0.86&&ax>0.5){ c*=0.72+0.4*step(0.12,fract(vP.z*26.0)); } }
    }`
/** Hair: strands that run from the crown, the parting or the knot, in loose layers with gaps between them. */
const HAIR_FRAG = /* glsl */`
  { bool tuft=p==${PART.beard}, loose=p==${PART.loose}, part=loose||p==${PART.parted}, knot=p==${PART.bun}, curl=p==${PART.curls}; float y=vP.y, a=atan(ax,vP.z+0.005); float s=knot?0.0:clamp(vP.z,-0.04,part?0.06:-0.03); vec3 pole=knot?vec3(0.0,1.735,-0.098):tuft?vec3(0.0,1.690,0.0):vec3(part?0.012:0.004,1.790,s);
    float across=knot?atan(vP.x,vP.y-1.70)*0.9:atan(vP.x,vP.z-s+0.001)+s*9.0, along=length(vP-pole); if(loose) across=mix(across,sign(vP.x)*1.5708+0.06+0.22*atan(vP.z-0.007,ax-0.071),smoothstep(1.620,1.555,y)*smoothstep(-0.050,-0.018,vP.z)); across+=0.10*sin(along*26.0+vSeed*20.0+across)+0.05*sin(along*61.0+across*5.0);
    vec4 q=curl?texture2D(uStrand,vec2(vP.x+vP.z*0.7,vP.y*4.0+vP.z*2.0)*2.2).aaaa:texture2D(uStrand,vec2(across*0.72+vSeed,along*0.8+vSeed*3.0)); float strand=q.r*0.66+q.g*0.18+q.b*0.16, close1=smoothstep(7.0,2.5,dist);
    // the ends and the edge at the skin dissolve into single hairs
    float edge=1.0; if(tuft) edge=smoothstep(-0.003,0.014,mix(1.5995,1.6480,smoothstep(0.034,0.070,ax))-y)*smoothstep(1.500,1.530,y); else if(!part&&!curl) edge=smoothstep(-0.004,0.016,y-hairline(a)+0.004); if(part) edge=smoothstep(0.0,0.030,y-(loose?1.255:1.500)-0.022*q.g);
    if(vLay>0.5){ if(strand<0.400+0.050*vLay+(1.0-edge)*0.25+smoothstep(2.0,3.1,dist)*0.45||(vHat>0.5&&!tuft&&y-vP.z*0.25>1.655)) discard; } else if(strand<(1.0-edge)*0.52*close1) discard;
    c*=mix(0.74,1.14,smoothstep(0.28,0.72,strand))*mix(0.92,1.06,q.b)*mix(0.78,1.0,edge)*(0.87+0.055*min(vLay,3.0)+(vLay<0.5?0.08*(1.0-close1):0.0)); c=mix(c,vec3(0.46,0.45,0.43),vTr.x*0.30*smoothstep(0.52,0.64,q.r)*step(0.02,dot(c,vec3(0.3)))); if(!tuft) c*=mix(0.66,1.0,smoothstep(1.46,1.66,y)); if(part) c*=1.0-0.45*bell(vP.x-0.012,0.0020)*smoothstep(1.73,1.75,y)*step(-0.03,vP.z)*near;
    gFr=0.60; gH+=(q.g-0.5)*0.0016+(q.b-0.5)*0.0040; vec3 dir=vP-pole; int r=int(vRow+0.5); gTan=normalize(vec3(dot(texelFetch(uBones,ivec2(${B.head * 3},r),0).xyz,dir),dot(texelFetch(uBones,ivec2(${B.head * 3 + 1},r),0).xyz,dir),dot(texelFetch(uBones,ivec2(${B.head * 3 + 2},r),0).xyz,dir))); gHair=curl?0.25:1.0; gShift=(q.r-0.5)*0.50+(q.b-0.5)*0.25; }
`

/** The finest detail that people are drawn with. A phone does without the very finest, which also makes the town ready sooner. */
const FINEST = HAND ? 1 : 0

export class Folk {
  readonly group = new THREE.Group(); readonly ready: Promise<void>
  private data = new Float32Array(TEXELS * ROWS * 4); private tex: THREE.DataTexture; private cloth = new Map<string, Cloth>(); private casts = new Map<string, Cloth>()
  /** Things here only cast shadows. */
  readonly shScene = new THREE.Scene(); private shCam = new THREE.OrthographicCamera(-24, 24, 24, -24, 1, 170); private rt: THREE.WebGLRenderTarget; private looks: (Look | null)[] = Array(ROWS).fill(null)
  private blots = new THREE.BufferGeometry(); private spots = new Float32Array(ROWS * 3); private nBlot = 0; private aoScene = new THREE.Scene(); private aoCam = new THREE.OrthographicCamera(-32, 32, 32, -32, 0, 1); private aoRt: THREE.WebGLRenderTarget
  private face: THREE.DataTexture; private mat: THREE.Material; private solid: THREE.Material; private far: THREE.Material; private shMat: THREE.ShaderMaterial; drawn = 0

  constructor() {
    const t = this.tex = new THREE.DataTexture(this.data, TEXELS, ROWS, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; const uBones = { value: t }, uFace = { value: this.face = new THREE.DataTexture(new Uint8Array(FACE.w * 4 * FACE.h * 4), FACE.w * 4, FACE.h, THREE.RGBAFormat) }; this.face.magFilter = THREE.LinearFilter; this.face.minFilter = THREE.LinearMipmapLinearFilter; this.face.generateMipmaps = true; this.face.anisotropy = 4
    const uStrand = { value: strands() }, make = (cut: boolean, far = false) => cityMaterial(new THREE.MeshStandardMaterial({ roughness: 0.85 }), {
      key: far ? 'folk-far' : cut ? 'folk-cut' : 'folk', snow: false, uniforms: { uBones, uFace, uStrand }, probe: 'vec3(0.0)',
      vertPars: SKIN_VERT + 'varying vec3 vP,vCol,vCol2; varying vec4 vTr; varying float vPart,vLay,vFade,vSeed,vRow,vMouth,vHat; mat3x4 gB3;',
      vertNormal: 'gB3=bones(); objectNormal=normalize(vec3(dot(gB3[0].xyz,normal),dot(gB3[1].xyz,normal),dot(gB3[2].xyz,normal)));',
      vert: /* glsl */`{ vec4 q=vec4(figure(position),1.0); transformed=vec3(dot(gB3[0],q),dot(gB3[1],q),dot(gB3[2],q)); vP=position; vLay=floor(aSkin.w/32.0+0.001); vPart=aSkin.w-vLay*32.0; vFade=iWho.y; vSeed=iWho.z; vRow=iWho.x; int r=int(iWho.x+0.5), p=int(vPart+0.5), k=p>=25?(p<=27?2:(p==29?5:6)):p>=${PART.parted}?1:(p>=10?(p==${PART.skirt}?5:2):(p==${PART.tweed}?5:p)); vec4 a=texelFetch(uBones,ivec2(${SLOT},r),0), b=texelFetch(uBones,ivec2(${SLOT + 1},r),0); vCol=p==0?a.rgb:texelFetch(uBones,ivec2(${SLOT}+k,r),0).rgb; vCol2=p==0?b.rgb:texelFetch(uBones,ivec2(${SLOT}+(p==11||p==17||p>=25?5:3),r),0).rgb;
        vHat=mod(texelFetch(uBones,ivec2(${SLOT + 6},r),0).a+0.01,2.0)>0.9?1.0:0.0; vTr=vec4(a.a,b.a,texelFetch(uBones,ivec2(${SLOT + 2},r),0).a,texelFetch(uBones,ivec2(${SLOT + 4},r),0).a); vMouth=texelFetch(uBones,ivec2(${SLOT + 5},r),0).a; }`,
      fragPars: /* glsl */`varying vec3 vP,vCol,vCol2; varying vec4 vTr; varying float vPart,vLay,vFade,vSeed,vRow,vMouth,vHat; uniform highp sampler2D uBones; uniform sampler2D uFace, uStrand;
        float gFr=0.85, gH=0.0, gWk=0.0, gSkin=0.0, gEye=0.0, gHair=0.0, gShift=0.0, gWool=0.0; vec3 gWn=vec3(0.0,1.0,0.0), gTan=vec3(0.0,1.0,0.0);
        float bell(float v,float w){ v/=w; return exp(-v*v); } ${HAIRLINE} float grain(vec2 m){ return ${far ? '0.5' : 'texture2D(uStrand,vec2(m.x,m.y*4.0)).a'}; }
        vec4 even(vec2 m){ return vec4(0.5); } float line1(float d,float w){ float a=fwidth(d)+1e-5; return 1.0-smoothstep(w-a*0.5,w+a,abs(d)); }`,
      color: ((code: string) => cut ? code : (far ? code.split(HAIR_FRAG).map((q, i) => { const k = i ? 0 : q.indexOf('\n', q.indexOf('vec4 n=')); return q.slice(0, k).replace(/f=texture2D\(uNoise,.*$/, 'f=n.brga;') + q.slice(k).replace(/texture2D\(u(Noise|Strand),/g, 'even(') }).join(HAIR_FRAG) : code).replaceAll('discard', ''))(/* glsl */`{
        if(vFade<0.99){ float dn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))); if(dn>=vFade) discard; }
        float dist=length(vW-cameraPosition), near=smoothstep(16.0,4.0,dist); int p=int(vPart+0.5); vec3 c=vCol; float ax=abs(vP.x);
        vec4 n=texture2D(uNoise,vP.xy*1.7+vP.z*0.9+vSeed*7.0), f=texture2D(uNoise,vec2(vP.x+vP.z*0.7,vP.y)*7.0+vSeed*3.0);
        if(p==${PART.skin}&&vP.y<1.06&&${XMAS ? 'uSnow>0.5' : 'false'}){ float gh=fract(vSeed*37.7), knit=step(gh,0.74); c=gh<0.34?vec3(0.034,0.034,0.040):(gh<0.56?vec3(0.30,0.028,0.036):(gh<0.74?vec3(0.50,0.46,0.39):(gh<0.88?vec3(0.050,0.030,0.020):vec3(0.012,0.012,0.014)))); vec2 k=vec2(vP.z*230.0,(vP.x*sign(vP.x)*0.644-vP.y*0.765)*230.0); gH+=knit*(sin(k.x*3.0)*0.5+0.5)*(0.6+0.4*sin(k.y*2.0+abs(sin(k.x*1.5))*3.0))*0.0009*smoothstep(4.0,1.2,dist)+(f.g-0.5)*0.0022; c*=mix(0.80,1.12,n.g)*(1.0+knit*0.16*sin(k.x*3.0)*smoothstep(4.0,1.5,dist)); gFr=mix(0.46,0.95,knit); gWool=knit*0.7; }
        else if(p==${PART.skin}){ ${SKIN_FRAG} }
        else if(p>=${PART.kirtle}) ${OLD_FRAG}
        else if(p==${PART.hair}||p>=${PART.parted}) ${HAIR_FRAG}
        else if(p==${PART.legs}) ${LEGS_FRAG}
        else if(p==${PART.shoes}) ${SHOES_FRAG}
        else if(p==${PART.accent}) ${KNIT_FRAG}
        else if(p==${PART.tweed}){ vec2 kt=vec2(vP.x,vP.y*1.2-abs(vP.z)); vec4 m=texture2D(uNoise,kt*21.0); float tw=sin((kt.x+kt.y)*900.0)*smoothstep(1.4,0.6,dist); c*=(0.72+0.62*m.g)*(1.0+0.14*tw); c=mix(c,c*0.6+vec3(0.06,0.05,0.035),0.35*step(0.60,m.r)); gH+=(m.g-0.5)*0.0006+(texture2D(uStrand,vec2(vP.x*0.8,vP.z*2.0)).a-0.5)*0.006; c*=1.0-0.45*near*line1(vP.x,0.0012)*step(1.72,vP.y); gH-=0.0014*bell(vP.x,0.004)*step(1.72,vP.y); gFr=0.97; gWool=1.0; }
        else if(p==${PART.thing}){ gFr=0.16; }
        else if(p==${PART.red}){ gFr=0.9; c=vec3(0.44,0.012,0.022)*mix(0.80,1.14,n.g); if(vP.y<1.40){ c=mix(c,vec3(0.012),smoothstep(0.034,0.030,abs(vP.y-1.035))*step(ax,0.23)); c=mix(c,vec3(0.62,0.42,0.12),smoothstep(0.034,0.031,max(abs(vP.x),abs(vP.y-1.035)))*step(0.05,vP.z)*step(0.020,max(abs(vP.x),abs(vP.y-1.035)))); } gH+=(f.r-0.5)*0.003; gWool=0.8; }
        else if(p==${PART.white}){ gFr=0.95; c=vec3(0.80,0.78,0.74)*mix(0.82,1.10,f.g); if(vLay>0.5&&texture2D(uNoise,vec2(vP.x+vP.z*0.5,vP.y)*14.0).r<0.42+0.05*vLay) discard; gH+=(f.g-0.5)*0.006; gWool=0.8; }
        else if(p==${PART.flame}){ c=vec3(1.0,0.6,0.3); }
        else if(p==${PART.twigs}){ gFr=0.6; c=mix(vec3(0.020,0.090,0.035)*mix(0.6,1.5,f.r),vec3(0.42,0.010,0.018),step(0.66,f.g)); }
        else if(p==${PART.paper}){ gFr=0.7; float a=atan(vP.x,vP.z+0.03)*1.6, y=vP.y*11.0; vec2 q=vec2(a+step(1.0,mod(floor(y),2.0))*0.5,y); q=fract(q)-0.5; q.x*=0.55; float r=length(q), t=atan(q.x,q.y), R=mix(0.24,0.10,abs(fract(t*5.0/6.2832+0.5)-0.5)*2.0); c=mix(vec3(0.82,0.81,0.78),vec3(0.66,0.44,0.12),smoothstep(R+0.03,R,r)); }
        else if(p==${PART.gown}){ gFr=0.93; float body=step(ax,0.20+max(0.0,0.95-vP.y)*0.3), pl=sin(atan(vP.x,vP.z)*13.0+n.r*3.0); c*=mix(0.88,1.05,n.g)*mix(1.0,mix(0.80,1.05,smoothstep(-1.0,0.6,pl)),smoothstep(1.05,0.8,vP.y)); gH+=pl*0.003*smoothstep(1.05,0.8,vP.y)+(texture2D(uStrand,vec2((vP.x+vP.z*0.6)*0.5,vP.y*0.8)).a-0.5)*0.006; gWool=0.4; float sash=smoothstep(0.036,0.032,abs(vP.y-1.055))*body; float tail=smoothstep(0.024,0.020,abs(vP.x-0.055))*step(0.0,vP.z)*step(0.52,vP.y)*step(vP.y,1.05); c=mix(c,vCol2,max(sash,tail)); }
        else ${TOPS_FRAG}
        diffuseColor.rgb=c; }`),
      rough: 'roughnessFactor=gFr;', emissive: `if(int(vPart+0.5)==${PART.flame}) totalEmissiveRadiance+=vec3(1.0,0.52,0.17)*(7.0+1.6*sin(uTime*13.0+vSeed*70.0+vP.x*50.0));`,
      normal: /* glsl */`{ vec3 w=normalize(vWN); if(gWk>0.0) w=normalize(mix(w,gWn,gWk)); vec3 X=dFdx(vW), Y=dFdy(vW), R1=cross(Y,w), R2=cross(w,X); float D=dot(X,R1); vec3 g=sign(D)*(dFdx(gH)*R1+dFdy(gH)*R2); w=normalize(abs(D)*w-g*smoothstep(16.0,5.0,length(vW-cameraPosition))); if(!gl_FrontFacing) w=normalize(vWN); normal=normalize((viewMatrix*vec4(w,0.0)).xyz); }`,
      post: /* glsl */`{ vec3 N=normalize((vec4(normal,0.0)*viewMatrix).xyz), V=normalize(cameraPosition-vW); float nv=clamp(dot(N,V),0.0,1.0); vec3 sky=mix(uHor,uZen,0.35)*uAmb*gSky*gAoExtra+uLampCol*gLampE*uLamp*1.1, sun=uSunCol*step(0.0,uSunDir.y);
        if(gSkin>0.0){ // light that enters the skin comes out a little further on, and redder
          float nl=dot(N,uSunDir), wrap=smoothstep(-0.35,0.02,nl)*smoothstep(0.40,0.02,nl); outgoingLight+=gSkin*diffuseColor.rgb*vec3(0.30,0.11,0.07)*sun*wrap*0.07*folkShadow(N)*cityFarSun(); outgoingLight+=gSkin*diffuseColor.rgb*sky*pow(1.0-nv,3.0)*0.16; outgoingLight+=gSkin*sky*(0.026+0.10*pow(1.0-nv,4.0))*(0.45+0.55*smoothstep(-0.5,0.6,N.y+0.15)); }
        if(gEye>0.0){ outgoingLight+=gEye*(sky*0.62+sun*0.06); }
        if(gHair>0.0){ vec3 T=normalize(gTan+N*gShift), Hs=normalize(V+vec3(0.0,1.15,0.0)), Hd=normalize(V+uSunDir); float a=dot(T,Hs), b=dot(T,Hd); float s1=pow(sqrt(max(1.0-a*a,0.0)),42.0), s2=pow(sqrt(max(1.0-b*b,0.0)),70.0)*smoothstep(-0.1,0.3,dot(N,uSunDir)); vec3 tint=diffuseColor.rgb*1.6+0.018; outgoingLight+=gHair*tint*(sky*s1*0.42*smoothstep(-0.2,0.5,N.y+0.25)+sun*s2*0.065*folkShadow(N)*cityFarSun()); }
        if(gWool>0.0) outgoingLight+=gWool*(diffuseColor.rgb*0.7+0.03)*sky*pow(1.0-nv,2.5)*0.55; }`,
    }); this.mat = make(true); this.solid = make(false); this.far = make(false, true)
    this.shMat = new THREE.ShaderMaterial({ uniforms: { uBones }, side: THREE.DoubleSide, vertexShader: SKIN_VERT + 'void main(){ mat3x4 m=bones(); vec4 q=vec4(figure(position),1.0); vec3 w=vec3(dot(m[0],q),dot(m[1],q),dot(m[2],q)); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0); if(iWho.y<0.5) gl_Position=vec4(2.0,2.0,2.0,1.0); }', fragmentShader: 'void main(){ gl_FragColor=vec4(1.0); }' })
    this.rt = new THREE.WebGLRenderTarget(2048, 2048, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthTexture: new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType) }); G.uFolkSh.value = this.rt.depthTexture
    this.shScene.matrixWorldAutoUpdate = false
    // a soft dark spot where each person stands, seen from above: it grounds them where no sun reaches
    this.aoRt = new THREE.WebGLRenderTarget(512, 512, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: false }); G.uFolkAo.value = this.aoRt.texture; this.blots.setAttribute('position', new THREE.BufferAttribute(this.spots, 3).setUsage(THREE.DynamicDrawUsage))
    const dots = new THREE.Points(this.blots, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, uniforms: { uFolkC: G.uFolkC }, vertexShader: 'uniform vec2 uFolkC; varying float vA; void main(){ vA=position.z; gl_Position=vec4((position.xy-uFolkC)/32.0,0.0,1.0); gl_PointSize=10.0; }', fragmentShader: 'varying float vA; void main(){ vec2 q=gl_PointCoord*2.0-1.0; gl_FragColor=vec4(vec3(vA*exp(-dot(q,q)*3.6)),1.0); }' })); dots.frustumCulled = false; this.aoScene.add(dots)
    // the sculpting happens in the background, on a few processor cores at once: the biggest pieces first
    const big: Wear[] = ['gown', 'tomte', 'raincoat', 'coat', 'puffer', 'hands', 'dress', 'jacket', 'long', 'sweater'], all = WEAR.filter(w => XMAS || !WINTER.includes(w)), jobs: Job[] = [...[0, 1, 2, 3].map(face => ({ face })), ...[...big.filter(w => all.includes(w)), ...all.filter(w => !big.includes(w) && !PERIOD.includes(w)), ...PERIOD].map(what => ({ what, from: FINEST }))]
    this.ready = new Promise((done, bad) => {
      // the clothes of the past come last, and nobody has to wait for them
      let left = jobs.length, need = left - PERIOD.length; const crew = Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2)) }, () => new Worker(new URL('./sculptor.ts', import.meta.url), { type: 'module' }))
      for (const w of crew) {
        const next = () => { const j = jobs.shift(); if (j) w.postMessage(j) }
        w.onmessage = (e: MessageEvent<Done>) => { next(); const d = e.data; if ('face' in d) this.receiveFace(d.face, d.data); else d.meshes.forEach((m, i) => this.receive(d.what, i + d.from, m)); if (('face' in d || !PERIOD.includes(d.what)) && !--need) { this.face.needsUpdate = true; done() } if (!--left) crew.forEach(c => c.terminate()) }
        w.onerror = () => bad(new Error('The people could not be made')); next()
      }
    })
  }
  /** Coarser shadows of people, for phones. */
  set lean(on: boolean) { this.rt.setSize(on ? 1024 : 2048, on ? 1024 : 2048) }
  /** Four half faces side by side: woman, old woman, man, old man. */
  private receiveFace(i: number, d: Uint8Array) { const to = this.face.image.data as unknown as Uint8Array, { w, h } = FACE; for (let y = 0; y < h; y++) to.set(d.subarray(y * w * 4, (y + 1) * w * 4), (y * w * 4 + i * w) * 4) }
  private receive(what: Wear, lod: number, m: Mesh) {
    const base = { position: new THREE.BufferAttribute(m.pos, 3), normal: new THREE.BufferAttribute(m.nor, 3), aSkin: new THREE.BufferAttribute(m.skin, 4), aWgt: new THREE.BufferAttribute(m.wgt, 3) }, index = new THREE.BufferAttribute(m.idx, 1)
    const make = (mat: THREE.Material, cut = false): Cloth => { const geo = new THREE.InstancedBufferGeometry(); for (const [k, a] of Object.entries(base)) geo.setAttribute(k, a); geo.setIndex(index); const who = new THREE.InstancedBufferAttribute(new Float32Array(ROWS * 3), 3); who.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iWho', who); geo.instanceCount = 0; const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; return { geo, who, mesh, n: 0, plain: mat, cut, fading: false } }
    const cut = lod < 2 && CUT.includes(what), c = make(cut ? this.mat : lod < 2 ? this.solid : this.far, cut); this.cloth.set(what + lod, c); this.group.add(c.mesh)
    if (lod > 1) { const s = make(this.shMat); this.casts.set(what + lod, s); this.shScene.add(s.mesh) }
  }
  /** Gives a row its colours. */
  dress(row: number, look: Look) { this.looks[row] = look; look.colours.forEach((c, i) => { const o = (row * TEXELS + SLOT + i) * 4; this.data[o] = c.r; this.data[o + 1] = c.g; this.data[o + 2] = c.b; this.data[o + 3] = [look.old, look.man, look.beard, look.fat, look.bald, 0, 0][i] }) }
  begin() { for (const c of this.cloth.values()) { c.n = 0; c.fading = false } for (const c of this.casts.values()) c.n = 0; this.drawn = this.nBlot = 0 }
  /** Poses one person and adds them to this frame. lod -1 draws only the shadow, whose own detail is 2 or 3 (0 = none). */
  add(row: number, body: Body, t: number, lod: number, fade: number, shadow: 0 | 2 | 3, ground: ((x: number, n: number) => number) | null) {
    const look = this.looks[row]; if (!look) return; pose(this.data, row * TEXELS * 4, body, t, ground); { const o = (row * TEXELS + SLOT) * 4 + 3; this.data[o + 20] = body.mouth; this.data[o + 24] = (look.wear.some(w => HATS.includes(w)) ? 1 : 0) + (body.gesture === 'pocket' && body.mix > 0.6 ? 2 : 0) + (look.wear.some(w => LONG.includes(w)) ? 4 : 0) + (look.wear.includes('boot') && look.wear.includes('slim') ? 8 : 0) + (look.wear.includes('boot') && look.wear.includes('trousers') ? 16 : 0) + (look.wear.includes('puffer') ? 32 : 0) } if (lod >= 0) this.drawn++; { const o = this.nBlot++ * 3; this.spots[o] = body.x; this.spots[o + 1] = -body.y; this.spots[o + 2] = fade }
    const push = (c: Cloth | undefined) => { if (!c) return; const o = c.n++ * 3, a = c.who.array as Float32Array; a[o] = row; a[o + 1] = fade; a[o + 2] = body.seed; if (fade < 0.99) c.fading = true }
    if (lod >= 0) lod = Math.max(lod, FINEST); for (const w of look.wear) { if (lod >= 0) push(this.cloth.get(w + lod)); if (shadow) push(this.casts.get(w + shadow)) }
  }
  /** Shows one invisible copy of every garment while `draw` runs, so the graphics chip has them all ready. */
  warm(r: THREE.WebGLRenderer, draw: () => void) {
    const all = [...this.cloth.values(), ...this.casts.values()], was = all.map(c => c.geo.instanceCount); for (const c of all) { if (!c.geo.instanceCount) { (c.who.array as Float32Array).fill(0, 0, 3); c.who.needsUpdate = true; c.geo.instanceCount = 1 } c.mesh.visible = true }
    const old = r.getRenderTarget(); r.setRenderTarget(this.rt); r.render(this.shScene, this.shCam); r.setRenderTarget(old); draw()
    const solid = [...this.cloth.values()].filter(c => !c.cut).slice(0, 1); for (const c of solid) c.mesh.material = this.mat; draw(); for (const c of solid) c.mesh.material = c.plain; all.forEach((c, i) => { c.geo.instanceCount = was[i]; c.mesh.visible = was[i] > 0 })
  }
  end(r: THREE.WebGLRenderer, focus: THREE.Vector3, sun: THREE.Vector3, sunI: number) {
    this.tex.needsUpdate = true; let any = 0; const old = r.getRenderTarget(), auto = r.autoClear; r.autoClear = true
    G.uFolkC.value.set(focus.x, focus.z); this.blots.setDrawRange(0, this.nBlot); this.blots.attributes.position.needsUpdate = true; r.setRenderTarget(this.aoRt); r.render(this.aoScene, this.aoCam); r.setRenderTarget(old); r.autoClear = auto
    for (const m of [this.cloth, this.casts]) for (const c of m.values()) { c.geo.instanceCount = c.n; c.mesh.visible = c.n > 0; if (m === this.cloth) c.mesh.material = c.fading ? this.mat : c.plain; if (c.n) { c.who.clearUpdateRanges(); c.who.addUpdateRange(0, c.n * 3); c.who.needsUpdate = true; if (m === this.casts) any += c.n } }
    G.uFolkOn.value = sunI > 0.01 && any ? 1 : 0; if (!G.uFolkOn.value) return
    // snapped to whole texels, so the edges of still shadows never crawl
    const c = this.shCam, texel = 48 / this.rt.width; c.position.copy(sun); c.lookAt(0, 0, 0); c.updateMatrixWorld(); const e = c.matrixWorld.elements, X = new THREE.Vector3(e[0], e[1], e[2]), Y = new THREE.Vector3(e[4], e[5], e[6]), Z = new THREE.Vector3(e[8], e[9], e[10])
    c.position.set(0, 0, 0).addScaledVector(X, Math.round(focus.dot(X) / texel) * texel).addScaledVector(Y, Math.round(focus.dot(Y) / texel) * texel).addScaledVector(Z, focus.dot(Z) + 85); c.updateMatrixWorld(); G.uFolkM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    r.setRenderTarget(this.rt); r.autoClear = true; r.render(this.shScene, c); r.autoClear = auto; r.setRenderTarget(old)
  }
}
