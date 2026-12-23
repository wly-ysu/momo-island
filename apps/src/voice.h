#pragma once
#include "pet.h"
namespace momo {
// One local voice, no permanent audio device, no change to the system mixer.
class Voice {
    static constexpr int rate=24000, chunk=480, count=5;
    HWAVEOUT stream=nullptr;
    struct Packet {WAVEHDR hdr{};int16_t data[chunk]{};bool sent=false;};
    Packet queue[count]{};
    int next=0,lastKey=-1;
    const int16_t* sound=nullptr;
    int samples=0,cursor=0;
    unsigned seed=911;
    float noise=0, envelope=0,air=0;
    double failedAt=-1000;
    bool start(){
        WAVEFORMATEX fmt{WAVE_FORMAT_PCM,1,rate,rate*2,2,16,0};
        if(waveOutOpen(&stream,WAVE_MAPPER,&fmt,0,0,CALLBACK_NULL)!=MMSYSERR_NOERROR){stream=nullptr;return false;}
        for(auto& q:queue){
            q.hdr={};q.hdr.lpData=reinterpret_cast<LPSTR>(q.data);
            q.hdr.dwBufferLength=sizeof(q.data);
            if(waveOutPrepareHeader(stream,&q.hdr,sizeof(WAVEHDR))!=MMSYSERR_NOERROR){stop();return false;}
        }
        return true;
    }
public:
    ~Voice(){stop();}
    Voice()=default;Voice(const Voice&)=delete;Voice& operator=(const Voice&)=delete;
    bool active()const{return stream!=nullptr;}
    void stop(){
        if(stream){
            waveOutReset(stream);
            for(auto& q:queue){
                if(q.hdr.dwFlags&WHDR_PREPARED)waveOutUnprepareHeader(stream,&q.hdr,sizeof(WAVEHDR));
                q.sent=false;
            }
            waveOutClose(stream);stream=nullptr;
        }
        next=0;cursor=0;noise=envelope=air=0;
    }
    void select(int k){
        if(k==lastKey)return;
        stop();Blob b(1300+k);
        unsigned hz=0;memcpy(&hz,b.ptr,sizeof(hz));
        if(hz!=rate||b.n<1000)throw std::runtime_error("bad voice");
        samples=int(b.n-4)/2;
        sound=reinterpret_cast<const int16_t*>(b.ptr+4);
        lastKey=k;
    }
    void synth(int16_t* dst,int n,float level,float rustle) {
        for(int i=0;i<n;i++){
            envelope+=(level-envelope)*(level>envelope?.0015f:.00079f);
            air+=(rustle-air)*.0019f;
            seed=seed*1664525u+1013904223u;
            noise+=.19f*((float(seed>>16)-32768.f)-noise);
            float value=sound[cursor++]*envelope+noise*air;
            if(cursor>=samples)cursor=0;
            dst[i]=int16_t(clamp(value,-32760.f,32760.f));
        }
    }
    bool pump(const Pet& p,int volume,double now){
        if(volume==0){stop();return true;}
        const bool pressing=p.d.down;
        if(!pressing && !stream)return true;
        if(now-failedAt<2.0)return false;
        select(p.key);
        if(!stream && !start()){failedAt=now;return false;}
        int pending=0;
        for(auto& q:queue)if(q.sent && !(q.hdr.dwFlags&WHDR_DONE))pending++;
        float strength=pressing?volume*.01f:0.f;
        while(pending<4 && (pressing||envelope>.001f||air>.001f)){
            Packet& q=queue[next];
            if(q.sent && !(q.hdr.dwFlags&WHDR_DONE))break;
            float breath=.92f+.08f*p.d.breath;
            synth(q.data,chunk,strength*breath,strength*.098f*p.d.speed);
#ifdef MOMO_TEST_SILENT_OUTPUT
            // The conformance binary exercises the physical driver using silence.
            std::memset(q.data,0,sizeof(q.data));
#endif
            if(waveOutWrite(stream,&q.hdr,sizeof(WAVEHDR))!=MMSYSERR_NOERROR){stop();failedAt=now;return false;}
            q.sent=true;
            pending++;
            next=(next+1)%count;
        }
        if(pending==0 && !pressing)stop();
        return true;
    }
};
}
