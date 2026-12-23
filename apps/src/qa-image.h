#pragma once
#include "common.h"
namespace momo {
inline void outputPNG(const System& sys,const Surface& s,const wstring& name) {
    ComPtr<IWICStream> file;
    check(sys.factory->CreateStream(&file));check(file->InitializeFromFilename(name.c_str(),GENERIC_WRITE));
    ComPtr<IWICBitmapEncoder> enc;check(sys.factory->CreateEncoder(GUID_ContainerFormatPng,nullptr,&enc));
    check(enc->Initialize(file.Get(),WICBitmapEncoderNoCache));
    ComPtr<IWICBitmapFrameEncode> frame;check(enc->CreateNewFrame(&frame,nullptr));check(frame->Initialize(nullptr));
    auto fmt=GUID_WICPixelFormat32bppBGRA;check(frame->SetSize(s.w,s.h));check(frame->SetPixelFormat(&fmt));
    vector<Pixel> data(s.data,s.data+s.w*s.h);
    for(auto& px:data){
        unsigned a=px>>24;
        if(a>0 && a!=255){
            auto f=[a](unsigned v){return min((v*255+a/2)/a,255u);};
            px=(a<<24)|(f((px>>16)&255)<<16)|(f((px>>8)&255)<<8)|f(px&255);
        }
    }
    check(frame->WritePixels(s.h,4*s.w,4*s.w*s.h,reinterpret_cast<BYTE*>(data.data())));
    check(frame->Commit());check(enc->Commit());
}
inline void put(Surface& dest,const Surface& src,int l,int t) {
    for(int y=max(0,-t);y<min(src.h,dest.h-t);++y)for(int x=max(0,-l);x<min(src.w,dest.w-l);++x){
        auto& px=dest.at(l+x,t+y);px=blend(px,src.data[y*src.w+x]);
    }
}
}
