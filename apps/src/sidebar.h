#pragma once
#include "controls.h"
#include "qa-image.h"
#include <fstream>
namespace momo {
inline void branding(const System& sys){
    constexpr int w=328,h=628;
    Surface s;s.resize(w,h);
    for(int y=0;y<h;y++){
        Pixel p=lerpColor(0xfffff8e8,0xffffdab4,256*y/h);
        std::fill_n(&s.at(0,y),w,p);
    }
    {
        Ink ink(s,2.f);
        ink.dot(19,319,160,95,0xffbd82,186);
        ink.dot(159,326,122,109,0xfaa66b,211);
        ink.dot(84,172,86,91,0xfff9e7,220);
        ink.dot(82,43,16,16,0xf17f39);
        ink.paw(82,43,0xfff7e4);ink.text(L"摸摸岛",82,74,17,0x652f1f,true);
        ink.heart(120,116,7,0xfb9566,247);ink.heart(130,101,4,0xffab73,233);
        ink.dot(30,116,3.4f,3.4f,0xffcc8c);ink.dot(22,127,1.9f,1.9f,0xffac72);
        ink.dot(82,230,61,4.2f,0x6d381b,36);
    }
    Surface hero;hero.resize(w,h);hero.clear();Pet pet;
    pet.load(sys,0,w,460,1.02f,0);pet.draw(hero);put(s,hero,0,0);
    {
        Ink ink(s,2.f);
        ink.text(L"摸摸它，歇一会儿",82,275,10.5f,0x763717,true);
    }
    outputPNG(sys,s,L"sidebar.png");
    BITMAPFILEHEADER fh={};BITMAPINFOHEADER bi={};
    bi.biWidth=w;bi.biHeight=h;bi.biBitCount=24;bi.biSizeImage=w*h*3;
    bi.biSize=sizeof(bi);bi.biPlanes=1;bi.biCompression=BI_RGB;
    fh.bfType=0x4D42;fh.bfOffBits=sizeof(fh)+sizeof(bi);fh.bfSize=fh.bfOffBits+bi.biSizeImage;
    std::ofstream bmp("sidebar.bmp",std::ios::binary);
    bmp.write(reinterpret_cast<char*>(&fh),sizeof(fh));
    bmp.write(reinterpret_cast<char*>(&bi),sizeof(bi));
    vector<char> row(w*3);
    for(int y=h-1;y>=0;--y){
        for(int x=0;x<w;x++)std::memcpy(row.data()+x*3,&s.at(x,y),3);
        bmp.write(row.data(),row.size());
    }
    if(!bmp)throw std::runtime_error("sidebar");
}
}
