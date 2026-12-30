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
  return {...Object.fromEntries(pairs),field:{value:perlin},clockSec:{value:0},riderAxis:{value:new T.Vector4()},riderLoad:{value:0}}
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
   const vars='varying vec4 vRidge; varying vec3 vGeo;\n'
   shader.vertexShader='attribute vec4 ridge; '+vars+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vRidge=ridge;vGeo=position;
   `)
   shader.fragmentShader=vars+surfaceDefs+'uniform vec4 riderAxis;uniform float riderLoad;uniform vec2 rootScale;uniform sampler2D rootMap;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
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
   `).replace('#include <normal_fragment_maps>',`
    normal=normalize(normal+mat3(viewMatrix)*vec3(bump.x,0.,bump.y)*.88);
   `)
 }
 m.customProgramCacheKey=()=> 'cliff-grass-track-v4'
 return m
}
