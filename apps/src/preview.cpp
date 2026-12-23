#include "controls.h"
#include "voice.h"
#include "sidebar.h"
#include "qa-image.h"
using namespace momo;
int main(int argc,char**){
 try{
    System sys;
    branding(sys);
    if(argc>1)return 0;
    Surface canvas,s; constexpr int w=322,h=215;s.resize(w,h);
    canvas.resize(5*w,5*h);
    Pet pet;
    for(int sheet=0;sheet<2;sheet++){
        std::fill_n(canvas.data,canvas.w*canvas.h,0xff28313du);
        for(int col=0;col<5;col++)for(int row=0;row<5;row++){
            int id=col*10+sheet*5+row;
            s.clear();pet.load(sys,id,w,h-11,1,0);pet.draw(s);put(canvas,s,col*w,row*h);
        }
        outputPNG(sys,canvas,L"sheet"+std::to_wstring(sheet)+L".png");
    }
    std::fill_n(canvas.data,canvas.w*canvas.h,0xff28313du);
    double t=clockSec();
    for(int k=0;k<5;k++){
        pet.load(sys,k*10,w,h-11,1,0);
        pet.d.touch(pet.rig(),Zone::Head,pet.rig().skull.center(),1,true);
        for(int i=0;i<120;i++){
            s.clear();pet.d.advance(k,0,pet.rig(),1.+i/30.);pet.draw(s);
            if(i%24==0)put(canvas,s,k*w,h*(i/24));
        }
    }
    printf("Average frame %.2f ms\n",(clockSec()-t)*1000./600);
    outputPNG(sys,canvas,L"motion.png");
    Controls ui;Options o;
    ui.m.set(1,2);
    Surface demo;demo.resize(ui.m.width*3,ui.m.height);
    std::fill_n(demo.data,demo.w*demo.h,0xff405263u);s.resize(ui.m.width,ui.m.height);
    for(int pos=0;pos<3;pos++) {
        ui.clear();ui.visible=pos==2?0:1;ui.choosing=pos==1;
        if(pos==0)ui.inform(L"左键摸摸  ·  右键拖动",0,6);
        o.animal=pos==1?2:0; o.view=pos==1?1:0;
        pet.load(sys,o.index(),s.w,ui.m.foot,ui.m.scale,0);
        if(pos==2) {
            pet.d.touch(pet.rig(),Zone::Head,pet.rig().skull.center(),0,true);
            for(int z=0;z<=50;z++)pet.d.advance(0,0,pet.rig(),.02*z);
            ui.pulse(pet.placement.toPixel(pet.rig().skull.center()),.67);
        }
        s.clear();pet.draw(s);ui.draw(sys,s,o,pet,1.);put(demo,s,pos*s.w,0);
        outputPNG(sys,s,L"sample"+std::to_wstring(pos)+L".png");
    }
    outputPNG(sys,demo,L"controls.png");
    return 0;
 }catch(std::exception& e){printf("ERROR %s\n",e.what());return 1;}
}
