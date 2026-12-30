// X/-Z is the same physical plane for mountains, turf, bike, hands and meadow.
// Keep the position and speed of the cloud shadow in one place. Surface
// shaders can give sun and shade a different colour response per material.
export const cloudShadowGLSL=/* glsl */`
  float cloudVisibility(sampler2D cloudField,vec2 positionXZ,float timeSec){
    vec2 uv=(positionXZ+vec2(1.25,.45)*timeSec)*.00177+vec2(.4166667,.2333333);
    vec2 mask=texture2D(cloudField,uv).rg;
    return smoothstep(.31,.565,dot(mask,vec2(.69,.31)));
  }
`
