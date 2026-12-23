#define MOMO_TEST_SILENT_OUTPUT
#include "window.h"
#include "qa-image.h"
using namespace momo;
int failures=0;
static void expect(bool good,const std::string& test,int id=-1){
    if(!good){printf("FAILED %s [%d]\n",test.c_str(),id);failures++;}
}
static LPARAM place(Pt p){return MAKELPARAM(iround(p.x),iround(p.y));}
static void send(App& a,UINT msg,Pt p,WPARAM wp=0){SendMessageW(a.hwnd,msg,wp,place(p));}
static Pt middle(Rect r){return {r.cx(),r.cy()};}
static void click(App& a,Pt p){send(a,WM_MOUSEMOVE,p);send(a,WM_LBUTTONDOWN,p,MK_LBUTTON);send(a,WM_LBUTTONUP,p);}
static void tool(App& a,int cmd){
    const Layout& m=a.ui.m;
    a.ui.awake(clockSec(),2);a.ui.visible=1;a.draw(clockSec());
    Pt p=middle(cmd>=Pick?m.choice(cmd-Pick):m.button(cmd))*m.dpi;click(a,p);
}
static void testSettings(){
    Options all;all.x=-1204;all.y=451;all.hasPosition=true;all.volume=2;all.muted=true;all.pinned=false;all.animal=4;all.view=9;all.size=3;all.hearts=false;
    auto stored=encodeSettings(all);auto o=decodeSettings(stored);
    expect(o.x==-1204&&o.y==451&&o.volume==2&&o.muted&&o.hasPosition&&!o.pinned&&o.animal==4&&o.view==9&&o.size==3&&!o.hearts,"persistence");
    stored.animal=999;expect(decodeSettings(stored).index()==0,"invalid preference fallback");
    stored.animal=0;stored.x=INT_MIN;expect(!decodeSettings(stored).hasPosition,"off-screen preference guard");
    MonitorArea left{{-1920,-120,0,920},1.f};
    Layout l;l.set(1,4);o.x=-9903;o.y=6789;
    POINT p=left.position(l,o);
    expect(p.x==-1920&&p.y==920-l.height,"clamp to secondary work area");
    MonitorArea right{{0,0,1366,728},1.f};p=right.position(l,o);
    expect(p.x==0&&p.y==728-l.height,"migration from removed screen");
    printf("Checked preferences, corrupt values, secondary display, clamping\n");
}
static void testAudio(){
    Voice v;
    for(int k=0;k<5;k++){
        v.select(k);
        vector<int16_t> data(24000*21);
        v.synth(data.data(),int(data.size()),.42f,.0f);
        double sum=0;int hi=0;
        for(short s:data){hi=max(hi,abs(int(s)));sum+=(double)s*s;}
        double rms=sqrt(sum/data.size())/32768.;
        expect(rms>.004&&rms<.25&&hi<32767,"nonzero looped sound without clipping",k);
        v.synth(data.data(),24000,.0f,0.f);
        expect(std::all_of(data.begin()+22000,data.begin()+24000,[](auto x){return x==0;}),"silent decay",k);
        printf("Pet %d voice rms %.3f max %d\n",k,rms,hi);
    }
    // Exercise the same WinMM path with an inaudible stream. Never change the PC volume.
    Pet p;p.key=0;p.d.down=true;
    const bool opened=v.pump(p,0,1);expect(opened&&!v.active(),"mute bypasses device");
    WAVEFORMATEX fmt{WAVE_FORMAT_PCM,1,24000,48000,2,16,0};
    auto query=waveOutOpen(nullptr,WAVE_MAPPER,&fmt,0,0,WAVE_FORMAT_QUERY);
    printf("Windows PCM device format query %u (0=available)\n",unsigned(query));
    if(query==MMSYSERR_NOERROR) {
        expect(v.pump(p,32,2)&&v.active(),"open WinMM silent testing stream");
        for(int i=0;i<6;i++){Sleep(15);expect(v.pump(p,32,2+i*.02),"queue WinMM samples");}
        p.d.down=false;
        for(int i=0;i<75&&v.active();i++){Sleep(12);v.pump(p,32,2.2+i*.015);}
        expect(!v.active(),"release Windows audio on idle");
    }
}
static void testScale(const System& sys) {
    Layout m; Surface s;Pet pet;
    for(float dpi:{1.f,1.25f,1.5f,2.f})for(int size=0;size<5;size++){
        m.set(dpi,size);s.resize(m.width,m.height);
        for(int n=1;n<=More;n++)expect(m.hit(middle(m.button(n))*dpi,true,false)==n,"toolbar scaling",n);
        for(int k=0;k<5;k++)expect(m.hit(middle(m.choice(k))*dpi,true,true)==k+Pick,"picker scaling",k);
        for(int i:{0,8,9,13,19,20,25,36,42,49}){
            s.clear();pet.load(sys,i,s.w,m.foot,m.scale,0);pet.draw(s);
            int leaks=0;for(int x=0;x<s.w;x++){
                if(s.alpha(x,0)>32||s.alpha(x,s.h-1)>32)leaks++;
            }
            for(int y=0;y<s.h;y++){
                if(s.alpha(0,y)>32||s.alpha(s.w-1,y)>32)leaks++;
            }
            expect(leaks==0,"no frame-edge clipping",i);
            auto p=pet.placement.toPixel(pet.rig().skull.center());
            expect(s.alpha(iround(p.x),iround(p.y))>=190,"visible scaled face",i);
        }
    }
    printf("Checked 200 zoom and DPI combinations, toolbar and picker targets\n");
}
static void testWindow(const System& sys){
    App a(sys,true);a.begin();
    expect(!IsWindowVisible(a.hwnd)&&!a.hasTray,"test is hidden");
    expect((GetWindowLongPtrW(a.hwnd,GWL_EXSTYLE)&(WS_EX_LAYERED|WS_EX_TOOLWINDOW|WS_EX_TOPMOST))==(WS_EX_LAYERED|WS_EX_TOOLWINDOW|WS_EX_TOPMOST),"window style");
    expect(a.at({1,1})==Zone::None&&a.frame.alpha(0,0)==0,"transparent corner");
    const int initialX=a.pos.x,initialY=a.pos.y;
    a.ui.until=0;a.tracking=true;a.ui.hover=Switch;
    a.draw(clockSec());expect(a.ui.until>clockSec(),"stationary toolbar hover remains accessible");
    a.tracking=false;a.ui.hover=Nil;
    int gestures=0, zones=0, width=a.frame.w;
    for(int k=0;k<5;k++){
        tool(a,Switch);expect(a.ui.choosing,"picker toggle",k);
        tool(a,Pick+k);expect(!a.ui.choosing&&a.opts.animal==k&&a.opts.view==0,"switch by photo",k);
        for(int i=0;i<10;i++){
            if(i)tool(a,i==8?LookDown:i==9?Flip:Rotate);
            int id=10*k+i;
            expect(a.opts.index()==id && a.pet.id==id,"toolbar chose pose",id);
            auto& r=a.pet.rig();
            auto stroke=[&](Pt rp,Zone z){
                Pt v=a.pet.placement.toPixel(rp);
                auto actual=a.at(v);
                if(actual!=z)printf("   point %.1f %.1f actual %d expected %d\n",rp.x,rp.y,int(actual),int(z));
                expect(actual==z,"contact zone",id);zones++;
                send(a,WM_LBUTTONDOWN,v,MK_LBUTTON);
                expect(a.gesture==Gesture::Pet&&a.pet.d.down,"pet pressed",id);
                send(a,WM_MOUSEMOVE,{v.x+3,v.y-1},MK_LBUTTON);
                send(a,WM_MOUSEMOVE,{-22,-31},MK_LBUTTON);
                expect(!a.pet.d.down&&a.gesture==Gesture::Pet,"mouseleave during capture",id);
                send(a,WM_MOUSEMOVE,v,MK_LBUTTON);
                expect(a.pet.d.down,"re-entry after captured drag",id);
                auto overTool=middle(a.ui.m.button(i==9?Rotate:Flip))*a.ui.m.dpi;
                send(a,WM_MOUSEMOVE,overTool,MK_LBUTTON);send(a,WM_LBUTTONUP,overTool);
                expect(a.gesture==Gesture::None&&!a.pet.d.down&&a.opts.index()==id,"release over toolbar never rotates",id);
                expect(a.pos.x==initialX&&a.pos.y==initialY,"petting never moves window",id);
                gestures++;
            };
            stroke(r.skull.center(),Zone::Head);
            if(i==9)stroke(r.belly.center(),Zone::Belly);
            else if(i==0&&k==4)stroke({1153,490},Zone::Back);
            else stroke(r.trunk.front().center(),Zone::Back);
            if(i)stroke(r.tail.back().center(),Zone::Tail);
        }
        tool(a,Flip);expect(a.opts.view==0,"belly toggle back",k);
        tool(a,LookDown);tool(a,LookDown);expect(a.opts.view==0,"over toggle back",k);
    }
    printf("Checked %d held strokes and %d physical contact targets in all 50 poses\n",gestures,zones);
    a.execute(Pick);auto p=a.pet.placement.toPixel(a.pet.rig().skull.center());
    send(a,WM_RBUTTONDOWN,p,MK_RBUTTON);send(a,WM_MOUSEMOVE,{p.x-61,p.y-57},MK_RBUTTON);
    expect(a.moved&&a.pos.x==initialX-61&&a.pos.y==initialY-57,"right drag updates position");
    send(a,WM_RBUTTONUP,p);expect(!a.pet.d.down&&a.gesture==Gesture::None&&a.opts.view==0,"drag is not pet");
    send(a,WM_LBUTTONDOWN,p,MK_LBUTTON);SendMessageW(a.hwnd,WM_CAPTURECHANGED,0,0);
    expect(!a.pet.d.down&&a.gesture==Gesture::None,"lost capture cancels pet");
    bool muted=a.opts.muted;tool(a,Sound);expect(a.opts.muted!=muted,"mute tool");
    a.execute(Volume+2);expect(a.opts.loudness()==55,"volume menu");
    a.execute(Pin);expect(!(GetWindowLongPtrW(a.hwnd,GWL_EXSTYLE)&WS_EX_TOPMOST),"unpin native HWND");
    a.execute(Pin);expect(GetWindowLongPtrW(a.hwnd,GWL_EXSTYLE)&WS_EX_TOPMOST,"pin native HWND");
    a.execute(Hide);expect(a.hidden&&!a.voice.active(),"hide and release audio");
    a.execute(Restore);expect(!a.hidden&&!IsWindowVisible(a.hwnd),"restore state without visible test window");
    a.execute(Resize+4);expect(a.frame.w>width,"runtime size");
    a.execute(Resize+2);a.execute(ResetPos);expect(a.pos.x==initialX&&a.pos.y==initialY,"reset position");
    a.execute(Pose+7);tool(a,Rotate);expect(a.pet.view==0,"full circle");
    a.execute(Return);a.ui.clear();double now=clockSec();a.ui.until=now;
    for(int i=0;i<35;i++)a.draw(now+.1*i);
    expect(a.ui.visible==0&&a.frame.alpha(int(a.ui.m.cx*a.ui.m.dpi),110)==0,"idle controls disappear");
    auto m=makeMenu(a.opts,false,true);
    expect(GetMenuItemCount(m)>10&&GetMenuItemCount(GetSubMenu(m,0))==5&&GetMenuItemCount(GetSubMenu(m,1))==10,"tray and context menu choices");
    DestroyMenu(m);
    a.execute(Exit);expect(!a.hwnd&&a.closing,"exit releases native window");
    printf("Checked capture loss, right drag, hide/restore, topmost, mute, zoom, reset, pose wrap, menu and exit\n");
}
static void testMotion(const System& sys){
    Surface s;s.resize(344,359);Pet p;
    for(int k=0;k<5;k++){
        p.load(sys,k*10,s.w,343,1,0);p.d.advance(k,0,p.rig(),.02);
        p.d.touch(p.rig(),Zone::Head,p.rig().skull.center(),1,true);
        for(int i=0;i<50;i++)p.d.advance(k,0,p.rig(),1+i*.02);
        expect(p.d.blink>.97f&&p.d.amp>.95f,"gentle eye close",k);
        p.d.release(2);
        for(int i=0;i<90;i++)p.d.advance(k,0,p.rig(),2+.03*i);
        expect(p.d.blink<.06f&&p.d.amp<.02f,"back to alert",k);
        for(int i=0;i<40;i++)p.d.advance(k,0,p.rig(),55+i*.15);
        expect(p.d.rest>.98f&&p.d.blink>.96f,"sleep",k);
        p.d.attend(p.rig(),p.rig().skull.center(),61);
        for(int i=0;i<30;i++)p.d.advance(k,0,p.rig(),61+i*.03);
        expect(p.d.rest<.02f,"wake",k);
        p.load(sys,k*10+2,s.w,343,1,0);
        p.d.touch(p.rig(),Zone::Tail,p.rig().tail.back().center(),1,true);
        for(int i=0;i<60;i++)p.d.advance(k,2,p.rig(),1+i*.02);
        expect(p.d.tail>.97f,"tail responds",k);p.project();
        float vMax=0;
        for(size_t j=0;j<p.mesh.size();j++)if(p.mesh[j].tail>.74f&&p.mesh[j].t>.70f) vMax=max(vMax,len(Pt{p.points[j].x,p.points[j].y}-p.placement.toPixel(p.mesh[j].pos)));
        expect(vMax>1.5f,"tail changes rendered vertices",k);
    }
    printf("Checked blink, sleep, wake, response to tail contact for all five pets\n");
}
static void testBackground(const System& sys){
    Background b;
    for(int k=0;k<5;k++){
        b.prepare(sys,10*k,0);
        auto& p=b.scene;
        auto q=p.rig().skull.center();
        expect(b.hit(q)==Zone::Head,"wallpaper visible head",k);
        expect(b.hit({0,0})==Zone::None,"wallpaper empty background",k);
        p.draw(b.frame);
        auto before=b.frame.at(iround(p.rig().eyes[0].x),iround(p.rig().eyes[0].y));
        p.d.touch(p.rig(),b.hit(q),q,.01,true);
        for(int t=1;t<23;t++)p.d.advance(k,0,p.rig(),.03*t);
        p.draw(b.frame);
        auto after=b.frame.at(iround(p.rig().eyes[0].x),iround(p.rig().eyes[0].y));
        expect(before!=after&&p.d.blink>.5f,"wallpaper shows pet reaction",k);
    }
    puts("Checked wallpaper hit testing and visual response for all five animals");
}
int main(){
    setvbuf(stdout,nullptr,_IONBF,0);
    try {
        System sys;testSettings();testAudio();testMotion(sys);testWindow(sys);testScale(sys);testBackground(sys);
    }catch(std::exception& e){printf("Exception %s\n",e.what());return 2;}
    printf("%s: %d failures\n",failures?"FAIL":"PASS",failures);return failures?1:0;
}
