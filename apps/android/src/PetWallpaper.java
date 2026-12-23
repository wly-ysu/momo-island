package com.momodaopet.island;

import android.service.wallpaper.WallpaperService;
import android.app.*;
import android.content.*;
import android.content.res.AssetFileDescriptor;
import android.graphics.*;
import android.media.*;
import android.os.*;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.*;
import java.io.*;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import static java.lang.Math.*;

public final class PetWallpaper extends WallpaperService {
    static final String TAG="MomoIsland";
    @Override public Engine onCreateEngine(){return new Live();}

    private final class Live extends Engine implements SharedPreferences.OnSharedPreferenceChangeListener {
        final HandlerThread worker=new HandlerThread("IslandRender",android.os.Process.THREAD_PRIORITY_DISPLAY);
        Handler rendering;
        SharedPreferences preferences;
        volatile boolean dead=false;
        volatile boolean hasSurface=false;
        volatile boolean visible=false;
        SurfaceHolder holder;
        int w,h,sx,sy,k,n;
        float xOffset=.5f,yOffset=.5f;
        Scene scene;
        Renderer renderer;
        CanvasPet cpu;
        boolean shouldRender,dirty=true;
        MediaPlayer player;
        boolean ready=false,voiceEnabled=false,talking=false;
        long lastTouch=-10000,downAt=-10000;
        int engineErrors=0;
        final Runnable onFrame=this::frame;
        final Runnable idle=()->{if(!visible){freeGraphics();releaseAudio();}};
        @Override public void onCreate(SurfaceHolder surface) {
            super.onCreate(surface);
            worker.start();rendering=new Handler(worker.getLooper());
            preferences=getSharedPreferences(HomeActivity.PREFS,MODE_PRIVATE);
            preferences.registerOnSharedPreferenceChangeListener(this);
            setTouchEventsEnabled(true);
            setOffsetNotificationsEnabled(true);
            rendering.post(this::loadSettings);
        }
        @Override public void onSharedPreferenceChanged(SharedPreferences prefs,String key){
            if(!dead&&"stamp".equals(key))rendering.post(this::loadSettings);
        }
        void loadSettings(){
            k=max(0,min(4,preferences.getInt("animal",0)));
            n=max(0,min(9,preferences.getInt("view",0)));
            voiceEnabled=preferences.getBoolean("voice",false);
            releaseAudio();dirty=true;request();
        }
        @Override public void onSurfaceCreated(SurfaceHolder surface){
            super.onSurfaceCreated(surface);hasSurface=true;
            rendering.post(()->{holder=surface;engineErrors=0;loadSettings();});
        }
        @Override public void onSurfaceChanged(SurfaceHolder surface,int format,int width,int height){
            super.onSurfaceChanged(surface,format,width,height);
            DisplayMetrics dm=new DisplayMetrics();
            Context context=Build.VERSION.SDK_INT>=30?getDisplayContext():PetWallpaper.this;
            WindowManager wm=(WindowManager)context.getSystemService(Context.WINDOW_SERVICE);
            wm.getDefaultDisplay().getRealMetrics(dm);
            rendering.post(()->{
                if(dead||!hasSurface)return;
                if(w!=width||h!=height){freeGraphics();}
                w=width;h=height;holder=surface;
                sx=dm.widthPixels;sy=dm.heightPixels;
                dirty=true;request();
            });
        }
        @Override public void onSurfaceRedrawNeeded(SurfaceHolder surface){
            super.onSurfaceRedrawNeeded(surface);if(rendering!=null)rendering.post(this::request);
        }
        @Override public void onOffsetsChanged(float x,float y,float stepX,float stepY,int px,int py){
            if(dead||rendering==null)return;
            rendering.post(()->{
                if(xOffset==x&&yOffset==y)return;
                xOffset=max(0,min(1,x));yOffset=max(0,min(1,y));dirty=true;
                if(visible)request();
            });
        }
        @Override public void onVisibilityChanged(boolean shown){
            visible=shown;
            if(dead||rendering==null)return;
            rendering.post(()->{
                rendering.removeCallbacks(idle);rendering.removeCallbacks(onFrame);
                if(visible)request();
                else{
                    if(scene!=null){scene.pressed=false;scene.lastContact=-60000;}
                    releaseAudio();rendering.postDelayed(idle,3200);
                }
            });
        }
        @Override public void onTouchEvent(MotionEvent event) {
            if(!visible||dead||rendering==null||!hasSurface)return;
            final int action=event.getActionMasked();
            if(action==MotionEvent.ACTION_POINTER_DOWN||event.getPointerCount()>1&&action==MotionEvent.ACTION_MOVE)return;
            final float x=event.getX(),y=event.getY();
            final long stamp=event.getEventTime();
            rendering.post(()->{
                if(scene==null||!visible||dead||!hasSurface)return;
                if(action==MotionEvent.ACTION_DOWN)downAt=stamp;
                boolean over=scene.touch(action,x,y,stamp);
                if(over)lastTouch=stamp;
                if(action!=MotionEvent.ACTION_MOVE)request();
            });
        }
        @Override public Bundle onCommand(String action,int x,int y,int z,Bundle data,boolean sync) {
            if(!dead && visible && rendering!=null && WallpaperManager.COMMAND_TAP.equals(action)){
                // Some launchers relay taps in place of a complete gesture stream.
                long now=SystemClock.uptimeMillis();
                rendering.post(()->{
                    if(scene==null||!visible||dead||now-lastTouch<340)return;
                    if(scene.touch(MotionEvent.ACTION_DOWN,x,y,now)){
                        lastTouch=now;scene.touch(MotionEvent.ACTION_UP,x,y,now);request();
                    }
                });
            }
            return null;
        }
        @Override public WallpaperColors onComputeColors() {
            return new WallpaperColors(Color.valueOf(0xFFAC7446),Color.valueOf(0xFF73543A),Color.valueOf(0xFFEDD8B7));
        }
        void request(){
            if(dead||!hasSurface||w<2||h<2)return;
            rendering.removeCallbacks(onFrame);shouldRender=true;rendering.post(onFrame);
        }
        void setup()throws Exception {
            if(scene==null)scene=new Scene(getAssets());
            int vw=sx>0&&w>sx*1.15f&&h>=sy*.93f?min(sx,w):w;
            int vh=sy>0&&h>sy*1.15f&&w>=sx*.93f?min(sy,h):h;
            if(isPreview()){vw=w;vh=h;}
            boolean changed=scene.configure(k,n,w,h,vw,vh,(w-vw)*xOffset,(h-vh)*yOffset);
            if(renderer==null && cpu==null) {
                if(engineErrors>=2)cpu=new CanvasPet(scene);
                else{renderer=new Renderer(scene);renderer.attach(holder.getSurface());}
            }
            if(renderer!=null)renderer.configure(w,h,changed);
            else cpu.prepare();
            dirty=false;
        }
        void frame(){
            if(dead||(!shouldRender&&!visible)||!hasSurface||holder==null||!holder.getSurface().isValid())return;
            shouldRender=false;
            long now=SystemClock.uptimeMillis();
            try{
                if(dirty||scene==null||renderer==null&&cpu==null)setup();
                long next=scene.tick(now);
                if(renderer!=null)renderer.render(now);else cpu.draw(holder,now);
                sound(now);
                if(visible&&!dead&&hasSurface){
                    long elapsed=SystemClock.uptimeMillis()-now;
                    rendering.postDelayed(onFrame,max(6,next-elapsed));
                }
            }catch(Exception|OutOfMemoryError ex){
                Log.w(TAG,"Wallpaper surface unavailable, trying a fresh local renderer",ex);
                engineErrors++;freeGraphics();releaseAudio();
                if(!dead&&hasSurface&&engineErrors<=3){shouldRender=true;rendering.postDelayed(onFrame,220);}
            }
        }
        void sound(long now){
            boolean play=voiceEnabled&&visible&&scene.pressed&&now-downAt>175&&now-lastTouch<850;
            if(!play&&player==null)return;
            if(!play&&now-lastTouch>215){
                if(talking){try{player.pause();}catch(IllegalStateException ignored){}talking=false;}
                if(now-lastTouch>4500)releaseAudio();
                return;
            }
            if(!play)return;
            if(player==null){
                AudioManager audio=(AudioManager)getSystemService(AUDIO_SERVICE);
                if(audio==null||audio.getRingerMode()!=AudioManager.RINGER_MODE_NORMAL||audio.isMusicActive())return;
                try(AssetFileDescriptor media=getAssets().openFd("www/assets/"+scene.key+".mp3")){
                    MediaPlayer next=new MediaPlayer();player=next;ready=false;
                    next.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                    next.setDataSource(media.getFileDescriptor(),media.getStartOffset(),media.getLength());
                    next.setVolume(.35f,.35f);next.setLooping(true);
                    next.setOnPreparedListener(p->{if(p==player)ready=true;});
                    next.setOnErrorListener((p,what,extra)->{if(p==player)releaseAudio();return true;});
                    next.prepareAsync();
                }catch(IOException|RuntimeException ex){releaseAudio();voiceEnabled=false;}
            }else if(ready&&!talking){
                try{player.start();talking=true;}catch(IllegalStateException ex){releaseAudio();}
            }
        }
        void releaseAudio(){
            talking=false;ready=false;
            if(player!=null){player.release();player=null;}
        }
        void freeGraphics(){
            if(renderer!=null){renderer.release();renderer=null;}
            if(cpu!=null){cpu.close();cpu=null;}
            dirty=true;
        }
        void clear(boolean permanently) {
            if(rendering==null)return;
            CountDownLatch done=new CountDownLatch(1);
            rendering.removeCallbacksAndMessages(null);
            rendering.post(()->{
                try{freeGraphics();releaseAudio();holder=null;w=h=0;if(permanently)scene=null;}
                finally{done.countDown();}
            });
            try{done.await(800,TimeUnit.MILLISECONDS);}catch(InterruptedException ex){Thread.currentThread().interrupt();}
        }
        @Override public void onSurfaceDestroyed(SurfaceHolder surface){
            hasSurface=false;clear(false);super.onSurfaceDestroyed(surface);
        }
        @Override public void onDestroy(){
            dead=true;visible=false;hasSurface=false;
            if(preferences!=null)preferences.unregisterOnSharedPreferenceChangeListener(this);
            clear(true);worker.quitSafely();super.onDestroy();
        }
    }
}
