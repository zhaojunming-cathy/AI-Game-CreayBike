export const TAU = Math.PI*2;
export const clamp = (v,lo=0,hi=1)=>v<lo?lo:v>hi?hi:v;
export const lerp = (a,b,t)=>a+(b-a)*t;
export const smooth = (a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
export const ease = (a,b,k,dt)=>lerp(a,b,1-Math.exp(-k*dt));
export const sq = x=>x*x;
export const bell = (v,at,r)=>Math.exp(-sq((v-at)/r));
export function random(seed=123){
  return function(){
    seed=(seed+0x6D2B79F5)|0; let t=Math.imul(seed^(seed>>>15),1|seed);
    t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;
  }
}
export function hash(x,y=0){
  let k=Math.imul(x,1597334677)^Math.imul(y,3812015801);
  k=Math.imul(k^(k>>>16),0x7feb352d);k=Math.imul(k^(k>>>15),0x846ca68b);
  return ((k^(k>>>16))>>>0)/2147483648-1;
}
export function noise(x,y=0){
  const i=Math.floor(x), j=Math.floor(y);
  let a=x-i,b=y-j;a=a*a*(3-2*a);b=b*b*(3-2*b);
  return lerp(lerp(hash(i,j),hash(i+1,j),a),lerp(hash(i,j+1),hash(i+1,j+1),a),b);
}
// C1 cubic Hermite curve. The optional third entry is the actual derivative dy/ds.
export function curve(nodes){
  const n=nodes.length;
  const slopes=nodes.map(([s,h,k],i)=>{
    const a=nodes[Math.max(0,i-1)],b=nodes[Math.min(n-1,i+1)];
    return k??((b[1]-a[1])/(b[0]-a[0]));
  });
  return s=>{
    if(s<=nodes[0][0])return nodes[0][1]+slopes[0]*(s-nodes[0][0]);
    if(s>=nodes[n-1][0])return nodes[n-1][1]+slopes[n-1]*(s-nodes[n-1][0]);
    let i=0,j=n-1;
    while(j-i>1){let m=(i+j)>>1; if(s>nodes[m][0])i=m;else j=m}
    const span=nodes[j][0]-nodes[i][0],t=(s-nodes[i][0])/span;
    return lerp(nodes[i][1],nodes[j][1],t*t*(3-2*t))+span*t*(1-t)*((1-t)*slopes[i]-t*slopes[j]);
  }
}
