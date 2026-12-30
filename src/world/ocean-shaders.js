// Match the height-dependent haze on the neighboring cliffs. Interpolate up
// the fall so the lip and the plunge pool meet their respective surfaces.
const haze = /* glsl */`
  #include <fog_pars_fragment>
  vec3 marineHaze(vec3 color, float altitude) {
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float f = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        float seaFog = f * mix(.21, 1., smoothstep(.20, .98, f));
        float fog = mix(seaFog, f, smoothstep(2., 150., altitude));
      #else
        float fog = smoothstep(fogNear, fogFar, vFogDepth);
      #endif
      return mix(color, fogColor, fog);
    #else
      return color;
    #endif
  }
`;

// The spectral texture holds the two slopes, a broad weather field and fine foam.
export const seaVertex = /* glsl */`
  uniform float clock;
  varying vec3 p;
  #include <fog_pars_vertex>
  void main() {
    p = position;
    p.y = .31 * sin(dot(p.xz, vec2(.026, .084)) - clock * .93)
        + .18 * sin(dot(p.xz, vec2(-.055, .036)) - clock * .78);
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

export const seaFragment = /* glsl */`
  uniform sampler2D swell, coast, heights;
  uniform vec4 coastBounds;
  uniform float clock;
  varying vec3 p;
  ${haze}

  #ifndef ECONOMY
    float cliffReflection(vec2 at, vec3 ray, float start) {
      // A cone grows with distance, approximating rough reflection without
      // another full scene pass. Never treat open sea (height zero) as a hit.
      vec2 stepUV = ray.zx * vec2(coastBounds.w, -coastBounds.z);
      float range = max(3.,start - 1.);
      float occ = 0.;
      for (int i = 0; i < 6; ++i) {
        float lod = max(0., log2(range * .036));
        float top = textureLod(heights, at + stepUV * range, lod).r * 510.;
        float cover = smoothstep(3., 15., top - range * max(.03, ray.y));
        occ = max(occ, cover / (1. + .0045 * range));
        range = range * 1.61 + 4.;
      }
      return occ;
    }
  #endif

  void main() {
    vec3 view = normalize(cameraPosition - p);
    vec3 sun = normalize(vec3(.82, .55, -.42));
    vec2 facing = -view.xz / max(length(view.xz), .001);
    float litSide = smoothstep(-.08, .98, dot(facing, normalize(sun.xz)));
    vec2 at = p.xz;
    vec2 mapUV = (at.yx - coastBounds.yx) * vec2(coastBounds.w, -coastBounds.z);
    vec2 border = min(mapUV, 1. - mapUV);
    float coverage = smoothstep(0., .024, min(border.x, border.y));
    vec2 shore = mix(vec2(1.,0.), texture2D(coast, mapUV).rg, coverage);
    float distanceToRock = shore.r * 127.5 - 32.;
    float shadow = shore.g;

    // Superimpose two angled wave trains and advect the finer scales by the swell.
    vec4 weather = texture2D(swell, at / 1483. + vec2(.00053,-.0008) * clock);
    vec4 a = texture2D(swell, at / 224. + vec2(.0012,-.0084) * clock);
    vec2 drift = a.rg - .5;
    #ifndef ECONOMY
      float softShade = textureLod(coast, mapUV + drift * .0027, 2.6).g;
      shadow = mix(shadow, softShade * coverage, .52);
    #endif
    mat2 axis = mat2(.8, .6, -.6, .8);
    vec4 b = texture2D(swell, axis * at / 91. + drift * .017 + vec2(-.003,-.013) * clock);
    vec2 g = drift * .245 + (b.rg - .5) * axis * .265;
    #ifndef ECONOMY
      vec4 c = texture2D(swell, at / 35. + (b.rg-.5) * .018 + vec2(.009,-.021) * clock);
      vec4 gust = texture2D(swell, at / vec2(430.,96.) + vec2(.0007,-.009)*clock);
      g += (c.rg - .5) * .29 + (gust.rg - .5) * vec2(.07,.21);
      g.x *= .74;
    #else
      vec4 c = b;
    #endif
    g.x += cos(dot(at, vec2(-.055,.036)) - clock * .78) * -.010;
    g.y += cos(dot(at, vec2(.026,.084)) - clock * .93) * .026;
    vec3 n = normalize(vec3(-g.x,1.,-g.y));
    vec3 reflected = reflect(-view,n);
    float rock = 0.;
    #ifndef ECONOMY
      if (coverage > 0.) {
        rock = cliffReflection(mapUV,reflected,distanceToRock) * coverage;
      }
    #endif
    float rough = weather.a * .48 + weather.b * .52;
    float flood = exp(-max(0., distanceToRock) / 28.) * (.36 + .82 * weather.b);
    float wave = (.5 - b.g) * .38 + (.5 - a.g) * .27;
    float freshwater = smoothstep(.36, .73, rough + wave * .26);

    // Deep-water absorption, shallower turquoise shelves and broken sky reflection.
    vec3 deep = mix(vec3(.009,.048,.060), vec3(.021,.088,.088), freshwater);
    vec3 water = deep + vec3(.014,.084,.075) * flood;
    water *= (.82 + .22 * a.b + wave) * (1. - .55 * shadow) * (1. - .22 * rock);
    float horizon = pow(1. - clamp(dot(n,view),0.,1.), 4.);
    float fresnel = .019 + .64 * horizon;
    vec3 sky = mix(vec3(.16,.24,.31), vec3(.54,.64,.74), litSide);
    sky *= .72 + .35 * a.b + .25 * weather.b;
    sky *= 1. - .56 * max(shadow, flood);
    sky = mix(sky,vec3(.018,.033,.023),rock);
    water = mix(water, sky, fresnel);
    // Narrow flashes and a wider haze lobe in the sun's reflection path.
    vec3 halfAngle = normalize(view + sun);
    float alignment = clamp(dot(n, halfAngle), 0., 1.);
    float shine = .26 * pow(alignment, 48.) + 7.64 * pow(alignment, 817.);
    float spark = smoothstep(.11,.35, -g.y + .33 * g.x + .084 * (weather.b-.5));
    water += vec3(1.0,.93,.82) * (shine + spark * (.021 + .47*litSide)) * (1. - shadow) * (1. - rock);
    water += vec3(.012,.026,.026) * (1. - shadow) * litSide;

    // Crest lines advance toward the signed contour. Noise changes the local
    // propagation speed and interrupts the bands on sheltered parts of the coast.
    float churn = b.a * .52 + c.a * .48;
    float crest = a.b * .32 + b.b * .37 + churn * .31;
    float d = distanceToRock + 10. * (a.b-.5) + 5. * (b.b-.5) + 2.5 * (churn-.5);
    float phase = d * .57 + clock * 1.42 + 2.3 * weather.a;
    float pulse = pow(.5 + .5 * cos(phase), 7.);
    float exposure = smoothstep(.27, .67, a.b*.36 + weather.a*.48 + .14 * (1. - shadow));
    float surge = (1. - smoothstep(-1., 3.1, d)) * smoothstep(-9., -1., d);
    float lace = smoothstep(.47, .74, crest + .33 * pulse + .13 * surge);
    float surf = (.45 + .87 * exposure) * exp(-max(d,0.) * .092) * lace + .24 * surge;
    surf *= smoothstep(-9., -1., d) * (.38 + .77 * a.a + .37 * c.b);
    float openSea = smoothstep(.28,.47, g.y + .11 * (c.a-.5)) * freshwater;
    vec3 foam = mix(vec3(.42,.71,.75), vec3(1.15,1.24,1.19), churn);
    water = mix(water, foam * (1. - .6 * shadow), min(.98, 1.21 * surf + .56 * openSea));

    gl_FragColor = vec4(marineHaze(water,p.y),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const cascadeVertex = /* glsl */`
  attribute vec4 stream;
  varying float altitude;
  varying vec2 sheet;
  varying vec4 flow;
  uniform float clock;
  #include <fog_pars_vertex>
  void main() {
    vec3 q = position;
    altitude = position.y;
    sheet = uv;
    flow = stream;
    // Here v is normalized flight time, not linear height. The rate stored in
    // stream.y is the inverse flight duration, including the local drop height.
    float run = uv.y - clock * stream.y;
    q.x += (.6 * sin(run * 23. + stream.x) + .9 * cos(uv.y * 11. + clock * .63)) * uv.y * uv.y;
    q.z += .49 * sin(run * 19. + stream.x) * uv.y;
    vec4 mvPosition = modelViewMatrix * vec4(q,1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

export const cascadeFragment = /* glsl */`
  varying float altitude;
  varying vec2 sheet;
  varying vec4 flow;
  uniform sampler2D swell;
  uniform float clock;
  ${haze}
  void main() {
    float t = max(sheet.y, 0.);
    float along = t - clock * flow.y;
    vec4 surge = texture2D(swell, vec2(sheet.x * .13, along * .93) + flow.x);
    float across = sheet.x + .026 * sin(t * 18. + flow.x * 15.) * t
                 + (surge.b-.5) * t * t * .42;
    float stream = texture2D(swell, vec2(across * .42, flow.x)).b;
    vec4 body = texture2D(swell, vec2(across * .53, along * .39) + flow.x);
    vec4 streak = texture2D(swell, vec2(across * .94, along * .18) + vec2(flow.x, -.4));
    vec4 ripple = texture2D(swell, vec2(across * .36, along * 1.01) + body.rg * .027);
    float veins = body.a * .33 + streak.b * .42 + streak.a * .25;
    float branch = streak.b * .41 + body.b * .32 + surge.r * .27;
    float breaks = smoothstep(.17,.73, surge.b * .53 + stream * .38 + body.a * .09);
    float birth = smoothstep(-.028, 0., sheet.y);
    float fade = 1. - smoothstep(.933, 1.04, t);
    float edge = 1. - smoothstep(.36, 1., abs(across + .26 * (body.a-.5)));
    float mist = smoothstep(.32, .78, veins + .10 * ripple.a);
    float fill = .24 + .46 * mist + .53 * branch;
    fill *= mix(.69 + .56 * breaks, .08 + 1.55 * breaks, smoothstep(0., .84, t));
    fill *= 1. - .73 * smoothstep(.61, .96, t);
    float alpha = clamp(birth * fade * edge * fill * flow.z, 0., .94);
    float air = clamp(.77*veins + .45*branch + .32*ripple.a + .54*surge.b - .47 + .22 * t, 0., 1.);
    vec3 color = mix(vec3(.075,.157,.184), vec3(.82,.98,1.), air);
    color *= .35 + .52 * flow.w + .15 * ripple.b + .08 * breaks;
    gl_FragColor = vec4(color,alpha);
    gl_FragColor.rgb = marineHaze(gl_FragColor.rgb, altitude);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const poolVertex = /* glsl */`
  attribute vec4 stream;
  varying float altitude;
  varying vec2 sheet;
  varying vec4 flow;
  #include <fog_pars_vertex>
  void main() {
    flow = stream;
    altitude = position.y;
    sheet = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position,1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

export const poolFragment = /* glsl */`
  uniform sampler2D swell;
  uniform float clock;
  varying float altitude;
  varying vec2 sheet;
  varying vec4 flow;
  ${haze}
  void main() {
    float r = length(sheet);
    vec4 a = texture2D(swell, sheet * .34 - vec2(.017,.01) * clock + flow.x);
    vec4 b = texture2D(swell, sheet * .85 + vec2(.012,-.006) * clock);
    float radius = r + (a.b-.5) * .41 + (b.a-.5) * .15 + sheet.x * sheet.y * .21;
    float core = 1. - smoothstep(.10, .83, radius);
    float shock = .5 + .5*cos(radius * 28. - clock * 2.3);
    float bubbles = smoothstep(.39,.77,a.b*.43 + b.a*.54 + shock*.17 + .18 * core);
    float alpha = (1. - smoothstep(.32,.96,r)) * (.17 + .55 * core + .30 * bubbles);
    vec3 color = mix(vec3(.08,.36,.38),vec3(.96,1.,.97),bubbles);
    gl_FragColor = vec4(color * (.53 + .49 * flow.w),alpha);
    gl_FragColor.rgb = marineHaze(gl_FragColor.rgb, altitude);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const sprayVertex = /* glsl */`
  attribute vec4 stream;
  attribute float plume;
  varying float altitude;
  varying vec2 sheet;
  varying vec3 flow;
  uniform float clock;
  #include <fog_pars_vertex>
  void main() {
    altitude = position.y;
    sheet = uv;
    flow = vec3(stream.xw, plume);
    vec3 q = position;
    q.x += sin(clock * .37 + stream.x * 12.) * stream.y * .055;
    q.y += cos(clock * .63 + stream.x * 8.) * stream.z * .068;
    vec4 mvPosition = modelViewMatrix * vec4(q, 1.);
    mvPosition.xy += sheet * stream.yz;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

export const sprayFragment = /* glsl */`
  varying float altitude;
  varying vec2 sheet;
  varying vec3 flow;
  uniform sampler2D swell;
  uniform float clock;
  ${haze}
  void main() {
    float r = length(sheet);
    float travel = mix(.073,-.024,smoothstep(.72,.94,flow.z));
    vec4 plume = texture2D(swell, sheet * .21 + flow.x + vec2(.003,travel) * clock);
    vec4 fine = texture2D(swell,sheet * .52 + flow.x + vec2(-.002,1.97*travel) * clock);
    float wisps = smoothstep(.16,.79, .52 * plume.b + .32 * fine.b + .16 * fine.a);
    float alpha = (1. - smoothstep(.0, .98, r)) * (.07 + .45 * wisps) * flow.z;
    vec3 color = vec3(.69,.84,.89) * (.69 + flow.y * .38 + wisps * .21);
    gl_FragColor = vec4(color,alpha);
    gl_FragColor.rgb = marineHaze(gl_FragColor.rgb, altitude);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
