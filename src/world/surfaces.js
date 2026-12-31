import * as T from 'three'
import {random,noise} from '../math.js'
import {cloudShadowGLSL} from './weather.js'
const loader=new T.TextureLoader()
export async function loadSurfaces(quality){
  const keys=['turf','herb','trail','cover','shale','basalt','lichen']
  const pairs=await Promise.all(keys.map(async key=>{
    const map=await loader.loadAsync(import.meta.env.BASE_URL+'assets/ground/'+key+'.webp')
    map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=quality==='high'?4:2
    return [key,{value:map}]
  }))
  const fields=new Uint8Array(256*256*4), rand=random(38568)
  function tile(i,j,k){
    const u=i/256,v=j/256,x=u*k,y=v*k
    return (1-u)*(noise(x,y)*(1-v)+noise(x,y-k)*v)+u*(noise(x-k,y)*(1-v)+noise(x-k,y-k)*v)
  }
  for(let j=0,o=0;j<256;j++)for(let i=0;i<256;i++){
    fields[o++]=128+124*tile(i,j,10)
    fields[o++]=128+124*tile(i,j,38)
    fields[o++]=rand()*255
    fields[o++]=128+124*tile(i,j,5)
  }
  const perlin=new T.DataTexture(fields,256,256)
  perlin.wrapS=perlin.wrapT=T.RepeatWrapping;perlin.magFilter=T.LinearFilter
  perlin.minFilter=T.LinearMipMapLinearFilter;perlin.generateMipmaps=perlin.needsUpdate=true
  return {...Object.fromEntries(pairs),field:{value:perlin},clockSec:{value:0},riderAxis:{value:new T.Vector4()},riderLoad:{value:0},
    region:{value:0},rainfall:{value:0},tourTrail:{value:0},jumpCue:{value:-1000},gateCue:{value:new T.Vector3(-1000,0,0)}}
}
export const surfaceDefs=`
uniform sampler2D turf,herb,trail,cover,shale,basalt,lichen,field;
uniform float clockSec;
${cloudShadowGLSL}
float dapple(vec2 p){
  return mix(.38,1.29,cloudVisibility(field,p,clockSec));
}
`;
export function terrainMaterial(maps){
 const m=new T.MeshStandardMaterial({roughness:.95})
 m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,maps);
   const vars='varying vec4 vRidge; varying vec3 vGeo; varying vec3 vRoad;\n'
   shader.vertexShader='attribute vec4 ridge; attribute vec3 road; '+vars+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vRidge=ridge;vGeo=position;vRoad=road;
   `)
   shader.fragmentShader=vars+surfaceDefs+'uniform float region,rainfall,tourTrail,jumpCue;uniform vec3 gateCue;uniform vec4 riderAxis;uniform float riderLoad;uniform vec2 rootScale;uniform sampler2D rootMap;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    // A narrow continuous wheel line. Its irregular margins share coordinates with the grass.
    vec2 p=vec2(vGeo.x,-vGeo.z);
    vec4 msk=texture2D(field,p*.0042);
    vec4 fleck=texture2D(field,p*.033);
    vec3 coarse=texture2D(cover,p*.052+msk.rg*.045).rgb;
    vec3 mediumTex=texture2D(herb,mat2(.81,.59,-.59,.81)*p*.14).rgb;
    vec3 detail=texture2D(turf,p*.436).rgb;
    vec3 grit=texture2D(trail,p*vec2(.715,.535)).rgb;
    float dist=length(vViewPosition);
    float edgeNoise=(detail.b-.5)*.47+(mediumTex.b-.5)*.4+(fleck.g-.5)*.31;
    float track=abs(vRidge.x)+edgeNoise;
    float halfW=vRidge.y*(.66-.38*smoothstep(153.,218.,p.y)+.72*smoothstep(304.,388.,p.y))+(fleck.r-.5)*.22;
    float trailMask=1.-smoothstep(halfW*.21,halfW*1.47+.135,track);
    float pale=mix(.23,.83,smoothstep(.22,.71,fleck.r))+.11*smoothstep(5.,35.,dist);
    float narrow=(1.-smoothstep(.035,.095+dist*.001,abs(vRidge.x+.032))) * (grit.b+.26);
    vec3 pathColor=mix(vec3(.235,.15,.046),vec3(.49,.372,.175),clamp(grit.b+narrow*.2,0.,1.));
    pathColor*=clamp(.2+1.55*grit.b,.27,1.9);
    vec3 cool=vec3(.031,.081,.018),warm=vec3(.249,.31,.061);
    float amount=clamp((msk.r*.45+fleck.r*.31+coarse.b*.48+msk.g*.22)-.25,0.,1.);
    vec3 grass=mix(cool,warm,smoothstep(.15,.8,amount));
    grass*=max(.18,(.5*coarse.b+mediumTex.b*.68+detail.b*.98)-.04);
    grass*=mix(.63,1.21,fleck.g);
    // Break up the velvety midground with low, wind-scoured stripes.
    vec2 seams=texture2D(field,p*vec2(.011,.041)+msk.rg*.31).rg;
    float slopeAge=smoothstep(.13,1.23,vRidge.z);
    float heath=smoothstep(.2,.78,.4*seams.r+.33*coarse.b+.35*fleck.r+.31*msk.g-.15);
    grass*=mix(vec3(.48,.67,.69),vec3(1.14,1.10,1.),heath);
    grass*=1.-.24*slopeAge;
    vec2 slopeMask=texture2D(field,p*vec2(.026,.0061)+msk.rg*.027).rg;
    float meadowSlope=(1.-smoothstep(-1.7,1.42,vRidge.x))*smoothstep(.075,.94,vRidge.z);
    grass*=mix(vec3(.49,.71,.84),vec3(1.08,1.005,.97),smoothstep(.09,.51,slopeMask.x+.3*slopeMask.y-.79*meadowSlope));
    // Long streaks of wind-combed blades at grazing angles.
    vec3 nap=texture2D(herb,p*vec2(1.63,.42)+msk.rg*.26).rgb;
    grass*=mix(.77+nap.b*.48,1.,smoothstep(14.,61.,dist));
    float highPasture=1.-smoothstep(70.,158.,p.y);
    pale*=1.-.62*highPasture;
    grass*=mix(vec3(1.),vec3(.68,.764,.875),highPasture*(.65+.35*msk.r));
    grass*=mix(vec3(.776,.851,.89),vec3(1.077,1.06,1.051),smoothstep(.28,.52,msk.b*.48+.53*msk.g));
    vec3 land=mix(grass,pathColor,clamp(trailMask*pale+narrow*.12,0.,1.));
    float scarp=vRidge.z+(.5-fleck.r)*.47+(.5-msk.g)*.58+(.5-seams.r)*.33;
    // Break the silhouette of the windy eastern face with ledge outcrops.
    float windward=smoothstep(4.,14.,vRidge.x)*smoothstep(318.,359.,p.y)*(1.-smoothstep(449.,482.,p.y));
    scarp+=windward*(.27+1.32*smoothstep(.4,.74,seams.r*.57+slopeMask.y*.48));
    float rocky=smoothstep(1.46,2.83,scarp)+.33*slopeAge*(1.-smoothstep(.19,.42,heath));
    rocky=min(1.,rocky);
    vec2 rockUv=vec2(vGeo.z,vGeo.y)*.043;
    vec3 edge=texture2D(basalt,rockUv).rgb;
    land=mix(land,vec3(.061,.071,.048)*pow(2.*edge.b,1.68),rocky);
    vec2 soil=vec2(.5,0.)+vec2(vRidge.x,p.y)*rootScale;
    float roots=texture2D(rootMap,soil).r*(1.-smoothstep(10.,23.,dist))*(1.-smoothstep(7.5,9.9,abs(vRidge.x)));
    land*=1.-.78*roots;
    float icy=0.;
    float wet=rainfall;
    if(tourTrail>.5){
      float away=mix(abs(vRidge.x),abs(abs(vRoad.z)-vRoad.y),smoothstep(.01,.92,vRoad.y));
      float ribbon=1.-smoothstep(.54,1.46,away+edgeNoise*.7);
      float rut=1.-smoothstep(.018,.075+.0015*dist,abs(away-.24+.022*fleck.b));
      float grain=.36+1.05*grit.b+.28*detail.b+.17*(fleck.r-.5);
      float wear=.68+.6*texture2D(field,vec2(vRoad.z*.31,p.y*.019)).g;
      float surface=floor(vRoad.x+.5);
      vec3 trailTint=vec3(.355,.213,.093);
      if(region<.5){
        trailTint=vec3(.43,.294,.135);
      }else if(region<1.5){
        land=mix(grass*vec3(.54,.69,.62),vec3(.142,.073,.023)*grain,.34);
        land*=.92-.23*roots;
      }else if(region<2.5){
        vec3 sandstone=texture2D(shale,p*.24+msk.rg*.12).rgb;
        float cleft=texture2D(basalt,p*.061+fleck.gr*.023).r;
        float gravel=texture2D(lichen,p*.81).b;
        float seam=smoothstep(.18,.49,abs(cleft-.51)+.39*(sandstone.b-.39));
        vec3 sediment=mix(vec3(.294,.076,.028),vec3(.662,.316,.129),msk.r)*grain;
        vec3 shelf=mix(vec3(.125,.034,.016),vec3(.48,.205,.077),sandstone.b);
        land=mix(sediment,shelf,seam*smoothstep(.27,.8,away));
        land*=.46+.65*gravel+.32*sandstone.b+.35*coarse.b;
        land*=mix(1.,.58+.48*detail.b,smoothstep(.66,1.76,away));
        trailTint=vec3(.66,.304,.112);
      }else{
        land=mix(vec3(.3,.48,.65),vec3(.88,.936,1.),fleck.g);
        float marble=texture2D(lichen,p*.26+msk.rg*.034).b;
        float drift=texture2D(cover,p*vec2(.73,.15)+fleck.gr*.17).b;
        land*=.49+.56*marble+.53*drift;
        float rockMask=smoothstep(.84,1.85,scarp+.37*(coarse.g-.42)+.59*(mediumTex.r-.63));
        land=mix(land,vec3(.081,.1,.14)*grain,rockMask);
        trailTint=vec3(.34,.53,.664);
      }
      if(surface==2.) trailTint=mix(vec3(.185,.145,.112),vec3(.46,.455,.38),texture2D(shale,p*.98).b);
      if(surface==3.) {
        trailTint=vec3(.116,.053,.02)*(.49+msk.g);
        wet=max(wet,.8);
      }
      if(surface==5.) {
        vec3 plate=texture2D(shale,p*.38+fleck.rg*.11).rgb;
        vec3 tone=region==2.?vec3(.43,.155,.066):region==3.?vec3(.19,.215,.22):vec3(.184,.138,.097);
        float joint=1.-smoothstep(0.,.06,abs(plate.r-.46+.26*(detail.r-.46)));
        trailTint=tone*(.11+.81*edge.b+.83*plate.b)*(1.-.57*joint);
        trailTint=mix(trailTint,vec3(.18,.136,.084)*(.58+detail.b),smoothstep(.52,.9,fleck.g));
      }
      if(surface==6.) trailTint=vec3(.77,.425,.171);
      if(surface==8.) {
        float cracks=texture2D(basalt,p*.29+msk.gr*.31).g;
        trailTint=vec3(.105,.392,.57)+.34*smoothstep(.69,.94,cracks);
        icy=1.-smoothstep(1.47,2.29,away);
        ribbon=max(ribbon,icy);
      }
      land=mix(land,trailTint*grain*wear,ribbon*.9);
      land*=1.-.22*rut;
      land*=mix(1.,.58+.49*edge.b,smoothstep(.84,1.88,vRidge.z));
      // On near-vertical walls, plan-view UVs stretch a handful of
      // pixels over a whole cliff. Blend in the exposed rock section.
      if(region>1.5 && vRidge.z>1.13){
        vec2 cliff=vec2(p.y+.37*p.x,vGeo.y+.08*p.y);
        vec3 block=texture2D(shale,cliff*.057+msk.rg*.17).rgb;
        vec3 cut=texture2D(basalt,cliff*vec2(.23,.07)).rgb;
        float vein=vGeo.y*.64+.09*p.x+.023*p.y+1.67*block.g+.54*cut.r;
        float ledge=.33*sin(vein)+.14*sin(vein*2.71)+.15*cos(vein*7.);
        vec3 wall=region<2.5?mix(vec3(.14,.036,.016),vec3(.55,.234,.084),clamp(.5+ledge,0.,1.)):
          mix(vec3(.039,.062,.084),vec3(.184,.246,.31),smoothstep(.22,.71,block.g+ledge*.43));
        wall*=.11+.8*block.b*block.b+.67*cut.b+.27*edge.b;
        float crack=1.-smoothstep(0.,.057,abs(block.r-.27+.12*(cut.g-.5)));
        wall*=1.-.48*crack;
        land=mix(land,wall,smoothstep(1.16,2.33,vRidge.z+.45*(block.b-.5)));
      }
    }
    land*=1.-.26*wet;
    // Paint the jump window directly on the soil, without a floating
    // decal. It uses the same metre coordinate as the take-off test.
    float toLip=jumpCue-p.y;
    if(toLip>=0. && toLip<7.2){
      float offset=abs(vRidge.x);
      float repeatArrow=abs(mod(toLip-offset*.76-.16,2.17)-1.08);
      float line=(1.-smoothstep(.245,.33,repeatArrow))*(1.-smoothstep(1.01,1.08,offset));
      float border=(1.-smoothstep(.11,.16,abs(offset-1.43)))*smoothstep(.15,.51,toLip);
      float ink=max(line,border)*smoothstep(.16,.45,toLip)*(1.-smoothstep(6.7,7.2,toLip));
      land=mix(land,vec3(1.36,.67,.042)*(.78+.5*detail.b),ink*(.92-.38*smoothstep(.61,.87,grit.b)));
    }
    // In a precision heat the fluorescent bracket is exactly the width
    // of the centre scoring zone, including on banked corners.
    float toGate=gateCue.x-p.y;
    if(toGate>-.32 && toGate<6.7){
      float leftRight=abs(vRoad.z-gateCue.y);
      float side=abs(leftRight-gateCue.z);
      float groundLine=max(1.-smoothstep(.13,.2,abs(toGate)),1.-smoothstep(.06,.11,side));
      float ink=groundLine*(1.-smoothstep(gateCue.z+.03,gateCue.z+.1,leftRight))*(1.-smoothstep(5.7,6.5,toGate));
      float band=abs(leftRight+.32*abs(toGate-3.28)-.42);
      ink=max(ink,1.-smoothstep(.066,.12,band));
      float backing=(1.-smoothstep(gateCue.z+.13,gateCue.z+.26,leftRight))*(1.-smoothstep(5.87,6.7,toGate));
      land=mix(land,vec3(.008,.047,.044),.74*backing);
      land=mix(land,vec3(.48,1.7,.046)*(.78+.44*detail.b),ink);
    }
    diffuseColor.rgb=land*dapple(p)*vRidge.w;
    // Contact occlusion is very short range. It fades as the tyres unload,
    // leaving the directional shadow to follow the bike through the air.
    vec2 rel=vGeo.xz-riderAxis.xy;
    if(dot(rel,rel)<4.){
      vec2 trail=vec2(dot(rel,riderAxis.zw),dot(rel,vec2(-riderAxis.w,riderAxis.z)));
      vec2 tyre=vec2(abs(trail.x)-.566,trail.y);
      float pinch=exp(-dot(tyre*tyre,vec2(36.,208.)));
      float soft=exp(-dot(trail*trail,vec2(1.95,12.)));
      diffuseColor.rgb*=1.-riderLoad*(.68*pinch+.41*soft);
    }
    vec2 bump=(detail.xy-.5)*.91+(mediumTex.xy-.5)*.65+(coarse.xy-.5)*.57;
    bump=mix(bump,(grit.xy-.5)*1.24,trailMask);
    bump*=mix(1.,.28,icy);
   `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,.26,clamp(icy+wet*.74,0.,1.));
   `).replace('#include <normal_fragment_maps>',`
    normal=normalize(normal+mat3(viewMatrix)*vec3(bump.x,0.,bump.y)*.88);
   `)
 }
 m.customProgramCacheKey=()=> 'cliff-grass-track-v6'
 return m
}
