#pragma once
#include "controls.h"
#include <shellscalingapi.h>
namespace momo {
inline constexpr auto UserKey=L"Software\\MomoIslandPet";
struct Stored {
    DWORD format;
    int animal,view,size,volume,flags,x,y;
};
inline Stored encodeSettings(const Options& o){
    return {1,o.animal,o.view,o.size,o.volume,
            (o.muted?1:0)|(o.pinned?2:0)|(o.hearts?4:0)|(o.hasPosition?8:0),o.x,o.y};
}
inline Options decodeSettings(const Stored& s) {
    Options o;
    if(s.format!=1 || s.animal<0 || s.animal>4 || s.view<0 || s.view>9 ||
            s.size<0 || s.size>4 || s.volume<0 || s.volume>3)return o;
    o.animal=s.animal;o.view=s.view;o.size=s.size;o.volume=s.volume;
    o.muted=s.flags&1;o.pinned=(s.flags&2)!=0;o.hearts=(s.flags&4)!=0;
    o.x=s.x;o.y=s.y;
    o.hasPosition=(s.flags&8)!=0&&o.x>=-100000&&o.x<=100000&&o.y>=-100000&&o.y<=100000;
    return o;
}
inline Options readSettings() {
    Stored s{};DWORD bytes=sizeof(s);
    if(RegGetValueW(HKEY_CURRENT_USER,UserKey,L"Settings",RRF_RT_REG_BINARY,nullptr,&s,&bytes)==ERROR_SUCCESS&&bytes==sizeof(s))
        return decodeSettings(s);
    return {};
}
inline void writeSettings(const Options& o){
    auto s=encodeSettings(o);
    RegSetKeyValueW(HKEY_CURRENT_USER,UserKey,L"Settings",REG_BINARY,&s,sizeof(s));
}
struct MonitorArea {
    RECT work{};
    float dpi=1;
    static MonitorArea get(POINT pt){
        HMONITOR h=MonitorFromPoint(pt,MONITOR_DEFAULTTONEAREST);
        MONITORINFO info{};info.cbSize=sizeof(info);
        if(!GetMonitorInfoW(h,&info))SystemParametersInfoW(SPI_GETWORKAREA,0,&info.rcWork,0);
        UINT dx=96,dy=96;
        if(FAILED(GetDpiForMonitor(h,MDT_EFFECTIVE_DPI,&dx,&dy)))dx=96;
        return {info.rcWork,clamp(dx/96.f,.75f,5.f)};
    }
    POINT position(const Layout& m,const Options& o)const{
        LONG left=o.hasPosition?o.x-m.width/2:work.right-m.width-iround(6*dpi);
        LONG top=o.hasPosition?o.y-m.height:work.bottom-m.height;
        return {clamp(left,work.left,max(work.left,work.right-m.width)),
            clamp(top,work.top,max(work.top,work.bottom-m.height))};
    }
};
inline HMENU makeMenu(const Options& o,bool hidden,bool trayAvailable) {
    auto root=CreatePopupMenu();
    auto item=[](HMENU menu,int id,const wstring& str,bool on=false){
        AppendMenuW(menu,MF_STRING|(on?MF_CHECKED:MF_UNCHECKED),id,str.c_str());
    };
    auto branch=[root](HMENU sub,const wchar_t* text){
        AppendMenuW(root,MF_POPUP,reinterpret_cast<UINT_PTR>(sub),text);
    };
    auto separator=[root]{AppendMenuW(root,MF_SEPARATOR,0,nullptr);};
    if(hidden){item(root,Restore,L"叫它回来");separator();}
    auto animals=CreatePopupMenu();
    for(int i=0;i<5;i++)item(animals,Pick+i,wstring(petName[i])+L"    "+breed[i],o.animal==i);
    branch(animals,L"换一只");
    auto views=CreatePopupMenu();
    for(int i=0;i<10;i++)item(views,Pose+i,angleName[i],o.view==i);
    branch(views,L"选姿势");
    if(o.view)item(root,Return,L"回到正面");
    separator();
    auto zoom=CreatePopupMenu();
    const wchar_t* labels[]={L"迷你    57%",L"小巧    76%",L"标准    100%",L"大号    132%",L"特大    166%"};
    for(int i=0;i<5;i++)item(zoom,Resize+i,labels[i],o.size==i);
    branch(zoom,L"桌宠大小");
    auto audio=CreatePopupMenu();
    item(audio,Sound,L"静音",o.muted);
    const wchar_t* volumes[]={L"很轻",L"轻声",L"适中",L"响亮"};
    for(int i=0;i<4;i++)item(audio,Volume+i,volumes[i],!o.muted&&o.volume==i);
    branch(audio,L"声音大小");
    item(root,TinyHearts,L"抚摸时飘爱心",o.hearts);
    item(root,Pin,L"保持置顶",o.pinned);
    item(root,ResetPos,L"回到屏幕右下角");
    separator();
    item(root,Tips,L"怎么玩");
    if(trayAvailable&&!hidden)item(root,Hide,L"收起到托盘");
    item(root,Exit,L"退出摸摸岛");
    return root;
}
}
