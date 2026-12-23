#pragma once
#include "voice.h"
namespace momo {
// The shell retains its own wallpaper. All pixels belong to temporary child windows.
struct Background {
    struct Display { HWND window; RECT rect; float zoom,x,y; };
    vector<Display> panels;
    HWND host=nullptr,icons=nullptr,owner=nullptr;
    Pet scene;
    Texture mask;
    Surface frame;
    Voice voice;
    POINT previous{};
    double moving=-10,painted=-10;
    bool enabled=true,raised=false;
    static constexpr UINT_PTR timer=7;
    static LRESULT CALLBACK paint(HWND h,UINT m,WPARAM w,LPARAM l){
        if(m==WM_NCCREATE)SetWindowLongPtrW(h,GWLP_USERDATA,(LONG_PTR)((CREATESTRUCTW*)l)->lpCreateParams);
        auto self=(Background*)GetWindowLongPtrW(h,GWLP_USERDATA);
        if(m==WM_NCHITTEST)return HTTRANSPARENT;
        if(m==WM_ERASEBKGND)return 1;
        if(m==WM_PAINT&&self){
            PAINTSTRUCT ps{};auto dc=BeginPaint(h,&ps);
            for(auto& p:self->panels)if(p.window==h&&self->frame.data){
                SetStretchBltMode(dc,COLORONCOLOR);
                StretchBlt(dc,iround(p.x),iround(p.y),iround(p.zoom*1672),iround(p.zoom*941),
                           self->frame.dc,0,0,self->frame.w,self->frame.h,SRCCOPY);
            }
            EndPaint(h,&ps);return 0;
        }
        return DefWindowProcW(h,m,w,l);
    }
    void close(){
        if(owner)KillTimer(owner,timer);
        voice.stop();
        for(auto& p:panels)if(IsWindow(p.window)&&GetWindowLongPtrW(p.window,GWLP_USERDATA)==(LONG_PTR)this)DestroyWindow(p.window);
        panels.clear();frame.release();scene=Pet{};mask=Texture{};owner=host=icons=nullptr;
    }
    ~Background(){close();}
    static BOOL CALLBACK monitor(HMONITOR,HDC,LPRECT rect,LPARAM context){
        auto& b=*(Background*)context;
        RECT r=*rect;int w=r.right-r.left,h=r.bottom-r.top;
        POINT origin{r.left,r.top};ScreenToClient(b.host,&origin);
        HWND panel=CreateWindowExW(WS_EX_NOACTIVATE|WS_EX_TOOLWINDOW|WS_EX_TRANSPARENT|(b.raised?WS_EX_LAYERED:0),
            L"MomoIsland.Background",L"摸摸岛",WS_CHILD,origin.x,origin.y,w,h,b.host,nullptr,GetModuleHandleW(nullptr),&b);
        if(!panel)return FALSE;
        float z=max(w/1672.f,h/941.f);
        b.panels.push_back({panel,r,z,(w-z*1672)*.5f,(h-z*941)*.5f});
        if(b.raised&&!SetLayeredWindowAttributes(panel,0,255,LWA_ALPHA))return FALSE;
        return SetWindowPos(panel,b.raised?b.icons:HWND_TOP,0,0,0,0,SWP_NOSIZE|SWP_NOMOVE|SWP_NOACTIVATE);
    }
    bool attach(HWND main){
        close();owner=main;
        HWND prog=FindWindowW(L"Progman",nullptr);
        if(!prog)return false;
        DWORD_PTR result=0;
        SendMessageTimeoutW(prog,0x052c,0xd,0,SMTO_ABORTIFHUNG,800,&result);
        SendMessageTimeoutW(prog,0x052c,0xd,1,SMTO_ABORTIFHUNG,800,&result);
        icons=FindWindowExW(prog,nullptr,L"SHELLDLL_DefView",nullptr);
        raised=icons&&(GetWindowLongW(prog,GWL_EXSTYLE)&WS_EX_NOREDIRECTIONBITMAP);
        if(raised)host=prog;
        else {
            for(HWND top=GetTopWindow(nullptr);top;top=GetWindow(top,GW_HWNDNEXT)){
                HWND view=FindWindowExW(top,nullptr,L"SHELLDLL_DefView",nullptr);
                if(!view)continue;
                icons=view;host=FindWindowExW(nullptr,top,L"WorkerW",nullptr);break;
            }
        }
        if(!host||!icons)return false;
        WNDCLASSW wc{};wc.hInstance=GetModuleHandleW(nullptr);wc.lpfnWndProc=paint;
        wc.lpszClassName=L"MomoIsland.Background";
        if(!RegisterClassW(&wc)&&GetLastError()!=ERROR_CLASS_ALREADY_EXISTS)return false;
        if(!EnumDisplayMonitors(nullptr,nullptr,monitor,(LPARAM)this)||panels.empty())return false;
        return SetTimer(owner,timer,32,nullptr)!=0;
    }
    void prepare(const System& sys,int id,double now){
        voice.stop();
        scene.load(sys,id,1672,941,6,now);
        scene.color.read(sys,1000+id);
        mask.read(sys,1100+id);
        frame.resize(1672,941);
        scene.placement={1,0,0};
        scene.buildMesh(true);
        painted=-10;
    }
    Zone hit(Pt p)const{
        if(p.x<0||p.y<0||p.x>=1672||p.y>=941)return Zone::None;
        if((mask.sample(p.x*mask.w/1672,p.y*mask.h/941)&255)<32)return Zone::None;
        return pick(scene.rig(),scene.view,p);
    }
    bool obscured()const{
        HWND top=GetForegroundWindow();
        if(!top||top==host||top==GetAncestor(icons,GA_ROOT)||IsIconic(top))return false;
        RECT area{};
        if(!GetWindowRect(top,&area))return false;
        for(auto& p:panels){
            MONITORINFO mi{sizeof(mi)};
            if(!GetMonitorInfoW(MonitorFromRect(&p.rect,MONITOR_DEFAULTTONEAREST),&mi))return false;
            auto r=mi.rcWork;
            if(area.left>r.left||area.top>r.top||area.right<r.right||area.bottom<r.bottom)return false;
        }
        return true;
    }
    void tick(const System& sys,const Options& opts,bool paused){
        if(paused||panels.empty()){voice.stop();return;}
        double now=clockSec();
        int id=opts.animal*10+opts.view;
        if(id!=scene.id)prepare(sys,id,now);
        POINT pt{};GetCursorPos(&pt);
        bool moved=pt.x!=previous.x||pt.y!=previous.y;previous=pt;
        HWND over=WindowFromPoint(pt);
        bool desktop=over==icons||IsChild(icons,over)||over==host;
        if(painted>=0&&!desktop&&obscured()){
            if(scene.d.down)scene.d.release(now);
            voice.stop();return;
        }
        bool pressed=desktop&&(GetAsyncKeyState(VK_LBUTTON)&0x8000);
        bool contact=false;
        for(auto& p:panels)if((desktop||over==p.window)&&PtInRect(&p.rect,pt)){
            Pt q{(pt.x-p.rect.left-p.x)/p.zoom,(pt.y-p.rect.top-p.y)/p.zoom};
            auto zone=hit(q);
            if(zone==Zone::None)break;
            if(moved) moving=now;
            if(pressed||now-moving<.14){
                scene.d.attend(scene.rig(),q,now);
                scene.d.touch(scene.rig(),zone,q,now,!scene.d.down);contact=true;
            }
            break;
        }
        if(!contact&&scene.d.down)scene.d.release(now);
        voice.pump(scene,opts.loudness(),now);
        if(!contact&&now-scene.d.touched>1.2&&now-painted<.12)return;
        painted=now;
        scene.d.advance(scene.key,scene.view,scene.rig(),now);
        GdiFlush();scene.draw(frame);
        for(auto& p:panels){
            if(!IsWindowVisible(p.window))ShowWindow(p.window,SW_SHOWNOACTIVATE);
            RedrawWindow(p.window,nullptr,nullptr,RDW_INVALIDATE|RDW_UPDATENOW|RDW_NOERASE);
        }
    }
};
}
