#pragma once
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <windowsx.h>
#include <objidl.h>
#include <gdiplus.h>
#include <wincodec.h>
#include <shlwapi.h>
#include <wrl/client.h>
#include <shlobj.h>
#include <shellapi.h>
#include <mmsystem.h>
#include <algorithm>
#include <array>
#include <cassert>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <memory>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>
#include <limits>

namespace momo {
using std::clamp;
using std::min;
using std::max;
using std::vector;
using std::wstring;
using Pixel = uint32_t; // premultiplied BGRA
using Microsoft::WRL::ComPtr;
constexpr wchar_t Product[]=L"摸摸岛桌宠";
constexpr wchar_t ClassName[]=L"MomoIsland.Desktop.Pet.v1";
constexpr wchar_t MutexName[]=L"Local\\MomoIsland.Desktop.Pet.v1";
constexpr const wchar_t* petName[]={L"橘子",L"糯米",L"布丁",L"芋圆",L"栗子"};
constexpr const wchar_t* breed[]={L"橘白猫",L"布偶猫",L"金毛犬",L"英短蓝猫",L"垂耳兔"};
constexpr const wchar_t* angleName[]={L"正面",L"左前方",L"左侧",L"左后方",L"背面",L"右后方",L"右侧",L"右前方",L"俯视",L"翻肚皮"};
constexpr float pi=3.14159265f;
struct Pt { float x=0,y=0; };
inline Pt operator+(Pt a,Pt b){return {a.x+b.x,a.y+b.y};}
inline Pt operator-(Pt a,Pt b){return {a.x-b.x,a.y-b.y};}
inline Pt operator*(Pt a,float s){return {a.x*s,a.y*s};}
inline float sq(float v){return v*v;}
inline float dot(Pt a,Pt b){return a.x*b.x+a.y*b.y;}
inline float len(Pt a){return sqrtf(dot(a,a));}
inline float mix(float a,float b,float t){return a+(b-a)*t;}
inline float sat(float v){return clamp(v,0.f,1.f);}
inline float ease(float a,float b,float x){float t=sat((x-a)/(b-a));return t*t*(3-2*t);}
inline int iround(float x){return int(floorf(x+.5f));}
inline double clockSec(){
    using namespace std::chrono;
    static auto start=steady_clock::now();
    return duration<double>(steady_clock::now()-start).count();
}
struct Rect {
    float l,t,r,b;
    float width() const{return r-l;}
    float height() const{return b-t;}
    float cx() const{return (l+r)*.5f;}
    float cy() const{return (t+b)*.5f;}
    bool has(Pt p) const {return p.x>=l && p.x<r && p.y>=t && p.y<b;}
};
struct Oval {
    float x,y,rx,ry,angle=0;
    Pt center()const{return {x,y};}
    float dist(Pt p) const {
        float dx=p.x-x,dy=p.y-y;
        if(angle!=0) {float c=cosf(angle),s=sinf(angle),ox=dx;dx=dx*c+dy*s;dy=dy*c-ox*s;}
        return sqrtf(sq(dx/rx)+sq(dy/ry));
    }
};
struct Link{float x,y,r;Pt center()const{return {x,y};}};
struct Lid{float w,h,slope,seam;};
struct Rig{
    Oval skull;
    Pt nose;
    Pt eyes[2];
    Lid lid;
    vector<Oval> ears,trunk,paws;
    Oval belly;
    vector<Link> tail;
    Rect box;
};
#include "rigs.inc"

enum class Zone {None,Head,Ear,Chin,Back,Belly,Tail,Paw};
inline const wchar_t* reaction(Zone z,int k) {
    switch(z) {
    case Zone::Ear:return L"耳朵痒痒的";
    case Zone::Chin:return L"这里最舒服";
    case Zone::Paw:return L"轻轻碰个爪";
    case Zone::Tail:return k==4?L"小尾巴抖了抖":L"尾巴摇一摇";
    case Zone::Belly:return L"肚皮暖乎乎";
    case Zone::Back:return L"顺顺毛，好舒服";
    default:return k==2?L"哈哧哈哧…":k==4?L"咕噜咕噜…":L"呼噜呼噜…";
    }
}
struct Blob {
    const BYTE* ptr;
    DWORD n;
    Blob(int id){
        HINSTANCE h=GetModuleHandleW(nullptr);
        HRSRC info=FindResourceW(h,MAKEINTRESOURCEW(id),RT_RCDATA);
        if(!info) throw std::runtime_error("resource");
        n=SizeofResource(h,info);
        HGLOBAL mem=LoadResource(h,info);
        ptr=static_cast<const BYTE*>(LockResource(mem));
        if(!ptr||!n)throw std::runtime_error("resource bytes");
    }
};
inline void check(HRESULT r) {if(FAILED(r))throw std::runtime_error("WIC");}
inline void checkWin(BOOL ok) {if(!ok)throw std::runtime_error("Win32");}
struct System {
    ULONG_PTR gdip=0;
    ComPtr<IWICImagingFactory> factory;
    System(){
        check(CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED));
        Gdiplus::GdiplusStartupInput g;
        if(Gdiplus::GdiplusStartup(&gdip,&g,nullptr)!=Gdiplus::Ok)throw std::runtime_error("GDI+");
        check(CoCreateInstance(CLSID_WICImagingFactory,nullptr,CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&factory)));
    }
    ~System(){factory.Reset();Gdiplus::GdiplusShutdown(gdip);CoUninitialize();}
    vector<BYTE> decode(int id,bool gray,int& width,int& height) const {
        Blob blob(id);ComPtr<IWICStream> stream;check(factory->CreateStream(&stream));
        check(stream->InitializeFromMemory(const_cast<BYTE*>(blob.ptr),blob.n));
        ComPtr<IWICBitmapDecoder> decoder;
        check(factory->CreateDecoderFromStream(stream.Get(),nullptr,WICDecodeMetadataCacheOnLoad,&decoder));
        ComPtr<IWICBitmapFrameDecode> frame;check(decoder->GetFrame(0,&frame));
        UINT w,h;check(frame->GetSize(&w,&h));width=w;height=h;
        if(w==0||h==0||w>4096||h>4096)throw std::runtime_error("frame size");
        ComPtr<IWICFormatConverter> cv;check(factory->CreateFormatConverter(&cv));
        check(cv->Initialize(frame.Get(),gray?GUID_WICPixelFormat8bppGray:GUID_WICPixelFormat32bppBGRA,
            WICBitmapDitherTypeNone,nullptr,0,WICBitmapPaletteTypeCustom));
        const UINT stride=w*(gray?1:4);vector<BYTE> buf(stride*h);
        check(cv->CopyPixels(nullptr,stride,stride*h,buf.data()));return buf;
    }
};
inline Pixel premul(Pixel p, unsigned a) {
    const unsigned t=a+(a>>7);
    return (((p&0x00ff00ff)*t>>8)&0x00ff00ff)|((((p>>8)&0x00ff00ff)*t)&0xff00ff00);
}
inline Pixel blend(Pixel dst,Pixel src){return src+premul(dst,255-(src>>24));}
inline Pixel lerpColor(Pixel a,Pixel b,unsigned t) {
    unsigned rb=(((a&0x00ff00ff)*(256-t)+(b&0x00ff00ff)*t)>>8)&0x00ff00ff;
    unsigned ag=((((a>>8)&0x00ff00ff)*(256-t)+((b>>8)&0x00ff00ff)*t))&0xff00ff00;
    return rb|ag;
}
struct Texture {
    int w=0,h=0;
    vector<Pixel> px;
    void read(const System& sys,int rgbId,int maskId=0){
        auto data=sys.decode(rgbId,false,w,h);
        px.resize(w*h);
        std::memcpy(px.data(),data.data(),px.size()*4);
        if(maskId) {
            int mw,mh;auto cov=sys.decode(maskId,true,mw,mh);
            if(mw!=w||mh!=h)throw std::runtime_error("mask size");
            for(int i=0;i<w*h;++i)px[i]=premul(px[i],cov[i]);
        }
    }
    void down() {
        const int w2=w/2,h2=h/2;
        for(int j=0;j<h2;++j)for(int i=0;i<w2;++i){
            Pixel* a=px.data()+j*w*2+2*i;
            px[j*w2+i]=lerpColor(lerpColor(a[0],a[1],128),lerpColor(a[w],a[w+1],128),128);
        }
        w=w2;h=h2;px.resize(w*h);
    }
    Pixel sample(float u,float v)const{
        u=clamp(u,0.f,float(w-1)-.001f);v=clamp(v,0.f,float(h-1)-.001f);
        int ix=int(u),iy=int(v);
        unsigned fx=unsigned((u-ix)*256),fy=unsigned((v-iy)*256);
        const auto a=px.data()+iy*w+ix;
        return lerpColor(lerpColor(a[0],a[1],fx),lerpColor(a[w],a[w+1],fx),fy);
    }
};
struct Surface {
    int w=0,h=0;
    HDC dc=nullptr; HBITMAP bmp=nullptr; HGDIOBJ old=nullptr;
    Pixel* data=nullptr;
    Surface()=default;
    Surface(const Surface&)=delete;Surface& operator=(const Surface&)=delete;
    void release(){
        if(dc&&old)SelectObject(dc,old);
        if(bmp)DeleteObject(bmp);
        if(dc)DeleteDC(dc);
        dc=nullptr;old=nullptr;bmp=nullptr;data=nullptr;w=h=0;
    }
    ~Surface(){release();}
    void resize(int width,int height) {
        if(w==width&&h==height&&data)return;
        release(); w=width;h=height;
        BITMAPINFO bi={};bi.bmiHeader.biSize=sizeof(BITMAPINFOHEADER);
        bi.bmiHeader.biWidth=w;bi.bmiHeader.biHeight=-h;bi.bmiHeader.biPlanes=1;
        bi.bmiHeader.biBitCount=32;bi.bmiHeader.biCompression=BI_RGB;
        dc=CreateCompatibleDC(nullptr);
        bmp=CreateDIBSection(dc,&bi,DIB_RGB_COLORS,reinterpret_cast<void**>(&data),nullptr,0);
        if(!dc||!bmp||!data)throw std::runtime_error("surface");
        old=SelectObject(dc,bmp);
    }
    void clear(){std::memset(data,0,size_t(w)*h*4);}
    Pixel& at(int x,int y){return data[y*w+x];}
    unsigned alpha(int x,int y)const{return (x>=0 && x<w && y>=0 && y<h)?data[y*w+x]>>24:0;}
    bool show(HWND hw,POINT pos){
        SIZE size{w,h};POINT src{};
        BLENDFUNCTION alpha{AC_SRC_OVER,0,255,AC_SRC_ALPHA};
        return UpdateLayeredWindow(hw,nullptr,&pos,&size,dc,&src,0,&alpha,ULW_ALPHA)!=FALSE;
    }
};
} // namespace momo
