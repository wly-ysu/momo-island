#pragma once
#include "pet.h"
namespace momo {
enum Action:int {
    Nil=0, Switch=1, Rotate, LookDown, Flip, Sound, More,
    Pin=10, Hide, Exit, ResetPos, Restore, Tips, Return, TinyHearts,
    Pick=30, Pose=50, Resize=70, Volume=80
};
constexpr float sizes[]={.57f,.76f,1.f,1.32f,1.66f};
constexpr int levels[]={16,32,55,82};
struct Options {
    int animal=0,view=0,size=2,volume=1;
    bool muted=false,pinned=true,hearts=true;
    int x=0,y=0;bool hasPosition=false;
    int index()const{return 10*animal+view;}
    int loudness()const{return muted?0:levels[volume];}
};
struct Layout {
    float dpi=1,scale=1,cx=171,foot=343;
    int width=342,height=357;
    static constexpr float parts[]={-161,-82,-24,32,88,124,161};
    void set(float dp,int size) {
        dpi=dp;scale=dp*sizes[size];
        width=iround(max(344.f*dp,340.f*scale));
        cx=.5f*width/dp;
        foot=iround(146.f*dp+197.f*scale);
        height=iround(foot+max(13.f*dp,16.f*scale));
    }
    Rect tool()const{return {cx-161,90,cx+161,131};}
    Rect button(int action)const{return {cx+parts[action-1],90,cx+parts[action],131};}
    Rect picker()const{return {cx-158,7,cx+158,82};}
    Rect choice(int k)const{float x=cx-152.5f+61*k;return {x,8,x+61,81};}
    int hit(Pt px,bool visible,bool choosing)const {
        if(!visible)return Nil;
        auto p=px*(1.f/dpi);
        if(choosing && picker().has(p)) for(int k=0;k<5;k++)if(choice(k).has(p))return Pick+k;
        if(tool().has(p)) for(int i=Switch;i<=More;i++)if(button(i).has(p))return i;
        return Nil;
    }
};
struct Ink {
    Gdiplus::Bitmap image;
    Gdiplus::Graphics g;
    Gdiplus::FontFamily family;
    Gdiplus::StringFormat centered;
    float visibility=1;
    static constexpr unsigned dark=0x493023,accent=0xd95720,paper=0xfffbf2;
    Ink(Surface& s,float dpi):image(s.w,s.h,4*s.w,PixelFormat32bppPARGB,reinterpret_cast<BYTE*>(s.data)),g(&image),family(L"Microsoft YaHei UI"){
        g.SetPageUnit(Gdiplus::UnitPixel);g.ScaleTransform(dpi,dpi);
        g.SetSmoothingMode(Gdiplus::SmoothingModeAntiAlias);
        g.SetPixelOffsetMode(Gdiplus::PixelOffsetModeHighQuality);
        g.SetTextRenderingHint(Gdiplus::TextRenderingHintAntiAliasGridFit);
        centered.SetAlignment(Gdiplus::StringAlignmentCenter);centered.SetLineAlignment(Gdiplus::StringAlignmentCenter);
        centered.SetFormatFlags(Gdiplus::StringFormatFlagsNoWrap|Gdiplus::StringFormatFlagsNoClip);
    }
    Gdiplus::Color color(unsigned rgb,int a=255)const{return Gdiplus::Color((static_cast<unsigned>(iround(visibility*a))<<24)|rgb);}
    void text(const wchar_t* str,float x,float y,float size,unsigned rgb,bool bold=false,int a=255) {
        Gdiplus::Font font(family.IsAvailable()?&family:Gdiplus::FontFamily::GenericSansSerif(),size,bold?Gdiplus::FontStyleBold:Gdiplus::FontStyleRegular,Gdiplus::UnitPixel);
        Gdiplus::SolidBrush brush(color(rgb,a));g.DrawString(str,-1,&font,Gdiplus::PointF(x,y),&centered,&brush);
    }
    void round(Rect r,float rad,unsigned rgb,int alpha=255,unsigned stroke=0,int lineA=0){
        using namespace Gdiplus;
        float d=min(rad*2,min(r.width(),r.height()));
        GraphicsPath shape;
        shape.AddArc(r.l,r.t,d,d,180,90);shape.AddArc(r.r-d,r.t,d,d,270,90);
        shape.AddArc(r.r-d,r.b-d,d,d,0,90);shape.AddArc(r.l,r.b-d,d,d,90,90);
        shape.CloseFigure();SolidBrush b(color(rgb,alpha));g.FillPath(&b,&shape);
        if(lineA){Pen p(color(stroke,lineA),1.f);g.DrawPath(&p,&shape);}
    }
    void panel(Rect r,float rad) {
        for(float i=5;i>=1;i--)round({r.l-i,r.t-i+2,r.r+i,r.b+i+2},rad+i,0x36200f,5+int(2*(5-i)));
        round(r,rad,paper,255,0xc19c75,158);
    }
    void dot(float x,float y,float rx,float ry,unsigned rgb,int alpha=255){
        Gdiplus::SolidBrush b(color(rgb,alpha));g.FillEllipse(&b,x-rx,y-ry,rx*2,ry*2);
    }
    void line(float x,float y,float xx,float yy,unsigned rgb,float width=1.65f,int alpha=255){
        Gdiplus::Pen p(color(rgb,alpha),width);p.SetLineCap(Gdiplus::LineCapRound,Gdiplus::LineCapRound,Gdiplus::DashCapRound);
        g.DrawLine(&p,x,y,xx,yy);
    }
    void arc(float x,float y,float radius,float start,float angle,unsigned rgb,float thick=1.6f){
        Gdiplus::Pen p(color(rgb),thick);p.SetLineCap(Gdiplus::LineCapRound,Gdiplus::LineCapRound,Gdiplus::DashCapRound);
        g.DrawArc(&p,x-radius,y-radius,2*radius,2*radius,start,angle);
    }
    void paw(float x,float y,unsigned c) {
        dot(x,y+2.4f,4.4f,3.25f,c);dot(x-2.47f,y+3.74f,2.85f,2.56f,c);dot(x+2.47f,y+3.74f,2.85f,2.56f,c);
        dot(x-6,y-.95f,1.66f,2.35f,c);dot(x-2.25f,y-4.53f,1.85f,2.59f,c);
        dot(x+2.25f,y-4.53f,1.85f,2.59f,c);dot(x+6,y-.95f,1.66f,2.35f,c);
    }
    void sound(float x,float y,bool mute,unsigned c){
        using namespace Gdiplus;
        PointF points[]={{x-8,y-2.5f},{x-5,y-2.5f},{x-.6f,y-6.3f},{x-.6f,y+6.3f},{x-5,y+2.5f},{x-8,y+2.5f}};
        Pen p(color(c),1.6f);p.SetLineJoin(LineJoinRound);g.DrawPolygon(&p,points,6);
        if(mute){
            line(x+3.6f,y-2.3f,x+8.2f,y+2.3f,c);line(x+3.6f,y+2.3f,x+8.2f,y-2.3f,c);
        }else {arc(x,y,4.f,-41.f,82.f,c);arc(x-.25f,y,8,-43,86,c);}
    }
    void heart(float x,float y,float r,unsigned c,int opacity){
        using namespace Gdiplus;
        GraphicsPath h;h.AddBezier(x,y+r,x-2.1f*r,y-.41f*r,x-.69f*r,y-1.59f*r,x,y-.69f*r);
        h.AddBezier(x,y-.69f*r,x+.69f*r,y-1.59f*r,x+2.1f*r,y-.41f*r,x,y+r);h.CloseFigure();
        Pen p(color(0xfff8e7,opacity),2.1f);g.DrawPath(&p,&h);SolidBrush b(color(c,opacity));g.FillPath(&b,&h);
    }
};
struct Avatar {
    int size=0;vector<Pixel> pic;
    void load(const System& sys,int k) {
        Texture s;s.read(sys,1000+10*k);size=104;pic.resize(size*size);
        const auto& head=rigs[10*k].skull;
        float border=head.rx*1.24f;
        for(int y=0;y<size;y++)for(int x=0;x<size;x++){
            Pt n{(x+.5f)*2/size-1,(y+.5f)*2/size-1};
            Pt p={head.x+n.x*border,head.y-head.ry*.12f+n.y*border};
            pic[y*size+x]=premul(s.sample(p.x*s.w/1672.f,p.y*s.h/941.f),iround(255*ease(1.f,.966f,len(n))));
        }
    }
    void draw(Ink& ink,float x,float y,float opacity){
        using namespace Gdiplus;
        Bitmap photo(size,size,size*4,PixelFormat32bppPARGB,reinterpret_cast<BYTE*>(pic.data()));
        ImageAttributes attr;ColorMatrix cm{};for(int i=0;i<5;i++)cm.m[i][i]=i==3?opacity:1.f;
        attr.SetColorMatrix(&cm);ink.g.SetInterpolationMode(InterpolationModeHighQualityBicubic);
        ink.g.DrawImage(&photo,RectF(x-19,y-19,38,38),0.f,0.f,float(size),float(size),UnitPixel,&attr);
    }
};
struct Heart{Pt origin;double start;int kind;};
struct Controls {
    Layout m;
    bool choosing=false;
    int hover=0,pressed=0;
    float visible=0;
    double until=-1,noteUntil=-1,heartDue=0,last=0,hoverAt=0;
    wstring note;
    vector<Heart> hearts;
    Avatar pics[5];
    void awake(double now,float seconds=1.45f){until=max(until,now+seconds);}
    void inform(wstring message,double now,float seconds=1.7f){
        note=std::move(message);noteUntil=now+seconds;
    }
    void clear(){
        choosing=false;hover=pressed=Nil;hearts.clear();noteUntil=-1;heartDue=0;
    }
    int hit(Pt px)const{return m.hit(px,visible>.15f,choosing);}
    void updateHover(Pt p,double now){
        int index=hit(p);if(index!=hover){hover=index;hoverAt=now;}
        awake(now,choosing?2.75f:1.38f);
    }
    void pulse(Pt p,double now){
        if(now<heartDue)return;
        int nr=int(fmod(now*7.36,3.));
        hearts.push_back({p,now,nr});heartDue=now+.40;
    }
    void tick(double now,bool down,bool dragging) {
        if(now>=until && !pressed){choosing=false;hover=Nil;}
        hearts.erase(std::remove_if(hearts.begin(),hearts.end(),[now](auto& h){return now-h.start>=.94;}),hearts.end());
        float dt=clamp(float(now-last),.001f,.2f);last=now;
        bool show=(now<until||pressed) && !down && !dragging;
        visible=sat(visible+(show?dt*9.f:-dt*7.5f));
    }
    void bar(Ink& b,const Options& o){
        auto r=m.tool();b.panel(r,22);
        for(int j=Switch;j<=More;j++){
            auto f=m.button(j);float x=f.cx(),y=f.cy();
            bool active=(j==Switch && choosing)||(j==LookDown&&o.view==8)||(j==Flip&&o.view==9)||(j==Sound&&o.muted);
            const bool lit=hover==j||active;
            unsigned c=lit?0xba4917:Ink::dark;
            if(j==Switch||lit){
                float pad=j==Switch?5.f:2.f;
                b.round({f.l+pad,f.t+5,f.r-(j==More?5.f:pad),f.b-5},16,pressed==j?0xf7c998:lit?0xffdfbc:0xffead2);
            }
            if(pressed==j)y+=1;
            switch(j){
            case Switch:
                b.paw(x-20,y,0xe6752e);b.text(petName[o.animal],x+4,y-.6f,13,c,true);
                b.line(x+20,y-1,x+23,y+2,c,1.4f);b.line(x+23,y+2,x+26,y-1,c,1.4f);break;
            case Rotate:
                b.arc(x-14,y,6.1f,-54,279,c);
                b.line(x-10.4f,y-5,x-10.4f,y-8.8f,c,1.5f);b.line(x-10.4f,y-5,x-14.3f,y-5.3f,c,1.5f);
                b.text(L"转身",x+9,y-.45f,13,c);break;
            case LookDown:
                b.arc(x-15,y+3,6.2f,184,172,c,1.7f);
                b.line(x-19,y-7,x-12,y-7,c,1.55f);b.line(x-19,y+6,x-11,y+6,c,1.45f);
                b.text(o.view==8?L"正面":L"摸背",x+8,y-.45f,13,c);break;
            case Flip:
                b.arc(x-14.5f,y,6.3f,8,164,c,1.8f);b.dot(x-14.5f,y-.7f,1.4f,1.4f,c);
                b.line(x-18.3f,y-3.6f,x-20.2f,y-6.4f,c);b.line(x-10.7f,y-3.6f,x-8.8f,y-6.4f,c);
                b.text(o.view==9?L"趴下":L"翻身",x+9,y-.45f,13,c);break;
            case Sound:b.sound(x,y,o.muted,c);break;
            case More:for(int a=-1;a<=1;a++)b.dot(x-2+6*a,y,1.65f,1.65f,c);break;
            }
        }
    }
    void choose(const System& sys,Ink& b,const Options& o){
        b.panel(m.picker(),21);
        for(int k=0;k<5;k++){
            Rect f=m.choice(k);float x=f.cx(),y=f.t+26;
            if(k+Pick==hover)b.round({f.l+2,f.t+3,f.r-2,f.b-3},17,0xffedd7);
            if(k==o.animal){b.dot(x,y,22.2f,22.2f,0xf08437);b.dot(x,y,20.2f,20.2f,0xfffdf6);}
            if(!pics[k].size)pics[k].load(sys,k);pics[k].draw(b,x,y,b.visibility);
            b.text(petName[k],x,y+30,12,k==o.animal?Ink::accent:Ink::dark,k==o.animal);
        }
    }
    void label(Ink& b,const wchar_t* str,float y,bool happy=false)const{
        float hw=18+6.8f*float(wcslen(str))+(happy?9:0);
        b.panel({m.cx-hw,y-16,m.cx+hw,y+16},16);
        if(happy)b.heart(m.cx-hw+18,y,6,0xf88159,255);
        b.text(str,m.cx+(happy?8:0),y-.4f,13,Ink::dark,true);
    }
    void draw(const System& sys,Surface& s,const Options& o,const Pet& pet,double now,bool dragging=false){
        bool touch=pet.d.down;
        if(visible==0.f && !touch && hearts.empty()&&now>=noteUntil)return;
        Ink b(s,m.dpi);
        if(visible>0){
            b.visibility=visible;bar(b,o);if(choosing)choose(sys,b,o);
        }
        b.visibility=1;
        if(!dragging && !choosing){
            if(touch && visible<.2f){
                float y=pet.placement.toPixel({0,pet.rig().box.t}).y/m.dpi-29.f;
                label(b,reaction(pet.d.zone,pet.key),y,true);
            }else if(!touch && now<noteUntil){
                b.visibility=ease(.0f,.18f,float(noteUntil-now));label(b,note.c_str(),visible>.15f?61:109);
            }else if(!touch&&visible>.9f&&hover&&now-hoverAt>.55){
                if(hover==Switch)label(b,L"换一只小动物",61);
                if(hover==Sound)label(b,o.muted?L"打开声音":L"静音",61);
                if(hover==More)label(b,L"大小、置顶和退出",61);
            }
        }
        b.visibility=1;
        for(auto h:hearts){
            float age=float(now-h.start)/.94f;
            float x=h.origin.x/m.dpi+13.f*sinf(4.1f*age+h.kind*2.09f);
            float y=h.origin.y/m.dpi-16-56*age;
            float p=ease(0,.16f,age)*ease(1,.49f,age);
            b.heart(clamp(x,15.f,2*m.cx-15),max(14.f,y),p*(6.9f+1.3f*h.kind),h.kind==1?0xff9a52:0xf46a57,iround(226*p));
        }
    }
};
}
