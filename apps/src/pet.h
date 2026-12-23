#pragma once
#include "common.h"
namespace momo {
struct Parts {
    float head=99,ear=99,paw=99,body=99,tail=99,t=0;
    int earIndex=0;
    Parts(const Rig& r, Pt p){
        head=r.skull.dist(p);
        for(size_t i=0;i<r.ears.size();i++){
            float e=r.ears[i].dist(p); if(e<ear){ear=e;earIndex=int(i);}
        }
        for(const auto& v:r.paws)paw=min(paw,v.dist(p));
        for(const auto& v:r.trunk)body=min(body,v.dist(p));
        for(size_t i=1;i<r.tail.size();i++){
            Link a=r.tail[i-1],b=r.tail[i];
            Pt d=b.center()-a.center(),q=p-a.center();
            float u=sat(dot(q,d)/max(1.f,dot(d,d)));
            float dist=len(q-d*u)/mix(a.r,b.r,u);
            if(dist<tail){tail=dist;t=(i-1+u)/float(r.tail.size()-1);}
        }
    }
};
inline Zone pick(const Rig& r,int view,Pt p){
    Parts a(r,p);
    if(!r.tail.empty() && !(view==4 && p.y<r.tail[0].y-13) &&
        a.tail<1.14f+.3f*a.t && (a.t>.07f||a.body>.6f))return Zone::Tail;
    if(a.head<.42f && a.ear>.56f)return Zone::Head;
    if(a.ear<1.06f && (a.body>.56f||a.ear<.8f))return Zone::Ear;
    if(a.head<1.10f)return r.nose.y>0 && p.y>r.nose.y+19?Zone::Chin:Zone::Head;
    if(a.paw<1.12f)return Zone::Paw;
    if(view==9 && r.belly.dist(p)<1.18f)return Zone::Belly;
    if(a.tail<1.9f && a.t>.28f&&a.body>.86f)return Zone::Tail;
    if(!view && p.x>r.box.r-.105f*r.box.width() && p.y>r.box.cy())return Zone::Tail;
    return Zone::Back;
}
struct RigDriver {
    float amp=0,tail=0,arch=0,paw=0,chin=0,blink=0,rest=0,breath=0;
    float speed=0,roll=0,turn=0,bow=0;
    float wave=0,ears[2]={},phase=0;
    double last=0,touched=-60,stimulus=-60,earAt=-60,nearAt=-60,nextEar=5,start=0;
    Pt contact{},look{},goal{};
    Zone zone=Zone::None;
    int side=0;
    bool down=false;
    void touch(const Rig& r,Zone z,Pt p,double now,bool initial){
        const double dt=clamp(now-stimulus,.001,.15);
        if(!initial)speed=max(speed,sat(len(p-contact)/float(1900*dt)));
        if(initial||(z==Zone::Ear && (zone!=z||now-earAt>.66))){
            side=p.x>r.skull.x;earAt=now;
        }
        zone=z;contact=p;stimulus=touched=now;down=true;
    }
    void release(double now){if(down)touched=now;down=false;}
    void attend(const Rig& r,Pt p,double now){
        goal={clamp((p.x-r.skull.x)/440.f,-1.f,1.f),clamp((p.y-r.skull.y)/387.f,-1.f,1.f)};
        nearAt=now;
    }
    void advance(int animal,int view,const Rig& r,double now) {
        const float dt=last>0?clamp(float(now-last),.001f,.2f):.033f;
        last=now;
        float elapsed=float(now-start);
        bool sleeping=(!view&&!down&&now-std::max({touched,nearAt,start})>48.);
        auto follow=[dt](float& val,float target,float rate){val+= (target-val)*(1.f-expf(-rate*dt));};
        follow(amp,down?1.f:0.f,down?13.f:4.4f);
        follow(tail,down?(zone==Zone::Tail?1.f:animal==2?.60f:.15f):0.f,5.f);
        follow(arch,down && (zone==Zone::Back||zone==Zone::Belly)?1.f:0.f,6.5f);
        follow(chin,down&&zone==Zone::Chin?1.f:0.f,8);
        follow(paw,down && (zone==Zone::Paw||zone==Zone::Belly)?1.f:0.f,8.f);
        follow(speed,0,5.f);
        follow(rest,sleeping?1.f:0.f,sleeping?1.55f:8.f);
        if(now-nearAt>1.25)goal={};
        follow(look.x,goal.x,5.6f);follow(look.y,goal.y,5.6f);
        float turnX=clamp((contact.x-r.skull.x)/(1.6f*r.skull.rx),-1.f,1.f);
        float turnY=clamp((contact.y-r.skull.y)/(1.5f*r.skull.ry),-1.f,1.f);
        bool petHead=zone==Zone::Head||zone==Zone::Ear||zone==Zone::Chin;
        float intensity=amp*(petHead?1.f:.38f);
        const float pace=animal==2?3.15f:animal==4?3.65f:1.94f;
        phase=fmodf(phase+dt*(pace+.28f*amp-.44f*rest),2*pi);
        wave=fmodf(wave+dt*(animal==2?7.5f:3.8f)*(1.f+.52f*tail),2*pi);
        breath=sinf(phase)+.10f*sinf(phase*2+.67f);
        float nuzzle=sinf(float(fmod(now,65.))*4.1f);
        follow(roll,.017f*look.x + intensity*(.078f*turnX+.026f*nuzzle),7.6f);
        follow(turn,.046f*look.x+intensity*.096f*turnX,8.3f);
        follow(bow,.022f*look.y+intensity*(.059f*turnY-.046f)-.083f*chin+.071f*rest,8.f);
        if(now>=nextEar){
            side=1-side;earAt=now;nextEar=now+5.4+2.7*(1.+sin(now*6.85));
        }
        const float tau=float(now-earAt);
        const float flick=tau>=0&&tau<.54f?sinf(13.7f*tau)*expf(-3.f*tau):0;
        for(int i=0;i<2;i++)ears[i]=.039f*intensity+(side==i?.24f:0.f)*flick;
        const float beat=fmodf(elapsed+1.51f,5.34f);
        float close=beat<.36f?ease(.0f,.118f,beat)*ease(.355f,.166f,beat):0.f;
        if(!view){
            float happy=ease(.18f,.82f,amp)*(zone==Zone::Tail?.6f:1.f);
            close=max({close,happy,rest});
        }
        follow(blink,close,close>blink?24.f:13.0f);
    }
};
struct Transform {
    float scale=1,dx=0,dy=0;
    Pt toPixel(Pt p)const{return {dx+p.x*scale,dy+p.y*scale};}
    Pt toRig(Pt p)const{return {(p.x-dx)/scale,(p.y-dy)/scale};}
};
struct Vertex {
    Pt pos;
    float z,head,ear,chest,paw,tail,t,muzzle;
    int side;
};
struct ScreenPoint {float x,y,u,v;};
struct Pet {
    int id=-1,key=0,view=0,nx=0,ny=0;
    Texture color,closed;
    Transform placement;
    vector<Vertex> mesh;
    vector<ScreenPoint> points;
    RigDriver d;
    const Rig& rig()const{return rigs[id];}
    void load(const System& sys,int which,float width,float floor,float pixelScale,double now){
        id=which;key=id/10;view=id%10;
        const auto& r=rig();auto b=r.box;
        float zoom=min(302.f*pixelScale/b.width(),197.f*pixelScale/b.height());
        placement={zoom,width*.5f-zoom*b.cx(),floor-zoom*b.b};
        color.read(sys,1000+id,1100+id);
        if(!view)closed.read(sys,1200+key);
        else closed=Texture{};
        while(color.w>1672.f*zoom*1.85f && color.w>=512){
            color.down(); if(!view)closed.down();
        }
        d=RigDriver{}; d.start=now;d.nextEar=now+3;d.contact=r.skull.center();
        buildMesh();
    }
    void buildMesh(bool full=false){
        mesh.clear();
        const auto& r=rig();
        const auto b=r.box;
        const float x0=full?0:max(0.f,b.l-37),x1=full?1672:min(1672.f,b.r+37);
        const float y0=full?0:max(0.f,b.t-37),y1=full?941:min(941.f,b.b+37);
        nx=int(ceil((x1-x0)/17.f))+1; ny=int(ceil((y1-y0)/17.f))+1;
        mesh.reserve(nx*ny);points.resize(nx*ny);
        const auto dome=[](float v){return sqrtf(max(0.f,1-.77f*v*v));};
        for(int y=0;y<ny;y++)for(int x=0;x<nx;x++){
            Pt p{mix(x0,x1,float(x)/(nx-1)),mix(y0,y1,float(y)/(ny-1))};
            if(full&&(x==0||y==0||x==nx-1||y==ny-1)){mesh.push_back({p,31});continue;}
            Parts a(r,p);
            bool hanging=key==2||key==4;
            const float head=ease(1.56f,.88f,min(a.head,a.ear));
            const float ear=ease(1.36f,.78f,a.ear)*ease(0.f,1.f,hanging?
                (p.y-r.skull.y+62)/150.f:(r.skull.y-p.y)/137.f);
            const float paw=ease(1.34f,.65f,a.paw);
            float tail=ease(1.86f,.83f,a.tail);
            float link=a.t;
            if(!view) {
                link=ease(b.r-.25f*b.width(),b.r,p.x);
                tail=link*ease(r.skull.y,r.skull.y+130,p.y);
            }
            const float body=ease(1.46f,.90f,a.body)*(1-head)*(1-paw)*(1-tail);
            float muzzle=ease(1.f,.15f,len(p-r.nose)/92.f);
            float nose=44.f*muzzle;
            float z=mix(99.f*dome(a.body)+35.f*dome(a.paw),135.f*dome(a.head)+nose,head);
            z=mix(z,39.f+42.f*dome(a.tail),tail);
            mesh.push_back({p,z,head,ear,body,paw,tail,link,muzzle,p.x>r.skull.x?1:0});
        }
    }
    void project(){
        const auto& r=rig();
        float yawS=sinf(d.turn),yawC=cosf(d.turn),pitchS=sinf(d.bow),pitchC=cosf(d.bow);
        float rollS=sinf(d.roll),rollC=cosf(d.roll);
        float waveS=sinf(d.wave),waveC=cosf(d.wave);
        constexpr float lens=2150.f;
        float tip=(key==4?21.f:view==0?13.f:47.f)*d.tail;
        float bounce=8.5f*d.paw*waveS;
        Pt pivot=r.skull.center();
        float ux=color.w/1672.f,vy=color.h/941.f;
        float wag=(key==2?4.2f:1.8f)+tip;
        for(size_t i=0;i<mesh.size();i++){
            const Vertex& v=mesh[i];
            const float side=v.side?1.f:-1.f;
            float z=v.z-31.f,base=1.f-z/lens;
            Pt rest=(v.pos-pivot)*base;
            float x=rest.x,y=rest.y;
            if(v.head>.0001f){
                if(v.ear>0) {
                    float a=d.ears[v.side]*v.ear*side;
                    float hingeX=r.skull.rx*.68f*side,hingeY=(key==2||key==4)?-20.f:-.54f*r.skull.ry;
                    float s=sinf(a),c=cosf(a),ox=x-hingeX,oy=y-hingeY;
                    x=hingeX+ox*c-oy*s; y=hingeY+ox*s+oy*c; z+=v.ear*a*35.f;
                }
                float ox=x,oy=y;
                x=ox*yawC+z*yawS;z=-ox*yawS+z*yawC;
                y=oy*pitchC+z*pitchS;z=-oy*pitchS+z*pitchC;
                ox=x;oy=y;
                x=ox*rollC-oy*rollS+44.f*d.turn;
                y=ox*rollS+oy*rollC+12.f*d.rest-8.f*d.amp-7.f*d.chin;
                x=mix(rest.x,x,v.head);y=mix(rest.y,y,v.head);z=mix(v.z-31.f,z,v.head);
            }
            const float expansion=d.breath*v.chest;
            y-=6.1f*expansion+2.35f*d.breath*v.head+12.5f*d.arch*v.chest;
            x+=3.7f*expansion*side;z+=expansion*14.f+d.arch*v.chest*26.f;
            if(v.tail>.001f){
                // A wave travels out from the fixed root along the measured tail joints.
                float s=sinf(2.32f*v.t),c=cosf(2.32f*v.t);
                float mag=v.tail*v.t*(.31f+.69f*v.t)*wag;
                float w=(waveS*c-waveC*s)*mag,t=(waveC*c+waveS*s)*mag;
                y+=w; x+=.27f*t; z+=.79f*t;
            }
            if(d.amp>.002f) {
                float pressure=d.amp*ease(90.f,4.f,len(v.pos-d.contact));
                y+=6.f*pressure;z-=12.f*pressure;
            }
            y+=v.paw*bounce*side+v.muzzle*d.amp*waveC*2.0f;
            float f=1.f/(1.f-z/lens);
            Pt pixel=placement.toPixel({pivot.x+x*f,pivot.y+y*f});
            points[i]={pixel.x,pixel.y,v.pos.x*ux-.5f,v.pos.y*vy-.5f};
        }
    }
    Pixel eyes(Pixel pix,float u,float v)const{
        const Rig& r=rig();
        Pt q{(u+.5f)*1672.f/color.w,(v+.5f)*941.f/color.h};
        if(fabsf(q.y-r.eyes[0].y)>88.f)return pix;
        int side=q.x>r.skull.x?1:0;
        auto p=q-r.eyes[side];const auto l=r.lid;
        if(fabsf(p.x)>l.w+56)return pix;
        float eyeD=sq(p.x/(l.w*.88f))+sq(p.y/(l.h*.82f));
        if(eyeD<1.f&&d.blink<.99f){
            float falloff=1.f-ease(.08f,1.f,eyeD);
            pix=color.sample(u-d.look.x*falloff*(color.w/323.f),v-d.look.y*falloff*(color.h/270.f));
        }
        if(d.blink<.005f)return pix;
        float radius=sqrtf(sq(p.x/(l.w+40.f))+sq(p.y/(l.h+32.f)));
        if(radius>1.16f)return pix;
        float y=p.y-l.seam-p.x*l.slope*(side?-1.f:1.f);
        float arc=sqrtf(max(0.f,1.f-sq(p.x/(l.w*1.21f))));
        float top=-(1-d.blink)*(l.h+l.seam)*(arc+.15f), bottom=(1-d.blink)*(l.h-l.seam+3)*(arc+.12f);
        float amount=ease(1.16f,.64f,radius)*ease(0,.42f,d.blink)*
            max(ease(-1.8f,1.3f,max(top-y,y-bottom)),ease(.94f,1.f,d.blink));
        if(amount<.001f)return pix;
        float shift=(y<0?top:bottom)*ease(1.02f,.31f,radius);
        Pixel cover=closed.sample(u,v-shift*closed.h/941.f);
        return lerpColor(pix,premul(cover,pix>>24),unsigned(256*amount));
    }
    static ScreenPoint cut(const ScreenPoint& a,const ScreenPoint& b,int y) {
        float t=(y-a.y)/(b.y-a.y);
        return {mix(a.x,b.x,t),float(y),mix(a.u,b.u,t),mix(a.v,b.v,t)};
    }
    void triangle(Surface& screen,ScreenPoint a,ScreenPoint b,ScreenPoint c)const{
        if(a.y>b.y)std::swap(a,b);if(a.y>c.y)std::swap(a,c);if(b.y>c.y)std::swap(b,c);
        const int to=min(screen.h,int(ceilf(c.y)));
        for(int y=max(0,int(ceilf(a.y)));y<to;y++){
            auto l=cut(a,c,y),r=y<b.y?cut(a,b,y):cut(b,c,y);
            if(l.x>r.x)std::swap(l,r);
            int from=max(0,int(ceilf(l.x))),end=min(screen.w,int(ceilf(r.x)));
            if(from>=end)continue;
            float in=1.f/(r.x-l.x);
            float du=(r.u-l.u)*in,dv=(r.v-l.v)*in;
            float u=l.u+(from-l.x)*du,v=l.v+(from-l.x)*dv;
            Pixel* dest=&screen.at(from,y);
            for(int x=from;x<end;x++,u+=du,v+=dv,dest++){
                Pixel p=color.sample(u,v);
                if((p>>24)<8)continue;
                if(!view)p=eyes(p,u,v);
                *dest=p;
            }
        }
    }
    void draw(Surface& screen) {
        project();
        for(int j=1;j<ny;j++)for(int i=1;i<nx;i++){
            auto* p=&points[j*nx+i];
            triangle(screen,p[-nx-1],p[-nx],*p);
            triangle(screen,p[-nx-1],*p,p[-1]);
        }
    }
};
} // namespace momo
