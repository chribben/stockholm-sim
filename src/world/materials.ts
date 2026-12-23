import * as THREE from 'three'
import { cityMaterial, GLSL_TRACE } from '../render/lighting'
import type { Textures } from '../render/textures'

/** Every surface in the city. Shaders add age: mottled lime plaster, rain streaks, damp feet, patina, moss and wet stone. */
export function makeMaterials(tx: Textures) {
  const uP = { uPlaster: { value: tx.plaster } }
  const S = (o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o })

  // ---- walls. aA: along, height over base, ground height over base, eaves height. aWin: margin, bay width, bays, always-painted. aSt: ground floor, storey, storeys above, seed. aSz: window w, h, kind
  const wall = cityMaterial(S({ vertexColors: true }), {
    key: 'wall', uniforms: uP,
    vertPars: 'attribute vec4 aA,aWin,aSt; attribute vec3 aSz; varying vec4 vA,vWin,vSt; varying vec3 vSz;', vert: 'vA=aA; vWin=aWin; vSt=aSt; vSz=aSz;',
    fragPars: 'varying vec4 vA,vWin,vSt; varying vec3 vSz; uniform sampler2D uPlaster; float gWin=0.0, gPl=0.0, gLog=0.0; vec3 gEm=vec3(0.0);',
    color: /* glsl */`{
      float hg=vA.y-vA.z, dist=length(vW-cameraPosition), sd=vSt.w; vec3 c=diffuseColor.rgb;
      vec4 n1=texture2D(uNoise,vA.xy*0.043+sd*0.0137), n2=texture2D(uNoise,vec2(vA.x*0.23+sd*0.01,vA.y*0.021)), n3=texture2D(uNoise,vA.xy*0.31+sd*0.003);
      float mott=n1.r*0.62+n1.g*0.38; c=mix(vec3(dot(c,vec3(0.2126,0.7152,0.0722))),c,0.86);
      if(vSz.z<0.5||(vSz.z>2.5&&vSz.z<3.5)){ // lime plaster
        c*=mix(0.76,1.20,smoothstep(0.22,0.78,mott)); c=mix(c,c*vec3(1.05,1.01,0.90),n3.g*0.7);
        float wear=smoothstep(0.66,0.74,n1.g*0.6+n3.r*0.4)*smoothstep(4.5,0.5,hg); c=mix(c,mix(c,vec3(0.62,0.55,0.46),0.55),wear*0.75);
      } else if(vSz.z<1.5){ // brick
        vec2 b=vec2(vA.x/0.27,vA.y/0.083); vec2 aa=fwidth(b)*1.2; b.x+=mod(floor(b.y),2.0)*0.5; vec2 f=fract(b); float m=smoothstep(0.0,0.05+aa.x,f.x)*smoothstep(0.0,0.13+aa.y,f.y); float id=hash21(floor(b));
        float fade=1.0-smoothstep(0.17,0.40,max(aa.x,aa.y)); /* courses thinner than a couple of pixels would shimmer */ c*=mix(1.0,0.72+id*0.5,fade); c=mix(mix(c,vec3(0.50,0.45,0.39),mix(0.8,0.42,min(uPast,1.0))),c,mix(1.0-0.14,m,fade)); c*=mix(0.84,1.12,mott); if(uPast>0.5){ float w=smoothstep(0.58,0.76,n1.b*0.55+n3.r*0.45); c=mix(c,vec3(0.40,0.35,0.29),w*0.34); c*=mix(0.72,1.10,n2.g)*mix(0.88,1.08,smoothstep(0.3,0.7,n3.g)); } // limewash that has mostly worn off
      } else if(vSz.z<4.5&&vSz.z>3.5){ // tarred logs
        float y=vA.y/0.26, f=fract(y), aa=fwidth(y); float gap=smoothstep(0.0,0.10+aa,f)*smoothstep(1.0,0.90-aa,f), fade=1.0-smoothstep(0.3,0.7,aa); vec4 gr=texture2D(uNoise,vec2(vA.x*0.06+floor(y)*0.37,vA.y*1.9)); c*=mix(1.0,0.35+0.65*gap,fade)*(0.70+0.62*gr.r)*(0.82+0.36*hash21(vec2(floor(y),sd))); gLog=(f-0.5)*fade;
      } else { // dressed stone
        vec2 b=vec2(vA.x/1.35,vA.y/0.52); b.x+=mod(floor(b.y),2.0)*0.5; vec2 f=abs(fract(b)-0.5); float m=smoothstep(0.5,0.485,f.x)*smoothstep(0.5,0.47,f.y); c*=mix(0.80,1.0,m)*(0.93+hash21(floor(b))*0.13)*mix(0.86,1.12,mott); }
      float under=smoothstep(3.4,0.0,vA.w-vA.y); c*=1.0-under*0.34*smoothstep(0.42,0.74,n2.r);
      c*=mix(0.66,1.0,smoothstep(0.0,1.5,hg+(n1.g-0.5)*1.6));
      c=mix(c,c*vec3(0.80,0.88,0.72),smoothstep(0.9,0.0,hg)*smoothstep(0.45,0.7,n3.b)*0.7);
      float pl=step(hg,0.52+floor(hash21(vec2(sd,1.0))*3.0)*0.12)*step(vWin.w,0.5)*step(vSz.z,0.5); // granite plinth
      if(pl>0.5){ vec2 b=vec2(vA.x/0.95+sd,1.0); float j=smoothstep(0.5,0.488,abs(fract(b.x)-0.5)); c=mix(vec3(0.20,0.185,0.175),vec3(0.36,0.33,0.31),n3.r)*mix(0.6,1.0,j)*mix(0.72,1.0,smoothstep(0.0,0.4,hg)); gPl=1.0; }
      // painted windows carry the façade pattern into the distance
      float far=max(vWin.w,smoothstep(115.0,150.0,dist));
      if(vWin.z>0.5&&far>0.0){ float fx=(vA.x-vWin.x)/vWin.y, b=floor(fx); if(b>=0.0&&b<vWin.z&&vA.y>0.0){
        float st=vA.y<vSt.x?0.0:1.0+floor((vA.y-vSt.x)/vSt.y); if(st<=vSt.z){ float cy=st<0.5?vSt.x*0.52:vSt.x+(st-0.5)*vSt.y; vec2 q=vec2((fract(fx)-0.5)*vWin.y,vA.y-cy)/(vSz.xy*0.5);
          vec2 aa=fwidth(q)+1e-4; vec2 e=smoothstep(vec2(1.0)+aa,vec2(1.0)-aa,abs(q)); vec2 e2=smoothstep(vec2(1.2)+aa,vec2(1.2)-aa,abs(q));
          c=mix(c,c*1.28,(e2.x*e2.y)*far*0.6); gWin=e.x*e.y*far; vec2 l=litWin(b,st,sd); c=mix(c,vec3(0.035,0.04,0.05),gWin);
          gEm=mix(vec3(1.0,0.50,0.17),vec3(1.0,0.74,0.42),l.y)*l.x*gWin*mix(1.3,3.0,l.y);
          #ifdef SNOW
          float av=hash21(vec2(b*2.31+sd*0.093,st*1.77+sd*0.057)); if(uSnow>0.5) gEm+=av<0.46?vec3(1.0,0.60,0.26)*exp(-dot(q-vec2(0.0,-0.62),q-vec2(0.0,-0.62))*7.0)*gWin*2.6:(av<0.74?mix(vec3(1.0,0.20,0.06),vec3(1.0,0.64,0.30),step(0.34,fract(av*57.31)))*exp(-dot(q-vec2(0.0,0.2),q-vec2(0.0,0.2))*9.0)*gWin*2.4:vec3(0.0));
          #endif
          } } }
      if(uBurn.w>0.0){ float bu=burnAt(vW); c*=1.0-0.75*smoothstep(0.2,2.2,bu)*smoothstep(7.0,0.0,vA.w-vA.y+n1.r*3.0); }
      diffuseColor.rgb=c; }`,
    rough: 'roughnessFactor=mix(mix(0.93,0.72,gPl),0.12,gWin);',
    normal: /* glsl */`{ float dd=length(vW-cameraPosition); float k=smoothstep(60.0,6.0,dd)*(1.0-gWin); if(k>0.0){ vec3 T=normalize(cross(vec3(0.0,1.0,0.0),vWN)); vec2 t=texture2D(uPlaster,vA.xy*0.42).xy*2.0-1.0; t+=0.8*(texture2D(uPlaster,vA.xy*0.09+0.3).xy*2.0-1.0); vec3 w=normalize(vWN+(T*t.x+vec3(0.0,1.0,0.0)*t.y)*0.42*k+vec3(0.0,1.0,0.0)*gLog*1.5); normal=normalize((viewMatrix*vec4(w,0.0)).xyz); } }`,
    emissive: 'totalEmissiveRadiance+=gEm*uNight;',
    snow: 'smoothstep(0.13,0.07,vA.y-vA.z-(texture2D(uNoise,vec2(vA.x*0.21+vSt.w*0.01,0.3)).r-0.5)*0.34-(texture2D(uNoise,vec2(vA.x*1.3,0.7)).g-0.5)*0.07)',
  })

  // ---- roofs. aR: along eaves, up the slope, kind (0 tile, 1 sheet metal, 2 copper), seed
  const roof = cityMaterial(S({ vertexColors: true, side: THREE.DoubleSide }), {
    key: 'roof', vertPars: 'attribute vec4 aR; varying vec4 vR;', vert: 'vR=aR;', fragPars: 'varying vec4 vR; vec2 gB=vec2(0.0); float gRo=0.8; vec3 gBurn=vec3(0.0);',
    color: /* glsl */`{ vec3 c=diffuseColor.rgb; float dist=length(vW-cameraPosition), near=smoothstep(85.0,20.0,dist);
      vec4 n=texture2D(uNoise,vR.xy*0.05+vR.w*0.01), n2=texture2D(uNoise,vec2(vR.x*0.31,vR.y*0.03)+vR.w*0.02);
      if(vR.z<0.5){ vec2 t=vec2(vR.x/0.235,vR.y/0.36); vec2 id=floor(t), f=fract(t); float h=hash21(id+vR.w); c*=mix(1.0,0.74+h*0.52,mix(0.45,1.0,near)); c=mix(c,vec3(0.17,0.12,0.10),step(0.93,h)*0.5);
        float edge=smoothstep(0.0,0.16,f.y); c*=mix(1.0,mix(0.45,1.0,edge)*(0.72+0.42*sin(f.x*3.1416)),near); c=mix(c,vec3(0.20,0.22,0.12),smoothstep(0.62,0.80,n.g)*0.55); gB=vec2(cos(f.x*3.1416)*1.15,-0.22)*near; gRo=0.86; }
      else if(vR.z>2.5&&vR.z<3.5){ vec2 t=vec2(vR.x/0.16+floor(vR.y/0.24)*0.37,vR.y/0.24); vec2 id=floor(t), f=fract(t); float h=hash21(id+vR.w); c*=mix(1.0,0.62+h*0.70,mix(0.4,1.0,near)); c*=mix(1.0,mix(0.40,1.0,smoothstep(0.0,0.20,f.y))*mix(0.6,1.0,smoothstep(0.0,0.08,f.x)),near); c=mix(c,vec3(0.13,0.15,0.07),smoothstep(0.55,0.75,n.g)*0.6); gB=vec2((h-0.5)*0.5,-0.25)*near; gRo=0.93; } // split wooden shingles
      else if(vR.z>3.5){ vec4 g=texture2D(uNoise,vR.xy*0.42), g2=texture2D(uNoise,vR.xy*vec2(2.7,1.1)); c=mix(vec3(0.075,0.095,0.028),vec3(0.21,0.20,0.075),g.r*0.55+n2.g*0.45)*mix(0.62,1.28,mix(0.5,g2.r,near)); c=mix(c,vec3(0.11,0.075,0.045),smoothstep(0.60,0.72,g.g)*0.7); gB=(g2.rg-0.5)*1.5*near; gRo=0.98; } // turf on birch bark
      else { float s=vR.x/0.62; float f=abs(fract(s)-0.5); float seam=smoothstep(0.455,0.485,f); float id=hash21(vec2(floor(s),floor(vR.y/2.1)+vR.w)); c*=0.86+id*0.20; c*=mix(1.0,1.0-seam*0.35,near); gB=vec2(sign(fract(s)-0.5)*seam*0.8+(n.r-0.5)*0.25,(n.b-0.5)*0.22)*near;
        if(vR.z>1.5){ c=mix(c,c*vec3(0.62,0.70,0.66),smoothstep(0.48,0.76,n2.r)*0.75); c=mix(c,c*1.22,n.g*0.5); gRo=0.74; } else { c=mix(c,vec3(0.30,0.19,0.13),smoothstep(0.68,0.84,n.g)*0.35); gRo=0.50; } }
      c*=mix(0.80,1.16,n.r); float bu=burnAt(vW); if(bu>-0.5){ vec4 bn=texture2D(uNoise,vR.xy*0.11), bf=texture2D(uNoise,vR.xy*vec2(0.95,0.55)+vec2(0.0,uTime*0.02)); float eat=bu+(bn.r-0.5)*1.4; c=mix(c,vec3(0.010,0.009,0.009),smoothstep(0.0,0.35,eat)); float rafter=smoothstep(0.30,0.42,abs(fract(vR.x/1.15)-0.5)); // the covering goes first, then the rafters stand glowing
        gBurn=(vec3(1.0,0.34,0.06)*3.4*exp(-abs(eat-0.22)*9.0)+vec3(1.0,0.26,0.04)*smoothstep(0.3,0.8,eat)*(smoothstep(0.58,0.80,bf.g*0.6+bf.b*0.4)*1.3+0.30*rafter*smoothstep(0.40,0.60,bn.g))*(0.7+0.5*sin(uTime*2.3+vR.x*0.9))*mix(1.0,0.40,smoothstep(3.0,8.0,eat)))*step(0.0,eat); }
      diffuseColor.rgb=c; }`,
    emissive: 'totalEmissiveRadiance+=gBurn;', rough: 'roughnessFactor=gRo;',
    normal: /* glsl */`{ vec3 U=normalize(vec3(vWN.z,0.0,-vWN.x)+vec3(1e-4,0.0,0.0)); if(vWN.y>0.995) U=vec3(1.0,0.0,0.0); vec3 V=cross(U,vWN); vec3 w=normalize(vWN+U*gB.x*0.42+V*gB.y); normal=normalize((viewMatrix*vec4(w,0.0)).xyz); }`,
    // it slides off the steep lower slopes and wears thin in patches, where the rows of tiles show through
    snow: 'snowTop(0.34,0.60)*mix(0.42,1.0,smoothstep(0.34,0.47,texture2D(uNoise,vR.xy*vec2(0.13,0.075)+vR.w*0.013).g+(1.0-smoothstep(0.0,0.30,vR.z<0.5?fract(vR.y/0.36):0.0))*0.10))',
  })

  // ---- painted joinery and stone trim: part 0 = trim, 1 = frame, 2 = dark metal, 3 = granite
  const joinery = cityMaterial(S({ roughness: 0.7 }), {
    key: 'join', vertPars: 'attribute float part; attribute vec3 iTrim,iFrame; varying vec3 vC; varying float vP;', vert: 'vP=part; vC=part<0.5?iTrim:(part<1.5?iFrame:(part<2.5?vec3(0.022,0.022,0.024):vec3(0.24,0.225,0.21)));', fragPars: 'varying vec3 vC; varying float vP;',
    color: 'diffuseColor.rgb=vC*mix(0.80,1.14,texture2D(uNoise,vW.xy*0.31+vW.z*0.27).r);', rough: 'roughnessFactor=vP<0.5?0.88:(vP<1.5?0.55:0.5);',
  })
  /** Merged stonework, vertex coloured. */
  const trim = cityMaterial(S({ vertexColors: true, roughness: 0.86 }), { key: 'trim', color: '{ float n=texture2D(uNoise,vec2(vW.x+vW.z,vW.y)*0.17).r; diffuseColor.rgb*=mix(0.76,1.14,n); }' })
  const iron = cityMaterial(S({ color: '#141416', roughness: 0.48, metalness: 0.55 }), { key: 'iron' })
  const bark = cityMaterial(S({ color: '#4a3f33', roughness: 0.95 }), { key: 'bark' })
  const gold = cityMaterial(S({ color: '#d9a441', roughness: 0.32, metalness: 0.9 }), { key: 'gold' })
  const bronze = cityMaterial(S({ color: '#4f6b5c', roughness: 0.52, metalness: 0.45 }), { key: 'bronze', color: '{ float n=texture2D(uNoise,vW.xy*0.6+vW.z*0.4).r; diffuseColor.rgb*=mix(0.5,1.35,n); }' })
  const stone = cityMaterial(S({ vertexColors: true, roughness: 0.85 }), { key: 'stone', uniforms: uP, fragPars: 'uniform sampler2D uPlaster;', color: '{ vec3 q=vW*0.4; float n=texture2D(uNoise,q.xy+q.z).r*0.6+texture2D(uNoise,q.zy*3.0).g*0.4; diffuseColor.rgb*=mix(0.70,1.18,n); }' })

  // ---- glass: wavy old panes over a small imaginary room. iCell: bay, storey, seed, type (1 = shop). iSize: width, height
  const glass = cityMaterial(S({ color: '#aab4bb', roughness: 0.07, metalness: 0.30 }), {
    key: 'glass', snow: false, vertPars: 'attribute vec4 iCell; attribute vec2 iSize; varying vec4 vCell; varying vec2 vSize,vG;', vert: 'vCell=iCell; vSize=iSize; vG=uv;',
    fragPars: /* glsl */`varying vec4 vCell; varying vec2 vSize,vG;
      #ifdef SNOW
      // What stands or hangs in the window in Advent: an electric candle arch on the sill, a paper star, or fairy lights around a shop window.
      // rgb = light, a = how much of the room behind it hides
      float starShape(vec2 s,float n,float R,float k,float aa,out float lit){ float a=atan(s.x,s.y), t=(fract(a*n/6.2832+0.5)-0.5)*6.2832/n, r=length(s); vec2 P=vec2(abs(sin(t)),cos(t))*r, V=vec2(sin(3.1416/n),cos(3.1416/n))*R*k, E=V-vec2(0.0,R); vec2 Q=P-vec2(0.0,R); lit=step(0.0,t); return smoothstep(aa,-aa,(E.y*Q.x-E.x*Q.y)/-length(E)); }
      vec4 advent(vec4 cell,vec2 g,vec2 size,float shop){
        float h=hash21(vec2(cell.x*2.31+cell.z*0.093,cell.y*1.77+cell.z*0.057)), h2=fract(h*57.31), dist=length(vW-cameraPosition); if(size.y<0.8) return vec4(0.0); vec2 p=(g-0.5)*size; float aa=max(fwidth(p.x),fwidth(p.y));
        if(shop>0.5){ vec2 e=size*0.5-vec2(0.11,0.10)-abs(p); float side=step(e.x,e.y), run=mix(p.x,p.y,side)/0.115, edge=mix(e.y,e.x,side); vec2 q=vec2((fract(run)-0.5)*0.115,edge+0.012*sin(run*2.7)); float lo=step(-size.y*0.5+0.25,p.y); float d2=dot(q,q), w=max(aa*0.7,0.007); vec3 c=vec3(1.0,0.60,0.25)*(exp(-d2/(w*w))*5.5*(0.007/w)+exp(-d2*900.0)*0.34)*lo;
          vec4 o=vec4(c,0.0); if(h2<0.45){ vec2 s=p-vec2(0.0,size.y*0.16); float side2; float f=starShape(s,5.0,0.33,0.40,aa,side2); vec3 sc=mix(vec3(1.0,0.20,0.05),vec3(1.0,0.60,0.24),step(0.5,h))*(0.75+0.5*side2)*1.4; o=vec4(mix(o.rgb,sc,f),max(o.a,f)); }
          // presents and little spruces along the sill
          { float b=p.x/0.27+h*7.0, id=floor(b), r1=hash21(vec2(id,h*91.0)), r2=fract(r1*37.7), y=p.y+size.y*0.5-0.02; float x=(fract(b)-0.5)*0.27, tall=0.13+0.15*r2; vec3 pc=r2<0.3?vec3(0.55,0.03,0.04):(r2<0.55?vec3(0.05,0.22,0.12):(r2<0.8?vec3(0.72,0.60,0.40):vec3(0.62,0.42,0.12))), rc=r2<0.55?vec3(0.85,0.66,0.30):vec3(0.60,0.04,0.05);
            if(r1<0.66){ float m=smoothstep(0.115+aa,0.115,abs(x))*smoothstep(tall+aa,tall,y); float rb=max(smoothstep(0.012+aa,0.012,abs(x)),smoothstep(0.011+aa,0.011,abs(y-tall*0.55))); o=vec4(mix(o.rgb,mix(pc,rc,rb)*0.72,m),max(o.a,m)); }
            else { float H=0.42+0.2*r2, w=(1.0-y/H)*0.13*(0.72+0.28*(1.0-fract(y*15.0))); float m=smoothstep(w+aa,w,abs(x))*step(y,H); vec2 lq=vec2(x*26.0,y*24.0); float li=step(0.72,hash21(floor(lq)+id))*smoothstep(0.30,0.12,length(fract(lq)-0.5)); o=vec4(mix(o.rgb,vec3(0.016,0.075,0.036)+vec3(1.0,0.66,0.30)*li*3.0,m),max(o.a,m)); } }
          return o; }
        if(h<0.46){ // seven lights, the middle one highest
          vec2 b=p+vec2(0.0,size.y*0.5-0.045); float pitch=min(0.082,size.x*0.105), i=clamp(floor(b.x/pitch+0.5),-3.0,3.0), x=b.x-i*pitch, H=0.13+0.050*(3.0-abs(i)); float rail=0.13+0.050*(3.0-abs(b.x)/pitch)-0.085;
          float wood=smoothstep(0.011+aa,0.011,abs(b.y-rail))*step(abs(b.x),pitch*3.2)+smoothstep(0.014+aa,0.014,abs(b.y+0.004))*step(abs(b.x),pitch*3.5); float wax=smoothstep(0.0085+aa,0.0085,abs(x))*step(H-0.085,b.y)*step(b.y,H-0.004);
          vec2 q=vec2(x,(b.y-H-0.014)*0.62); float w=max(aa*0.7,0.0075), d2=dot(q,q); vec3 c=vec3(1.0,0.66,0.30)*(exp(-d2/(w*w))*8.0*(0.0075/w)*(0.0075/w)*max(1.0,w/0.012)+exp(-d2*620.0)*0.42);
          c+=vec3(0.85,0.70,0.50)*wax*0.55+vec3(0.30,0.12,0.05)*wood*0.45; vec2 z=vec2(b.x*1.25,b.y-0.26); return vec4(c+vec3(1.0,0.56,0.22)*exp(-dot(z,z)*13.0)*0.24,max(wood,wax)*0.85); }
        if(h<0.74){ // a paper star with folded points, lit from inside
          vec2 s=p-vec2(0.0,size.y*0.10); float n=h2<0.5?7.0:5.0, a=atan(s.x,s.y), r=length(s), t=fract(a*n/6.2832+0.5)-0.5, R=min(0.30,size.x*0.33), lit; float f=starShape(s,n,R,n>6.0?0.52:0.40,aa,lit); vec3 hue=h2<0.34?vec3(1.0,0.16,0.045):(h2<0.67?vec3(1.0,0.60,0.24):vec3(1.0,0.78,0.52));
          vec2 o=vec2(t*6.2832/n*r,r); float hole=smoothstep(0.35,0.20,length(vec2(o.x*46.0,fract(o.y*23.0)-0.5)))*step(0.06,r)*smoothstep(14.0,5.0,dist); vec3 c=hue*f*(0.62+0.40*lit+0.7*exp(-r*r*50.0)+hole*1.8)*1.55; c+=hue*exp(-r*r*14.0)*0.22; float cord=smoothstep(0.003+aa,0.003,abs(s.x))*step(R,r)*step(0.0,s.y)*0.6*smoothstep(12.0,5.0,dist); return vec4(c,max(f,cord)); }
        return vec4(0.0); }
      #endif
      vec3 room(vec2 k,float shop){ vec3 V=normalize(vW-cameraPosition), T=normalize(cross(vec3(0.0,1.0,0.0),vWN)); vec3 ro=vec3((vG-0.5)*vSize,0.0), rd=vec3(dot(V,T),V.y,max(-dot(V,vWN),0.04));
        float W=mix(1.5,1.9,k.x), H0=-vSize.y*0.5-0.7, H1=vSize.y*0.5+0.55, D=mix(2.6,4.2,k.y); vec3 tt=vec3(((rd.x>0.0?W:-W)-ro.x)/(abs(rd.x)<1e-3?1e-3:rd.x),((rd.y>0.0?H1:H0)-ro.y)/(abs(rd.y)<1e-3?1e-3:rd.y),D/rd.z); float t=min(tt.x,min(tt.y,tt.z)); vec3 p=ro+rd*t;
        vec3 wallC=k.x<0.33?vec3(0.72,0.48,0.28):(k.x<0.66?vec3(0.62,0.40,0.30):vec3(0.50,0.50,0.40)); vec3 c;
        if(t==tt.z){ c=wallC; float px=step(abs(p.x-(k.y-0.5)*1.4),0.42)*step(abs(p.y-0.25),0.34); c=mix(c,vec3(0.30,0.17,0.10),px*0.8); if(shop>0.5){ float sh=step(0.9,fract((p.y+3.0)*2.4)); c=mix(c,vec3(0.20,0.11,0.06),sh); vec2 it=floor(vec2(p.x*5.0,(p.y+3.0)*2.4)); float h=hash21(it+k*9.0); c=mix(c,mix(vec3(0.75,0.25,0.12),vec3(0.85,0.70,0.35),h),(1.0-sh)*step(0.35,h)*0.75); } }
        else if(t==tt.y) c=rd.y>0.0?vec3(0.80,0.70,0.56):vec3(0.26,0.15,0.09); else c=wallC*0.72;
        vec3 lp=vec3((k.x-0.5)*1.2,H1-0.75,D*0.55); float d2=dot(p-lp,p-lp); c*=0.22+1.9/(1.0+d2*0.9); vec3 a=lp-ro; float cl=length(cross(a,normalize(rd))); c+=vec3(1.0,0.78,0.5)*smoothstep(0.17,0.10,cl)*2.4*step(shop,0.5)*uNight;
        return c; }`,
    color: 'diffuseColor.rgb*=0.55+0.2*texture2D(uNoise,vW.xy*0.4+vW.z).r;', rough: 'if(uPast>0.5) roughnessFactor=max(roughnessFactor,0.34);',
    normal: /* glsl */`{ vec2 pane=floor(vG*vec2(2.0,3.0)); vec3 T=normalize(cross(vec3(0.0,1.0,0.0),vWN)); vec4 q=texture2D(uNoise,vG*vSize*0.10+vCell.xy*0.37); vec2 t=(q.rg-0.5)*0.11+(vec2(hash21(pane+vCell.xy+vCell.z),hash21(pane.yx+vCell.yx+vCell.z+3.0))-0.5)*0.045; vec3 w=normalize(vWN+T*t.x+vec3(0.0,1.0,0.0)*t.y); normal=normalize((viewMatrix*vec4(w,0.0)).xyz); }`,
    emissive: /* glsl */`{ vec2 l=litWin(vCell.x,vCell.y,vCell.z); float shop=step(0.5,vCell.w); float on=mix(l.x,smoothstep(0.02,0.25,uLit)*step(0.12,l.y),shop); vec2 k=vec2(fract(l.y*7.31+vCell.x*0.37),fract(l.y*13.7+vCell.y*0.21));
      vec3 tint=mix(vec3(1.0,0.60,0.26),vec3(1.0,0.80,0.55),k.y); vec3 r=room(k,shop);
      float cur=smoothstep(0.30,0.36,abs(vG.x-0.5)+0.035*sin(vG.y*9.0+k.x*6.0))*step(0.35,k.y)*(1.0-shop); vec3 cc=mix(vec3(0.95,0.72,0.46),vec3(0.85,0.40,0.22),step(0.8,k.x))*(0.75+0.25*sin(vG.x*90.0));
      r=mix(r,cc*0.85,cur*0.9);
      totalEmissiveRadiance+=r*tint*on*mix(1.25,2.0,shop)*uNight+r*vec3(0.75,0.85,1.0)*0.055*(1.0-uNight);
      #ifdef SNOW
      if(uSnow>0.5){ vec4 ad=advent(vCell,vG,vSize,shop); totalEmissiveRadiance*=(1.0-ad.a)*mix(1.0,0.62,shop); totalEmissiveRadiance+=ad.rgb*(0.35+0.65*uNight); }
      #endif
      if(uBurn.w>0.0){ float bu=burnAt(vW); vec4 fl=texture2D(uNoise,vec2(vG.x*0.21+vCell.x*0.37,vG.y*0.30-uTime*0.55+vCell.y)); totalEmissiveRadiance+=vec3(1.0,0.17+0.11*fl.g,0.012)*smoothstep(0.0,0.6,bu)*mix(1.0,0.55,smoothstep(4.0,9.0,bu))*(0.12+1.7*smoothstep(0.40,0.70,fl.r+0.22*(1.0-vG.y))); }
      }`,
  })
  // ---- the ground: setts, flagstones, asphalt, grass, with rain-filled hollows that mirror the houses
  const ground = cityMaterial(S({ color: '#ffffff' }), {
    key: 'ground', snow: false, uniforms: { uSett: { value: tx.sett }, uSlab: { value: tx.slab } },
    fragPars: 'uniform sampler2D uSett,uSlab,uPrints; uniform vec3 uPrintC; float gPud=0.0,gR=0.9,gSnow=0.0; vec2 gN=vec2(0.0);' + GLSL_TRACE,
    color: /* glsl */`{ vec2 P=vW.xz, cu=cityUv(P); vec4 A=texture2D(uFieldA,cu), B=texture2D(uFieldB,cu); if(A.b*24.0-12.0<0.0) discard;
      float dist=length(vW-cameraPosition), det=smoothstep(95.0,14.0,dist);
      vec4 n=texture2D(uNoise,P*0.019), m=texture2D(uNoise,P*0.083), f=texture2D(uNoise,P*0.41);
      vec2 sp=uPast>0.5?(P+(texture2D(uNoise,P*0.011).rg-0.5)*0.45)/2.6:P/3.4; vec4 s=texture2D(uSett,sp); vec4 q=texture2D(uSlab,P/3.6+0.37);
      vec3 g1=vec3(0.215,0.200,0.186),g2=vec3(0.315,0.285,0.262),g3=vec3(0.255,0.185,0.158); float id=mix(0.5,s.a,det);
      vec3 cs=mix(g1,g2,id); cs=mix(cs,g3,smoothstep(0.74,0.80,s.a)*0.75*det); cs*=0.78+0.40*f.r;
      float joint=smoothstep(0.34,0.10,s.b); vec3 jc=mix(vec3(0.085,0.072,0.058),vec3(0.085,0.105,0.045),smoothstep(0.50,0.70,m.g)); cs=mix(mix(cs,cs*0.80,0.5),mix(cs*(0.62+0.52*s.b),jc,joint),det);
      vec3 ca=mix(vec3(0.092,0.090,0.090),vec3(0.135,0.130,0.126),f.g)*(0.85+0.3*m.r);
      vec3 cq=mix(vec3(0.27,0.255,0.235),vec3(0.38,0.355,0.33),q.a)*(0.8+0.35*f.r); cq=mix(cq,cq*0.45,smoothstep(0.2,0.08,q.b)*det);
      vec3 cg=mix(vec3(0.050,0.085,0.022),vec3(0.115,0.150,0.045),f.r*0.6+m.g*0.4);
      float wa=smoothstep(0.42,0.58,B.r+(m.r-0.5)*0.12), wq=smoothstep(0.42,0.58,B.g+(m.g-0.5)*0.08)*(1.0-wa), wg=smoothstep(0.40,0.60,B.b+(m.r-0.5)*0.35);
      vec3 c=mix(mix(cs,cq,wq),ca,wa); vec2 tn=mix(s.rg,q.rg,wq)*2.0-1.0; tn=mix(tn,(f.rg-0.5)*0.5,wa); float hh=mix(mix(s.b,q.b*0.75,wq),0.45+f.r*0.3,wa); float ro=mix(mix(0.84,0.72,wq),0.92,wa);
      c*=mix(0.70,1.16,n.r*0.55+m.g*0.45);
      // rain: damp everywhere, standing water in the hollows
      float hollow=smoothstep(0.50,0.68,n.g*0.62+m.r*0.38); float damp=uWet*(0.45+0.75*smoothstep(0.35,0.62,n.r)); gPud=clamp(smoothstep(0.02,0.30,hollow*uWet*1.75-hh*0.85),0.0,1.0)*(1.0-wg);
      c*=mix(1.0,0.60,clamp(damp,0.0,1.0)*(1.0-wg)); c=mix(c,c*0.42,gPud); ro=mix(ro,ro*0.52,clamp(damp,0.0,1.0)); ro=mix(ro,0.035,gPud);
      c=mix(c,cg,wg); ro=mix(ro,0.97,wg); tn*=1.0-wg*0.8; gN=tn*det*(1.0-gPud*0.97);
      if(uPast>0.5){ // trodden earth between smaller, rounder stones, straw and muck along the walls
        float mud=smoothstep(0.17,0.36,n.r*0.45+m.b*0.42+f.b*0.13+(0.5-hh)*0.62*det); vec3 ec=mix(vec3(0.105,0.078,0.052),vec3(0.170,0.130,0.088),f.g)*(0.80+0.35*m.r); float straw=smoothstep(0.70,0.80,texture2D(uNoise,P*vec2(1.9,0.55)).g*0.6+texture2D(uNoise,P*vec2(0.5,2.3)).b*0.4)*smoothstep(0.52,0.62,m.r)*det;
        ec=mix(ec,vec3(0.36,0.27,0.12),straw*0.6); c=mix(c*vec3(0.94,0.90,0.84)*mix(0.92,0.74,step(1.5,uPast)),ec,mud*0.92*(1.0-wg)); ro=mix(ro,0.96,mud*(1.0-gPud)); gN=mix(gN,(m.rg-0.5)*0.9+(f.rg-0.5)*0.7*det,mud*0.7*(1.0-gPud)); }
      #ifdef SNOW
      if(uSnow>0.5){ float sd=clamp(max(snowDepth(P,A),wg*0.95)+((f.g-0.5)*0.34+(f.b-0.5)*0.22)*det,0.0,1.0); vec2 pu=(P-uPrintC.xy)/uPrintC.z+0.5; float pr=0.0; vec2 pg=vec2(0.0);
        if(min(min(pu.x,pu.y),min(1.0-pu.x,1.0-pu.y))>0.004){ float e=1.0/1024.0; pr=texture2D(uPrints,pu).r; pg=vec2(texture2D(uPrints,pu+vec2(e,0.0)).r-texture2D(uPrints,pu-vec2(e,0.0)).r,texture2D(uPrints,pu+vec2(0.0,e)).r-texture2D(uPrints,pu-vec2(0.0,e)).r); }
        // it fills the joints first and covers the stones only where it lies deep
        float top=mix(0.62,hh,det), wide=mix(0.34,0.12,det); gSnow=smoothstep(top*0.86-wide,top*0.86+wide,sd*1.22-0.03-pr*0.10);
        vec3 sc=mix(vec3(0.44,0.445,0.46),vec3(0.80,0.835,0.89),smoothstep(0.30,0.88,sd)); sc*=0.88+0.20*f.r; sc*=1.0-pr*0.40;
        c=mix(c,sc,gSnow); ro=mix(ro,0.84,gSnow); gPud*=1.0-gSnow; gN=mix(gN,((m.rg-0.5)*0.55+(f.rg-0.5)*0.75*det)*mix(1.0,0.55,sd)-pg*1.15*det,gSnow); }
      #endif
      gR=ro; diffuseColor.rgb=c; }`,
    rough: 'roughnessFactor=gR;',
    normal: 'vec3 gWN=normalize(vWN+vec3(gN.x,0.0,-gN.y)*0.95); normal=normalize((viewMatrix*vec4(gWN,0.0)).xyz);',
    post: /* glsl */`{ float dist=length(vW-cameraPosition); float k=max(gPud,uWet*0.34*(1.0-gR)*1.25);
      #ifdef SNOW
      k*=1.0-gSnow; if(gSnow>0.2&&dist<16.0){ vec2 gc=floor(vW.xz*85.0); gc=mod(gc,733.0); float gh=fract(sin(dot(gc,vec2(12.9898,78.233)))*43758.5453), tw=fract(gh*31.7+dot(vW-cameraPosition,vec3(0.9,1.3,0.7))*0.9); outgoingLight+=step(0.988,gh)*pow(tw,14.0)*gSnow*smoothstep(16.0,4.0,dist)*(uLampCol*gLampE*uLamp*3.0+uSunCol*sunField(vW+vec3(0.0,0.3,0.0))*0.5+uHor*0.35); }
      #endif
 float rim=mix(130.0,48.0,uLean); if(k>mix(0.03,0.07,uLean)&&dist<rim){ vec3 V=(vW-cameraPosition)/dist; vec3 N=normalize(mix(gWN,vec3(0.0,1.0,0.0),mix(0.55,0.985,gPud))); vec3 R=reflect(V,N); R.y=max(R.y,0.02); float F=0.02+0.98*pow(1.0-max(dot(-V,N),0.0),5.0); vec3 r=traceCity(vW,normalize(R),0.5); outgoingLight+=r*F*k*smoothstep(rim,rim*0.7,dist)*0.95; } }`,
  })
  const quay = cityMaterial(S({ color: '#6d6760', roughness: 0.88 }), { key: 'quay', color: '{ float a=dot(vW.xz,normalize(vec2(-vWN.z,vWN.x)+1e-5)); if(abs(vWN.y)<0.5){ vec2 b=vec2(a/1.7,vW.y/0.62); b.x+=mod(floor(b.y),2.0)*0.5; vec2 f=abs(fract(b)-0.5); diffuseColor.rgb*=mix(0.55,1.0,smoothstep(0.5,0.48,f.x)*smoothstep(0.5,0.46,f.y))*(0.78+hash21(floor(b))*0.4); diffuseColor.rgb*=mix(vec3(0.34,0.40,0.30),vec3(1.0),smoothstep(0.1,0.9,vW.y)); } else diffuseColor.rgb*=0.8+0.4*texture2D(uNoise,vW.xz*0.3).r; }' })
  const land = cityMaterial(S({ color: '#6b675c', roughness: 0.95 }), { key: 'land', snow: 'mix(0.94,0.38,smoothstep(0.50,0.60,texture2D(uNoise,vW.xz*0.004).r))', color: '{ vec2 cu=cityUv(vW.xz); if(min(min(cu.x,cu.y),min(1.0-cu.x,1.0-cu.y))>0.0015) discard; float n=texture2D(uNoise,vW.xz*0.004).r; diffuseColor.rgb=mix(vec3(0.17,0.16,0.145),vec3(0.085,0.12,0.045),smoothstep(0.50,0.60,n))*(0.8+0.4*texture2D(uNoise,vW.xz*0.05).g); }' })
  const leaf = cityMaterial(S({ map: tx.leaf, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.8 }), { key: 'leaf', snow: false, vertPars: 'uniform float uTime; attribute vec3 iTint; varying vec3 vT; varying float vS;', vert: 'vT=iTint; vS=clamp(position.y/7.0,0.0,1.0); { float w=sin(uTime*1.3+(instanceMatrix[3].x+position.x)*1.1)*0.05+sin(uTime*2.9+position.z*2.0+instanceMatrix[3].z)*0.03; transformed.xz+=w*smoothstep(2.0,6.0,position.y); }', fragPars: 'varying vec3 vT; varying float vS;', color: 'diffuseColor.rgb*=vT*mix(0.45,1.15,vS);', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*0.045*pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.0),3.0)*sunField(vW);' })
  /** Plain textured surface with city lighting. */
  const plain = (map: THREE.Texture) => cityMaterial(S({ map, roughness: 0.85 }), { key: 'plain' })
  return { plain, wall, roof, joinery, trim, iron, bark, gold, bronze, stone, glass, ground, quay, land, leaf }
}
export type Materials = ReturnType<typeof makeMaterials>
