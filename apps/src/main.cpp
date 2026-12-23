#include "window.h"
using namespace momo;
static int selfTest(const System& sys){
    App app(sys,true);app.begin();
    if(IsWindowVisible(app.hwnd)||!app.frame.w||!app.frame.h)return 10;
    auto p=app.pet.placement.toPixel(app.pet.rig().skull.center());
    if(app.at(p)!=Zone::Head)return 11;
    auto clickPoint=MAKELPARAM(iround(p.x),iround(p.y));
    SendMessageW(app.hwnd,WM_LBUTTONDOWN,MK_LBUTTON,clickPoint);
    SendMessageW(app.hwnd,WM_MOUSEMOVE,MK_LBUTTON,MAKELPARAM(iround(p.x+6),iround(p.y+4)));
    if(!app.pet.d.down||app.opts.view!=0)return 12;
    SendMessageW(app.hwnd,WM_LBUTTONUP,0,clickPoint);
    app.execute(Flip);if(app.opts.view!=9)return 13;
    app.execute(Pick+2);if(app.opts.animal!=2||app.opts.view!=0)return 14;
    app.execute(Exit);
    return app.hwnd==nullptr?0:15;
}
int WINAPI wWinMain(HINSTANCE,HINSTANCE,LPWSTR args,int) {
    const bool testing=args && !wcscmp(args,L"--check");
    HANDLE unique=nullptr;
    if(!testing){
        unique=CreateMutexW(nullptr,FALSE,MutexName);
        if(unique&&GetLastError()==ERROR_ALREADY_EXISTS){
            for(int i=0;i<30;i++){
                HWND first=FindWindowW(ClassName,nullptr);
                if(first){PostMessageW(first,WakeEvent,0,0);break;}
                Sleep(50);
            }
            CloseHandle(unique);return 0;
        }
    }
    int code=0;
    try{
        System sys;
        if(testing)return selfTest(sys);
        App app(sys);app.begin();
        MSG msg{};
        for(;;){
            int status=GetMessageW(&msg,nullptr,0,0);
            if(status<=0){code=status==-1?1:int(msg.wParam);break;}
            TranslateMessage(&msg);DispatchMessageW(&msg);
        }
    }catch(...){code=3;}
    if(unique)CloseHandle(unique);
    if(!testing&&code)MessageBoxW(nullptr,L"桌宠未能正常运行。请重新打开摸摸岛，如仍有问题，请重新安装。",Product,MB_OK|MB_ICONWARNING);
    return code;
}
