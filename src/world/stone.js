import * as T from 'three'
import {surfaceDefs} from './surfaces.js'
import {SUN} from '../render/light.js'

export function stoneMaterial(maps){
 const vertexShader=`
   varying vec3 vWorld, vN;
   varying vec4 vWeather;
   attribute vec4 weather;
   #include <fog_pars_vertex>
   void main(){
     vWeather=weather;
     vWorld=position;
     vN=normal;
     vec4 mvPosition=modelViewMatrix*vec4(position,1.);
     gl_Position=projectionMatrix*mvPosition;
     #include <fog_vertex>
   }`
 const fragmentShader=`
   varying vec3 vWorld,vN;
   varying vec4 vWeather;
   uniform vec3 sunDir;
   #include <common>
   #include <fog_pars_fragment>
   ${surfaceDefs}
   // Triplanar strata and narrow hanging vegetation read at several scales.
   vec3 strata(sampler2D t,vec3 pt,vec3 w){
     return texture2D(t,pt.zy).rgb*w.x+texture2D(t,pt.xy).rgb*w.z+texture2D(t,pt.xz).rgb*w.y;
   }
   void main(){
     vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);
     vec3 p=vWorld;
     vec3 w=pow(abs(n),vec3(4.));
     w/=max(.0001,w.x+w.y+w.z);
     vec3 drift=texture2D(field,p.xz*.0027).rgb;
     vec3 fault=texture2D(field,vec2(.0091*(p.x-p.z*.55),.0064*(p.y+p.z*.19))).rga-.5;
     vec3 p0=p+drift.r*vec3(3.6,7.4,2.4)+fault*vec3(1.2,4.6,1.5);
     vec3 s1=strata(shale,p0*vec3(.023,.035,.023),w);
     vec3 s2=strata(basalt,p*vec3(.112,.043,.112)+fault.z*.37,w);
     vec3 s3=strata(lichen,p*.264,w);
     vec3 stain=strata(field,p*vec3(.006,.00145,.006),w);
     float rust=smoothstep(.29,.76,drift.g*.55+stain.r*.48+vWeather.z*.18);
     float lum=clamp(.68*s1.b+.79*s2.b+.53*s3.b,.25,1.78);
     vec3 basaltColor=mix(vec3(.032,.045,.052),vec3(.242,.131,.073),rust);
     vec2 b=(s1.rg-.5)*1.06+(s2.rg-.5)*1.4+(s3.rg-.5)*.68;
     vec3 o=vec3(b.x*(w.z+w.y),b.y*(1.-w.y),b.x*w.x+b.y*w.y);
     vec3 roughN=normalize(n+o-.8*dot(o,n)*n);
     float moss=vWeather.y+.76*pow(max(0.,n.y),2.)+stain.r*.45+stain.g*.6+drift.g*.21+.38*s3.b;
     float threads=strata(field,p*vec3(.021,.0016,.021),w).g;
     // Smaller streaks follow joints in the rock, with broad horizontal
     // fault bands eroding the otherwise uninterrupted wet streaks.
     float bed=texture2D(field,vec2(.0167*(p.x+p.z),.0069*p0.y+.049*drift.g)).r;
     moss+=.76*(threads-.5)+.27*(bed-.6)+.16*fault.y+.14*(s1.b-.47);
     float ledge=smoothstep(.28,.65,bed+stain.g*.13-.14);
     float mask=smoothstep(1.05,1.24,moss);
     float d=max(0.,dot(sunDir,roughN));
     float hemi=clamp(roughN.y*.48+.52,0.,1.);
     vec3 foliage=mix(vec3(.01,.026,.015),vec3(.108,.171,.032),smoothstep(.6,1.5,moss+drift.r*.52-.57));
     vec3 alb=mix(basaltColor,foliage,mask)*pow(max(lum,.12),2.08)*(.84+.22*ledge+.28*fault.x);
     float ao=clamp(vWeather.x*(.66+.34*lum),.09,1.07);
     float ridgeLawn=smoothstep(2.02,2.92,vWeather.w);
     vec3 upland=mix(vec3(.034,.069,.014),vec3(.196,.269,.054),smoothstep(.23,.72,drift.r*.4+stain.g*.6));
     alb=mix(alb,upland*(.5+.52*lum),ridgeLawn);
     float skyCover=dapple(vec2(p.x,-p.z));
     vec3 ambient=mix(vec3(.119,.162,.184),vec3(.37,.467,.58),hemi);
     vec3 key=vec3(2.88,2.09,1.37)*d*skyCover;
     float dry=smoothstep(.5,5.7,p.y+.66*s3.r);
     vec3 color=alb*(ambient*ao+key*(.21+.79*ao))*mix(.36,1.,dry);
     vec3 viewDir=normalize(cameraPosition-p);
     float wet=pow(max(dot(normalize(viewDir+sunDir),roughN),0.),26.);
     color+=wet*vec3(.15,.15,.155)*d*(1.-mask)*(.55+.45*stain.g);
     color+=vec3(.004,.014,.013)*(1.-hemi)*ao;
     // Diffuse bounce from the grass and ocean brings out the bed joints
     // in the deep shade under rock spans. The underside receives no sun.
     float bounce=vWeather.w*(1.-smoothstep(-.47,.48,n.y));
     color+=bounce*(.25+.75*ao)*pow(lum,1.72)*vec3(.046,.064,.068);
     gl_FragColor=vec4(color,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
     float f=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
     float seaFog=f*mix(.21,1.,smoothstep(.20,.98,f));
     float fogFactor=mix(seaFog,f,smoothstep(2.,150.,p.y));
     float seaBank=.048*smoothstep(98.,586.,vFogDepth)*(1.-smoothstep(62.,354.,p.y));
     fogFactor+=seaBank*(1.-fogFactor);
     float high=smoothstep(1330.,2460.,vFogDepth);
     fogFactor=mix(fogFactor,.39+.36*(1.-smoothstep(0.,100.,p.y)),high);
     vec3 air=mix(fogColor,fogColor*vec3(.62,.78,.85),high*.9);
     gl_FragColor.rgb=mix(gl_FragColor.rgb,air,fogFactor);
   }`
 return new T.ShaderMaterial({name:'Windward basalt and hanging moss',vertexShader,fragmentShader,side:T.DoubleSide,
  uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),...maps,sunDir:{value:SUN}},fog:true})
}
export class StoneBatch {
  constructor(){this.pos=[];this.attrib=[];this.ix=[]}
  vert(x,y,z,ao,moss,tint=0,v=0){
    const id=this.pos.length/3
    this.pos.push(x,y,z);this.attrib.push(ao,moss,tint,v)
    return id
  }
  quad(a,b,c,d,reverse=false){
    if(reverse)this.ix.push(a,c,b,b,c,d)
    else this.ix.push(a,b,c,b,d,c)
  }
  geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    g.setAttribute('weather',new T.Float32BufferAttribute(this.attrib,4))
    g.setIndex(this.ix);g.computeVertexNormals();g.computeBoundingSphere()
    return g
  }
}
