// Offline optical-depth bake for an annular stratocumulus bank. No source
// photographs are used for this layer. Distances are in kilometres.
// Build with clang++ -O3 -std=c++17 -ffast-math -pthread.
// Output is binary PPM to stdout. The three linear channels are extinction,
// integrated direct light and integrated sky light, already premultiplied.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <random>
#include <thread>
#include <vector>

namespace {
constexpr float PI=3.141592653589793f;
constexpr int N=768,H=116;
constexpr float delta=24.f/N;
constexpr float ext=9.41f;
constexpr int tile=96;
constexpr int layer=N*N;
constexpr uint32_t count=layer*H;
float sat(float x){return std::clamp(x,0.f,1.f);}
float sstep(float a,float b,float x){ float s=sat((x-a)/(b-a)); return s*s*(3-2*s); }
float lerp(float a,float b,float x){return a+x*(b-a);}
float sq(float x){return x*x;}
template<class F> void parallel(int n,F f){
    std::atomic<int> job{0};
    std::vector<std::thread> jobs;
    for(unsigned i=0;i<std::min(7u,std::max(1u,std::thread::hardware_concurrency()));++i) jobs.emplace_back([&]{
        for(;;){int k=job.fetch_add(1);if(k>=n)return; f(k);}
    });
    for(auto& j:jobs) j.join();
}
struct Point{float x,y,z;};
float noiseLut[tile*tile*tile];
void makeNoise(){
    constexpr int lattice=8;
    std::mt19937 rng(277511);
    auto rnd=[&]{ return float(rng())/4294967296.f; };
    Point cells[lattice][lattice][lattice];
    for(auto& row:cells) for(auto& block:row) for(auto& p:block) p={.06f+.88f*rnd(),.06f+.88f*rnd(),.06f+.88f*rnd()};
    parallel(tile,[&](int z){
      for(int y=0;y<tile;++y)for(int x=0;x<tile;++x){
        float px=x*lattice/float(tile),py=y*lattice/float(tile),pz=z*lattice/float(tile);
        float d=8;
        for(int i=int(px)-1;i<int(px)+2;i++)
          for(int j=int(py)-1;j<int(py)+2;j++)
            for(int k=int(pz)-1;k<int(pz)+2;k++){
              auto p=cells[i&7][j&7][k&7];
              d=std::min(d,sq(px-i-p.x)+sq(py-j-p.y)+sq(pz-k-p.z));
            }
        noiseLut[(z*tile+y)*tile+x]=.52f-std::sqrt(d);
      }
    });
}
inline float sampleNoise(float x,float y,float z){
    x*=12.f;y*=12.f;z*=12.f;
    int x0=int(std::floor(x)),y0=int(std::floor(y)),z0=int(std::floor(z));
    x-=x0;y-=y0;z-=z0;
    x0=(x0+tile*512)%tile;y0=(y0+tile*512)%tile;z0=(z0+tile*512)%tile;
    int x1=(x0+1)%tile,y1=(y0+1)%tile,z1=(z0+1)%tile;
    auto xy=[&](int k){
        auto a=noiseLut+(k*tile+y0)*tile,b=noiseLut+(k*tile+y1)*tile;
        return lerp(lerp(a[x0],a[x1],x),lerp(b[x0],b[x1],x),y);
    };
    return lerp(xy(z0),xy(z1),z);
}

struct Volume{float d,s,a;};
std::vector<Volume> fog;
void buildClouds(float seed) {
    fog.resize(count,Volume{-.75f,0,0});
    std::mt19937 rng(uint32_t(232323+seed));
    auto rnd=[&]{ return float(rng())/4294967296.f; };
    auto billow=[&](float cx,float cy,float cz,float rx,float ry,float rz){
       int x0=std::max(1,int((cx-rx-.5f+12)/delta)),x1=std::min(N-2,int((cx+rx+.5f+12)/delta));
       int z0=std::max(1,int((cz-rz-.5f+12)/delta)),z1=std::min(N-2,int((cz+rz+.5f+12)/delta));
       int y0=std::max(1,int((cy-ry-.5f)/delta)),y1=std::min(H-2,int((cy+ry+.5f)/delta));
       float k=std::min(rx,std::min(ry,rz));
       for(int y=y0;y<=y1;y++) for(int z=z0;z<=z1;z++){
          float yz=sq((y*delta-cy)/ry)+sq((z*delta-12-cz)/rz);
          auto row=&fog[layer*y+N*z];
          for(int x=x0;x<=x1;x++){
            float sd=(1-std::sqrt(yz+sq((x*delta-12-cx)/rx)))*k;
            row[x].d=std::max(row[x].d,sd);
          }
       }
    };
    auto cell=[&](float azimuth,float dist,float width,float height,float base,int groups){
      float a=azimuth*PI/180;
      float centreX=std::sin(a)*dist,centreZ=-std::cos(a)*dist;
      float co=std::cos(a),si=std::sin(a);
      for(int i=0;i<groups;i++){
        float u=(2*rnd()-1)*width*.49f,v=(rnd()-.5f)*.95f;
        float x=centreX+co*u+si*v, z=centreZ+si*u-co*v;
        float h=height*(.44f+.61f*rnd())*(1-.38f*std::abs(2*u/width));
        float spread=h*(.415f+.267f*rnd());
        billow(x,base+h*.24f,z,spread,h*.61f,spread*.92f);
        for(int k=0;k<14;k++){
          float l=rnd()*1.7f*PI*2,q=std::sqrt(rnd());
          float rx=x+std::cos(l)*q*spread*.95f,rz=z+std::sin(l)*q*spread*.85f;
          float size=spread*(.155f+rnd()*.36f);
          billow(rx,base+h*(.69f-.54f*q+.251f*rnd()),rz,size*1.13f,size,size);
        }
      }
    };
    // Broken bank, leaving a slit of bright sky to the sunward side.
    cell(-76,9.8,5.6,1.1,.56,12);
    cell(-54,8.3,4.3,1.44,.63,12);
    cell(-34,7.6,3.05,1.75,.51,8);
    cell(-22,8.5,1.9,1.42,.55,4);
    cell(-13.4,8.4,1.56,1.09,.53,6);
    cell( .1,8.9,1.66,1.62,.60,5);
    cell( 9.5,8.1,1.43,1.33,.53,4);
    cell( 16,7.9,.93,1.17,.52,3);
    cell( 29,9.3,2.32,1.63,.56,5);
    cell( 49,9.8,3.3,1.23,.53,6);
    cell( 69,7.4,1.8,.65,.56,8);
    for(int i=0;i<10;i++){
        const float dist=8+rnd(),width=1.5f+2*rnd(),height=.7f+rnd(),base=.54f+.22f*rnd();
        cell(86+i*18,dist,width,height,base,7);
    }
    cell(-7.8,9.3,.68,.73,.63,2);
    cell(21.9,9.1,1.11,.39,.91,3);
    for(int i=0;i<55;i++){
        float a=(-180+i*6.55f)*PI/180;
        float u=std::sin(a)*10.52f,v=-std::cos(a)*10.52f;
        float shelfScale=.35f+.61f*rnd();
        float shelfRise=.16f+.156f*rnd();
        float rx=(.61f+rnd()*.44f)*shelfScale,ry=(.115f+.104f*rnd())*shelfScale;
        billow(u,shelfRise,v,rx,ry,.86f*shelfScale);
        for(int k=0;k<4;k++){
            float r= (.13f+.36f*rnd())*shelfScale;
            float cx=u+.68f*(2*rnd()-1),cy=shelfRise+.12f*rnd(),cz=v+.42f*(2*rnd()-1);
            billow(cx,cy,cz,r,.57f*r,r);
        }
    }

    parallel(H,[&](int j){
      for(int k=0;k<N;k++)for(int i=0;i<N;i++){
        auto& v=fog[layer*j+k*N+i];
        float field=v.d;v.d=0;
        if(field<-.37f)continue;
        float x=i*delta-12,z=k*delta-12,y=j*delta;
        float deck=.49f+.022f*std::sin(x*2+z)+.035f*std::cos(z*3-x*.74f);
        float farShelf=sstep(9.62f,10.2f,std::sqrt(x*x+z*z));
        deck-=(.367f+.041f*std::cos(3*x+z))*farShelf;
        if(y<deck-.095f)continue;
        float n0=sampleNoise(x*2.61f,y*2.72f,z*2.61f);
        float n1=sampleNoise(z*5.38f+13,fmaf(x,5.23f,y),y*5.01f);
        float n2=sampleNoise(y*9.65f,z*10.11f,x*9.81f);
        float erode=(.428f*n0+.245f*n1+.133f*n2)*(1-.61f*farShelf);
        float shape=std::min(field-.047f+erode,.82f*(y-deck)+erode*.131f);
        v.d=sstep(-.038f,.143f,shape)*(.86f+.43f*n0);
      }
    });
}
void illuminate(){
  // One exact light-order sweep through the voxels. The upper hemisphere
  // occlusion term uses a short-range optical thickness, separate from sun.
  std::vector<float> above(layer),curr(layer),ao(layer);
  constexpr float dx=.82f/.55f,dz=-.42f/.55f,sy=.55f/1.073f;
  for(int y=H-2;y>=1;y--){
    for(int z=2;z<N-2;z++)for(int x=1;x<N-3;x++){
      int i=N*z+x;
      auto& v=fog[layer*y+i];
      auto a=&above[i+1], b=&above[i-N+1];
      float tau=lerp(lerp(a[0],a[1],dx-1),lerp(b[0],b[1],dx-1),-dz);
      float d=v.d*delta*ext;
      curr[i]=tau+d/sy;
      ao[i]=ao[i]*.978f+d;
      if(v.d<.0001f)continue;
      tau+=.27f*d/sy;
      v.s=.78f*std::exp(-tau)+.17f*std::exp(-.27f*tau)+.05f*std::exp(-.078f*tau);
      v.a=.21f*std::exp(-.46f*ao[i])+.27f*sat((delta*y-.39f)*.94f);
    }
    std::swap(above,curr);
  }
}
// Accumulate diffuse occlusion along three oblique sky-light directions.
void skylight(float dx,float dz,float strength){
  std::vector<float> above(layer),curr(layer);
  int sx=dx<0?-1:1,sz=dz<0?-1:1;
  for(int y=H-2;y>=1;y--){
    for(int z=2;z<N-2;z++)for(int x=1;x<N-3;x++){
      int i=N*z+x;
      auto& v=fog[layer*y+i];
      auto a=&above[i], b=&above[i+N*sz];
      float tau=lerp(lerp(a[0],a[sx],std::abs(dx)),lerp(b[0],b[sx],std::abs(dx)),std::abs(dz));
      float d=v.d*delta*ext;
      curr[i]=tau*.984f+d;
      if(v.d>.0001f) v.a+=strength*std::exp(-.60f*(tau+.57f*d));
    }
    std::swap(above,curr);
  }
}
inline Volume mixVolume(const Volume& a,const Volume& b,float f){
    return {lerp(a.d,b.d,f),lerp(a.s,b.s,f),lerp(a.a,b.a,f)};
}
inline Volume sample(float x,float y,float z){
    int xx=int(x),yy=int(y),zz=int(z);
    float u=x-xx,v=y-yy,w=z-zz;
    auto p=&fog[yy*layer+zz*N+xx];
    auto lower=mixVolume(mixVolume(p[0],p[1],u),mixVolume(p[N],p[N+1],u),w);
    p+=layer;
    auto upper=mixVolume(mixVolume(p[0],p[1],u),mixVolume(p[N],p[N+1],u),w);
    return mixVolume(lower,upper,v);
}
void render(int width){
    const int height=width/12;
    const float step=width>=4096?.017f:.029f;
    std::vector<uint8_t> result(width*height*3);
    parallel(height,[&](int y){
      std::mt19937 rng(y+37);
      for(int x=0;x<width;x++){
        float el=(1-(y+.5f)/height)*PI/6,az=((x+.5f)/width-.5f)*2*PI;
        float slope=std::tan(el);
        float ux=std::sin(az),uz=-std::cos(az);
        float near=std::max(4.7f,.055f/slope),far=std::min(11.86f,(H-2)*delta/slope);
        float trans=1,beam=0,sky=0;
        float dr=step*(float(rng())/4294967296.f);
        for(float t=near+dr;t<=far&&trans>.003f;t+=step){
            float px=t*ux,pz=t*uz,py=t*slope;
            Volume v=sample((12+px)/delta,py/delta,(12+pz)/delta);
            if(v.d<.002f)continue;
            float rough=.68f*sampleNoise(px*18.04f,py*17.6f,pz*18.04f)+.32f*sampleNoise(pz*35.6f,px*35.7f,py*36.0f);
            float d=v.d*std::max(0.f,1.f+rough*3.82f);
            float lift=.11f*sampleNoise(px*13.66f+.2f,py*15.3f,pz*12.7f-.1f)+.065f*sampleNoise(px*37.85f,py*36.5f,pz*32.7f);
            float roughCover=.085f*rough-lift*.68f;
            float farShelf=sstep(9.6f,10.1f,t);
            float weight=trans*(1-std::exp(-d*ext*step*(1-.37f*farShelf)));
            beam+=weight*std::max(0.f,v.s+roughCover-.12f*farShelf);
            sky+=weight*std::max(0.f,v.a+roughCover);
            trans-=weight;
        }
        uint8_t* dst=&result[(x+width*y)*3];
        dst[0]=uint8_t(sat(1-trans)*255+.5f);
        dst[1]=uint8_t(sat(beam)*255+.5f);
        dst[2]=uint8_t(sat(sky)*255+.5f);
      }
    });
    // Light occlusion is a multi-scale process. Add the contrast in the
    // fine direct-light response after accounting for broad diffusion.
    std::vector<uint8_t> broad=result;
    parallel(height,[&](int j){
      for(int i=0;i<width;i++) {
        int p=(j*width+i)*3;
        if(result[p]<12||j<30||j>=height-30)continue;
        float s4=0,s12=0,sb=0,ss=0;
        for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++){
          int a=((j+dy*3)*width+(i+dx*3+width)%width)*3;
          int b=((j+dy*13)*width+(i+dx*13+width)%width)*3;
          s4+=broad[a+1];s12+=broad[b+1];
          sb+=broad[a+2];ss+=broad[b+2];
        }
        float lit=broad[p+1], ambient=broad[p+2];
        result[p+1]=uint8_t(std::clamp(lit+.49f*(lit-s4/9)+.40f*(lit-s12/9),0.f,float(result[p])));
        result[p+2]=uint8_t(std::clamp(ambient+.44f*(ambient-sb/9)+.36f*(ambient-ss/9),0.f,float(result[p])));
      }
    });
    std::fprintf(stdout,"P6\n%d %d\n255\n",width,height);
    std::fwrite(result.data(),1,result.size(),stdout);
}
}
int main(int argc,char** argv){
  int w=argc>1?std::atoi(argv[1]):6144;
  int seed=argc>2?std::atoi(argv[2]):13;
  if(w<768||w>12288||w%12 || seed<0 || seed>100000){
    std::fprintf(stderr,"Choose width 768..12288 divisible by 12, seed 0..100000.\n");
    return 1;
  }
  makeNoise();buildClouds(float(seed));illuminate();
  skylight(-.88f,.39f,.2f);skylight(.15f,-.9f,.17f);skylight(.78f,.71f,.15f);render(w);
}
