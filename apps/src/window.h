#pragma once
#include "preferences.h"
#include "background.h"

namespace momo {
constexpr UINT TrayEvent=WM_APP+1, WakeEvent=WM_APP+2, Reflow=WM_APP+3;
constexpr UINT_PTR FrameTimer=1;
enum class Gesture {None,Pet,Button,Right};
struct App {
    const System& sys;
    HWND hwnd=nullptr;
    const bool checking;
    Options opts;
    Surface frame;
    vector<BYTE> coat;  // Physical coverage before hearts or labels are painted.
    Pet pet;
    Voice voice;
    Background wall;
    void startWall(){
        if(checking||closing)return;
        if(wall.enabled&&wall.attach(hwnd)){wall.tick(sys,opts,false);return;}
        wall.close();
        if(wall.enabled)ui.inform(L"壁纸未能启动，请右键重试",clockSec(),6);
    }
    Controls ui;
    POINT pos{},startPointer{},startWindow{};
    bool hidden=false,hasTray=false,closing=false,tracking=false,repositioning=false;
    bool moved=false,inMenu=false,suspended=false;
    Gesture gesture=Gesture::None;
    double lastError=-100;
    UINT shellRestart=0,period=0;
    explicit App(const System& system,bool test=false):sys(system),checking(test) {}
    static LRESULT CALLBACK route(HWND hw,UINT msg,WPARAM wp,LPARAM lp){
        App* a=reinterpret_cast<App*>(GetWindowLongPtrW(hw,GWLP_USERDATA));
        if(msg==WM_NCCREATE){
            a=static_cast<App*>(reinterpret_cast<CREATESTRUCTW*>(lp)->lpCreateParams);
            a->hwnd=hw;SetWindowLongPtrW(hw,GWLP_USERDATA,reinterpret_cast<LONG_PTR>(a));
        }
        if(!a)return DefWindowProcW(hw,msg,wp,lp);
        try {return a->message(msg,wp,lp);}
        catch(...){a->voice.stop();PostQuitMessage(2);return 0;}
    }
    void begin() {
        if(!checking)opts=readSettings();
        HINSTANCE instance=GetModuleHandleW(nullptr);
        WNDCLASSEXW wc{};wc.cbSize=sizeof(wc);wc.lpfnWndProc=route;wc.hInstance=instance;
        wc.lpszClassName=checking?L"MomoIsland.Preview.v1":ClassName;
        wc.hCursor=LoadCursorW(nullptr,IDC_ARROW);wc.hIcon=LoadIconW(instance,MAKEINTRESOURCEW(1));
        wc.hIconSm=wc.hIcon;
        if(!RegisterClassExW(&wc)&&GetLastError()!=ERROR_CLASS_ALREADY_EXISTS)throw std::runtime_error("class");
        if(!CreateWindowExW(WS_EX_TOOLWINDOW|WS_EX_LAYERED,wc.lpszClassName,Product,WS_POPUP,
                           0,0,4,4,nullptr,nullptr,instance,this))throw std::runtime_error("CreateWindow");
        auto now=clockSec();
        layout(now);
        ui.awake(now,opts.hasPosition?3.f:7.f);ui.visible=1;
        if(!opts.hasPosition)ui.inform(L"左键摸摸  ·  右键拖动",now,6.5f);
        applyPin();draw(now);
        if(!checking){
            shellRestart=RegisterWindowMessageW(L"TaskbarCreated");
            installTray();ShowWindow(hwnd,SW_SHOWNOACTIVATE);schedule(28);
            DWORD on=1,n=sizeof(on);
            RegGetValueW(HKEY_CURRENT_USER,UserKey,L"Wallpaper",RRF_RT_REG_DWORD,nullptr,&on,&n);
            wall.enabled=on!=0;startWall();
        }
    }
    void installTray(){
        if(checking||hasTray)return;
        NOTIFYICONDATAW tray{};tray.cbSize=sizeof(tray);tray.hWnd=hwnd;tray.uID=1;
        tray.uFlags=NIF_ICON|NIF_MESSAGE|NIF_TIP;tray.uCallbackMessage=TrayEvent;
        tray.hIcon=static_cast<HICON>(LoadImageW(GetModuleHandleW(nullptr),MAKEINTRESOURCEW(1),IMAGE_ICON,
            GetSystemMetrics(SM_CXSMICON),GetSystemMetrics(SM_CYSMICON),LR_DEFAULTCOLOR));
        wcscpy_s(tray.szTip,L"摸摸岛桌宠 · 单击收起或显示，右键打开菜单");
        hasTray=Shell_NotifyIconW(NIM_ADD,&tray)!=FALSE;
        if(tray.hIcon)DestroyIcon(tray.hIcon);
        if(hidden&&!hasTray)show();
    }
    void removeTray(){
        if(!hasTray)return;
        NOTIFYICONDATAW tray{};tray.cbSize=sizeof(tray);tray.hWnd=hwnd;tray.uID=1;
        Shell_NotifyIconW(NIM_DELETE,&tray);hasTray=false;
    }
    void remember(){
        if(checking)return;
        opts.x=pos.x+frame.w/2;opts.y=pos.y+frame.h;opts.hasPosition=true;
        writeSettings(opts);
    }
    void schedule(UINT ms) {
        if(checking)return;
        if(hidden||suspended||closing)ms=0;
        if(ms==period)return;
        if(!ms)KillTimer(hwnd,FrameTimer);
        else SetTimer(hwnd,FrameTimer,ms,nullptr);
        period=ms;
    }
    void applyPin(){
        checkWin(SetWindowPos(hwnd,opts.pinned?HWND_TOPMOST:HWND_NOTOPMOST,0,0,0,0,
            SWP_NOMOVE|SWP_NOSIZE|SWP_NOACTIVATE|SWP_NOOWNERZORDER));
    }
    void layout(double now) {
        if(repositioning)return;
        repositioning=true;
        auto area=MonitorArea::get(opts.hasPosition?POINT{opts.x,opts.y-1}:POINT{0,0});
        ui.m.set(area.dpi,opts.size);
        if(ui.m.width>area.work.right-area.work.left || ui.m.height>area.work.bottom-area.work.top){
            const float fit=min(float(area.work.right-area.work.left)/ui.m.width,float(area.work.bottom-area.work.top)/ui.m.height);
            ui.m.set(area.dpi*max(.25f,fit),opts.size);
        }
        pos=area.position(ui.m,opts);
        frame.resize(ui.m.width,ui.m.height);
        pet.load(sys,opts.index(),float(frame.w),ui.m.foot,ui.m.scale,now);
        checkWin(SetWindowPos(hwnd,nullptr,pos.x,pos.y,frame.w,frame.h,SWP_NOACTIVATE|SWP_NOZORDER));
        repositioning=false;
    }
    void draw(double now) {
        if(hidden||suspended||closing||pet.id==-1)return;
        bool drag=gesture==Gesture::Right&&moved;
        if(tracking && ui.hover && gesture==Gesture::None && !inMenu)ui.awake(now,.65f);
        ui.tick(now,pet.d.down,drag);
        pet.d.advance(pet.key,pet.view,pet.rig(),now);
        if(!checking && !voice.pump(pet,opts.loudness(),now) && now-lastError>5){
            lastError=now;ui.inform(L"暂时没有可用的音频设备",now);
        }
        frame.clear();
        pet.draw(frame);
        coat.resize(size_t(frame.w)*frame.h);
        for(size_t i=0;i<coat.size();i++)coat[i]=static_cast<BYTE>(frame.data[i]>>24);
        ui.draw(sys,frame,opts,pet,now,drag);
        if(!frame.show(hwnd,pos)){
            // Compositing can be unavailable briefly during display switches.
            if(checking)throw std::runtime_error("UpdateLayeredWindow");
        }
        bool transition=ui.visible>0&&ui.visible<1;
        const bool active=pet.d.down||now-pet.d.touched<1.2||gesture!=Gesture::None||
            transition||!ui.hearts.empty()||voice.active()||now-pet.d.nearAt<.7;
        bool blink=!pet.view && pet.d.rest<.98f && fmod(now-pet.d.start+1.62,5.34)<.6;
        bool ear=now-pet.d.earAt<.55;
        bool settling=pet.d.rest>.005f&&pet.d.rest<.99f;
        schedule(active?16:(blink||ear||settling)?29:pet.d.rest>.99f?135:73);
    }
    void clearGesture() {
        gesture=Gesture::None;ui.pressed=0;pet.d.release(clockSec());
        if(GetCapture()==hwnd)ReleaseCapture();
    }
    void hide(){
        if(!hasTray&&!checking)return;
        clearGesture();voice.stop();ui.clear();hidden=true;tracking=false;
        schedule(0);ShowWindow(hwnd,SW_HIDE);
    }
    void show(){
        double now=clockSec();
        hidden=false;ui.awake(now,3);ui.visible=1;
        applyPin();draw(now);
        if(!checking){
            ShowWindow(hwnd,SW_SHOWNOACTIVATE);
            if(!opts.pinned)SetWindowPos(hwnd,HWND_TOP,0,0,0,0,SWP_NOMOVE|SWP_NOSIZE|SWP_NOACTIVATE);
            schedule(30);
        }
    }
    void select(int k,int v,double now){
        voice.stop();ui.clear();opts.animal=k;opts.view=v;
        pet.load(sys,opts.index(),float(frame.w),ui.m.foot,ui.m.scale,now);
        ui.inform(wstring(petName[k])+L"  ·  "+angleName[v],now,1.0f);
    }
    void popup(POINT where){
        if(inMenu||closing||checking)return;
        clearGesture();inMenu=true;ui.choosing=false;ui.hover=Nil;
        HMENU menu=makeMenu(opts,hidden,hasTray);
        InsertMenuW(menu,Pin,MF_BYCOMMAND|MF_STRING|(wall.panels.empty()?0:MF_CHECKED),99,L"互动壁纸");
        SetForegroundWindow(hwnd);
        UINT picked=TrackPopupMenuEx(menu,TPM_RIGHTBUTTON|TPM_RETURNCMD|TPM_NONOTIFY|TPM_WORKAREA,
                                     where.x,where.y,hwnd,nullptr);
        PostMessageW(hwnd,WM_NULL,0,0);DestroyMenu(menu);inMenu=false;
        if(picked)execute(picked);
    }
    void execute(int cmd){
        const double now=clockSec();
        ui.awake(now,2.15f);
        if(cmd!=Switch)ui.choosing=false;
        ui.hover=0;
        if(cmd==Exit){DestroyWindow(hwnd);return;}
        if(cmd==99&&!checking){
            wall.enabled=wall.panels.empty();startWall();
            DWORD on=wall.enabled;
            RegSetKeyValueW(HKEY_CURRENT_USER,UserKey,L"Wallpaper",REG_DWORD,&on,sizeof(on));return;
        }
        if(cmd==Hide){hide();return;}
        if(cmd==Restore){show();return;}
        if(cmd==More){
            POINT p{pos.x+iround((ui.m.cx+110)*ui.m.dpi),pos.y+iround(130*ui.m.dpi)};
            popup(p);return;
        }
        if(cmd==Switch){
            ui.choosing=!ui.choosing;ui.awake(now,4.25f);ui.noteUntil=-1;
        }else if(cmd==Rotate)select(opts.animal,opts.view>=8?1:(opts.view+1)%8,now);
        else if(cmd==LookDown)select(opts.animal,opts.view==8?0:8,now);
        else if(cmd==Flip)select(opts.animal,opts.view==9?0:9,now);
        else if(cmd==Return)select(opts.animal,0,now);
        else if(cmd>=Pick&&cmd<Pick+5)select(cmd-Pick,0,now);
        else if(cmd>=Pose&&cmd<Pose+10)select(opts.animal,cmd-Pose,now);
        else if(cmd==Sound|| (cmd>=Volume&&cmd<Volume+4)){
            if(cmd==Sound)opts.muted=!opts.muted;else {opts.volume=cmd-Volume;opts.muted=false;}
            if(opts.muted)voice.stop();
            ui.inform(opts.muted?L"已静音":L"声音已开，摸摸试试",now);
        }else if(cmd==Pin){
            opts.pinned=!opts.pinned;applyPin();ui.inform(opts.pinned?L"已置顶":L"已取消置顶",now);
        }else if(cmd==TinyHearts){
            opts.hearts=!opts.hearts;if(!opts.hearts)ui.hearts.clear();
            ui.inform(opts.hearts?L"爱心已开启":L"爱心已关闭",now);
        }else if(cmd>=Resize && cmd<Resize+5){
            opts.x=pos.x+frame.w/2;opts.y=pos.y+frame.h;opts.hasPosition=true;opts.size=cmd-Resize;
            ui.clear();layout(now);
        }else if(cmd==ResetPos){
            opts.hasPosition=false;ui.clear();layout(now);show();
        }else if(cmd==Tips&&!checking){
            MessageBoxW(hwnd,L"左键按住来回摸，右键按住拖动位置。\n"
                L"点名字换动物，点「转身」可以摸尾巴。\n"
                L"点「摸背」从上方看，点「翻身」摸肚皮。\n\n"
                L"鼠标滑过壁纸上的动物就能摸，无需按键。\n"
                L"右键可开关互动壁纸、调大小、声音或退出。\n"
                L"单击任务栏托盘里的爪印可收起或叫回桌宠。\n\n"
                L"摸摸岛桌宠  1.1.0   ·   免费离线版",
                Product,MB_OK|MB_SETFOREGROUND|(opts.pinned?MB_TOPMOST:0));
        }
        if(hidden&&((cmd>=Pick&&cmd<Pose+10)||cmd==Return))show();
        remember();draw(clockSec());
    }
    Zone at(Pt p)const {
        if(p.x<0||p.y<0||p.x>=frame.w||p.y>=frame.h)return Zone::None;
        auto index=size_t(int(p.y))*frame.w+int(p.x);
        if(index>=coat.size()||coat[index]<17)return Zone::None;
        return pick(pet.rig(),pet.view,pet.placement.toRig(p));
    }
    void petAt(Pt p,double now) {
        Zone z=at(p);
        if(z==Zone::None){pet.d.release(now);return;}
        Pt local=pet.placement.toRig(p);
        pet.d.attend(pet.rig(),local,now);
        pet.d.touch(pet.rig(),z,local,now,!pet.d.down);
        if(opts.hearts)ui.pulse(p,now);
    }
    void pointerDown(Pt p,bool right,double now){
        if(hidden||suspended||inMenu||gesture!=Gesture::None)return;
        ui.awake(now);
        if(right){
            gesture=Gesture::Right;moved=false;startWindow=pos;
            startPointer={pos.x+iround(p.x),pos.y+iround(p.y)};
        } else if(auto cmd=ui.hit(p)){
            ui.pressed=cmd;gesture=Gesture::Button;
        } else if(at(p)!=Zone::None){
            ui.choosing=false;ui.noteUntil=-1;ui.hover=0;
            gesture=Gesture::Pet;petAt(p,now);
        }
        if(gesture!=Gesture::None&&!checking)SetCapture(hwnd);
        draw(now);
    }
    void move(Pt p,double now) {
        if(inMenu||hidden)return;
        if(!checking && !tracking) {
            TRACKMOUSEEVENT ev{sizeof(ev),TME_LEAVE,hwnd,0};
            tracking=TrackMouseEvent(&ev)!=FALSE;
        }
        if(gesture==Gesture::Right){
            int dx=pos.x+iround(p.x)-startPointer.x,dy=pos.y+iround(p.y)-startPointer.y;
            if(!moved && abs(dx)+abs(dy)<5*ui.m.dpi)return;
            moved=true;pos={startWindow.x+dx,startWindow.y+dy};
            SetWindowPos(hwnd,nullptr,pos.x,pos.y,0,0,SWP_NOSIZE|SWP_NOZORDER|SWP_NOACTIVATE);
            SetCursor(LoadCursorW(nullptr,IDC_SIZEALL));schedule(16);return;
        }
        if(gesture==Gesture::Pet) {
            // The original button decides the gesture for its entire lifetime.
            // Crossing any toolbar control can never select it while petting.
            petAt(p,now);schedule(16);return;
        }
        ui.updateHover(p,now);
        if(p.y>132*ui.m.dpi)pet.d.attend(pet.rig(),pet.placement.toRig(p),now);
        schedule(16);
    }
    void pointerUp(Pt p,bool right,double now){
        auto kind=gesture;
        if(kind==Gesture::None || (kind==Gesture::Right)!=right)return;
        int activate=(kind==Gesture::Button&&ui.hit(p)==ui.pressed)?ui.pressed:Nil;
        clearGesture();
        if(kind==Gesture::Right){
            if(moved){
                opts.x=pos.x+frame.w/2;opts.y=pos.y+frame.h;opts.hasPosition=true;
                layout(now);remember();ui.awake(now);draw(now);
            }else popup({pos.x+iround(p.x),pos.y+iround(p.y)});
            return;
        }
        ui.awake(now);
        if(activate){execute(activate);return;}
        draw(now);
    }
    LRESULT message(UINT messageId,WPARAM wp,LPARAM lp){
        Pt p{float(GET_X_LPARAM(lp)),float(GET_Y_LPARAM(lp))};
        switch(messageId){
        case WM_ERASEBKGND:return 1;
        case WM_PAINT:{PAINTSTRUCT ps;BeginPaint(hwnd,&ps);EndPaint(hwnd,&ps);return 0;}
        case WM_MOUSEACTIVATE:return MA_NOACTIVATE;
        case WM_SETCURSOR:
            if(LOWORD(lp)==HTCLIENT){
                SetCursor(LoadCursorW(nullptr,gesture==Gesture::Right&&moved?IDC_SIZEALL:IDC_HAND));
                return TRUE;
            }break;
        case WM_TIMER:
            if(wp==FrameTimer){draw(clockSec());return 0;}
            if(wp==Background::timer){wall.tick(sys,opts,suspended||inMenu||gesture!=Gesture::None);return 0;}
            if(wp==8){KillTimer(hwnd,8);startWall();return 0;}break;
        case WM_MOUSEMOVE:move(p,clockSec());return 0;
        case WM_MOUSELEAVE:ui.hover=0;tracking=false;return 0;
        case WM_LBUTTONDOWN:case WM_RBUTTONDOWN:pointerDown(p,messageId==WM_RBUTTONDOWN,clockSec());return 0;
        case WM_LBUTTONUP:case WM_RBUTTONUP:pointerUp(p,messageId==WM_RBUTTONUP,clockSec());return 0;
        case WM_CANCELMODE:case WM_CAPTURECHANGED:
            if(gesture!=Gesture::None){
                bool wasMove=gesture==Gesture::Right&&moved;
                clearGesture();voice.stop();
                if(wasMove){opts.x=pos.x+frame.w/2;opts.y=pos.y+frame.h;opts.hasPosition=true;layout(clockSec());remember();}
            }
            break;
        case WM_DPICHANGED:case WM_DISPLAYCHANGE:case WM_SETTINGCHANGE:
            if(!checking&&wall.enabled&&messageId==WM_DISPLAYCHANGE)SetTimer(hwnd,8,750,nullptr);
            if(!repositioning&&pet.id>=0&&gesture!=Gesture::Right&&(messageId!=WM_SETTINGCHANGE||wp==SPI_SETWORKAREA))PostMessageW(hwnd,Reflow,0,0);
            return 0;
        case Reflow:
            if(!closing&&gesture==Gesture::None){
                double now=clockSec();layout(now);draw(now);
            }return 0;
        case WM_POWERBROADCAST:
            if(wp==PBT_APMSUSPEND){suspended=true;clearGesture();voice.stop();schedule(0);}
            else if(wp==PBT_APMRESUMEAUTOMATIC||wp==PBT_APMRESUMESUSPEND){suspended=false;schedule(30);}
            return TRUE;
        case WakeEvent:if(!closing&&!checking){show();}return 0;
        case TrayEvent:
            if(wp==1){
                if(lp==WM_LBUTTONUP){if(hidden)show();else hide();}
                if(lp==WM_RBUTTONUP){POINT cursor{};GetCursorPos(&cursor);popup(cursor);}
            }return 0;
        case WM_QUERYENDSESSION:remember();return TRUE;
        case WM_CLOSE:DestroyWindow(hwnd);return 0;
        case WM_DESTROY:
            wall.close();
            closing=true;remember();clearGesture();schedule(0);voice.stop();removeTray();PostQuitMessage(0);return 0;
        case WM_NCDESTROY:{
            HWND saved=hwnd;SetWindowLongPtrW(hwnd,GWLP_USERDATA,0);hwnd=nullptr;
            return DefWindowProcW(saved,messageId,wp,lp);
        }
        default:if(shellRestart&&messageId==shellRestart){hasTray=false;installTray();SetTimer(hwnd,8,1100,nullptr);return 0;}
        }
        return DefWindowProcW(hwnd,messageId,wp,lp);
    }
    ~App(){if(hwnd&&IsWindow(hwnd))DestroyWindow(hwnd);}
};
}
