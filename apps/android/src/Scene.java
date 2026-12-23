package com.momodaopet.island;

import android.content.res.AssetManager;
import android.os.SystemClock;
import android.view.MotionEvent;
import org.json.*;
import java.io.*;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import static java.lang.Math.*;

/** Geometry is measured in the source camera, never in fixed phone pixels. */
final class Scene {
    static final int FACE=1,EAR=2,BACK=3,BELLY=4,TAIL=5,PAW=6,CHIN=7;
    final AssetManager files;
    final JSONArray poses;
    final float[] xs,ys;
    final ShortBuffer triangles;
    final int count;
    FloatBuffer vertices;
    String tag,key;
    float[] skull,eyes,lid,nose,frame,belly;
    float[][] tail,body,ears,paws;
    float pace,edge;
    int animal=-1,view=-1;
    boolean vertical;
    float width,height,spanX,spanY,left,top,zoom,offsetX,offsetY;
    float pointX,pointY,speed,joy,amount,arch,lookX,lookY;
    int zone=0;
    boolean pressed=false;
    long lastAction=-60000,lastContact=-60000,lastTick=0;
    final long origin=SystemClock.uptimeMillis();
    static byte[] read(AssetManager fm,String name)throws IOException {
        try(InputStream in=fm.open("native/"+name);ByteArrayOutputStream dst=new ByteArrayOutputStream()){
            byte[] tmp=new byte[16384];int n;
            while((n=in.read(tmp))>0)dst.write(tmp,0,n);
            return dst.toByteArray();
        }
    }
    String shader(String file)throws IOException{return new String(read(files,file),StandardCharsets.UTF_8);}
    static float[] nums(JSONArray a)throws JSONException{
        float[] out=new float[a.length()];
        for(int i=0;i<out.length;i++)out[i]=(float)a.getDouble(i);
        return out;
    }
    static float[][] lists(JSONArray a)throws JSONException{
        float[][] out=new float[a.length()][];
        for(int i=0;i<out.length;i++)out[i]=nums(a.getJSONArray(i));
        return out;
    }
    Scene(AssetManager input)throws IOException,JSONException{
        files=input;
        JSONObject root=new JSONObject(shader("rigs.json"));
        poses=root.getJSONArray("defs");xs=nums(root.getJSONArray("xs"));ys=nums(root.getJSONArray("ys"));
        int n=xs.length;count=(n-1)*(ys.length-1)*6;
        triangles=ByteBuffer.allocateDirect(count*2).order(ByteOrder.nativeOrder()).asShortBuffer();
        for(int j=1;j<ys.length;j++)for(int i=1;i<n;i++){
            int p=j*n+i,m=p-n;
            triangles.put((short)(m-1)).put((short)m).put((short)p).put((short)(m-1)).put((short)p).put((short)(p-1));
        }
        triangles.position(0);
        vertices=ByteBuffer.allocateDirect(xs.length*ys.length*12*4).order(ByteOrder.nativeOrder()).asFloatBuffer();
    }
    boolean configure(int k,int wanted,int sw,int sh,int vw,int vh,float shiftX,float shiftY)throws IOException,JSONException{
        boolean upright=wanted==9&&vw<vh*.94f;
        boolean changed=k!=animal||wanted!=view||vertical!=upright;
        if(changed){
            JSONObject def=poses.getJSONObject(k*11+(upright?10:wanted));
            String texture=def.getString("tag");
            byte[] data=read(files,texture+".bin");
            if(data.length!=11*xs.length*ys.length)throw new IOException("mesh length");
            vertices.clear();int p=0;
            for(float y:ys)for(float x:xs){
                vertices.put(upright?y:x).put(upright?x:y).put(((data[p]&255)+((data[p+1]&255)<<8))/96f);p+=2;
                for(int i=0;i<9;i++)vertices.put((data[p++]&255)/255f);
            }
            vertices.position(0);
            key=def.getString("key");tag=texture;
            animal=k;view=wanted;vertical=upright;
            skull=nums(def.getJSONArray("skull"));eyes=nums(def.getJSONArray("eyes"));lid=nums(def.getJSONArray("lid"));
            nose=nums(def.getJSONArray("nose"));frame=nums(def.getJSONArray("frame"));
            tail=lists(def.getJSONArray("tail"));paws=lists(def.getJSONArray("paws"));body=lists(def.getJSONArray("body"));ears=lists(def.getJSONArray("ears"));
            belly=def.has("belly")?nums(def.getJSONArray("belly")):new float[]{0,0,1,1};
            edge=def.getInt("edge");pace=(float)def.getDouble("pace");
            amount=arch=joy=speed=0;pointX=skull[0];pointY=skull[1];zone=0;lastContact=-60000;pressed=false;
        }
        width=vw;height=vh;offsetX=shiftX;offsetY=shiftY;
        float cx,cy;
        if(view==0){
            float headSpan=k==4?662:k==2?615:k==1?563:525;
            zoom=min(vw/headSpan,vh/976f);
            cx=836;cy=493;
        }else if(vertical){
            zoom=min(vw/(frame[1]+62),vh*.78f/(frame[2]-60));
            cx=frame[0];cy=(frame[2]+62)*.5f+.025f*vh/zoom;
        }else{
            // Preserve fractional scale on short landscape displays.
            zoom=min(vw/(frame[1]+28),vh/(view==9?795f:931f));
            cx=frame[0];cy=view==9?529:484;
            if(vh>vw*1.32f)cy+=.015f*vh/zoom;
        }
        // A launcher may ask for a scrolling surface wider than the visible display.
        // Offset the camera together with that surface so a nose stays under the finger.
        left=cx-(vw*.5f+shiftX)/zoom;top=cy-(vh*.5f+shiftY)/zoom;
        spanX=sw/zoom;spanY=sh/zoom;return changed;
    }
    static float sq(float a){return a*a;}
    static float limited(float a,float low,float high){return max(low,min(high,a));}
    static float d(float[] o,float x,float y){
        float dx=x-o[0],dy=y-o[1];
        if(o.length>4){float s=(float)sin(o[4]),c=(float)cos(o[4]),ox=dx;dx=dx*c+s*dy;dy=c*dy-s*ox;}
        return sq(dx/o[2])+sq(dy/o[3]);
    }
    static float nearest(float[][] items,float x,float y){
        float best=100;for(float[] item:items)best=min(best,d(item,x,y));return best;
    }
    int hit(float x,float y){
        for(int i=1;i<tail.length;i++){
            float[] a=tail[i-1],b=tail[i];
            float dx=b[0]-a[0],dy=b[1]-a[1],px=x-a[0],py=y-a[1];
            float t=limited((px*dx+py*dy)/max(1,sq(dx)+sq(dy)),0,1);
            float r=a[2]+(b[2]-a[2])*t;
            if(sq(px-t*dx)+sq(py-t*dy)<sq(r*1.25f+11/zoom))return TAIL;
        }
        float h=d(skull,x,y);
        if(h<.16f)return FACE;
        if(nearest(ears,x,y)<1.32f)return EAR;
        if(h<1.31f)return nose[1]>0&&y>nose[1]+19?CHIN:FACE;
        if(nearest(paws,x,y)<1.35f)return PAW;
        if(view==9&&d(belly,x,y)<1.28f)return BELLY;
        if(nearest(body,x,y)<1.29f)return BACK;
        return 0;
    }
    boolean touch(int action,float sx,float sy,long ms){
        if(view<0)return false;
        if(action==MotionEvent.ACTION_CANCEL||action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_POINTER_UP){
            if(pressed)lastContact=ms;pressed=false;return false;
        }
        if(action!=MotionEvent.ACTION_DOWN&&action!=MotionEvent.ACTION_MOVE)return false;
        float x=left+(sx+offsetX)/zoom,y=top+(sy+offsetY)/zoom;
        int z=hit(x,y);if(z==0){pressed=false;return false;}
        if(pressed&&ms-lastAction<160)speed=max(speed,limited((float)hypot(pointX-x,pointY-y)/(max(6,ms-lastAction)*1.5f),0,1));
        zone=z;pointX=x;pointY=y;lastAction=lastContact=ms;pressed=true;return true;
    }
    long tick(long now){
        if(pressed&&now-lastAction>2000)pressed=false;
        float dt=lastTick>0?limited((now-lastTick)*.001f,.001f,.16f):.025f;lastTick=now;
        if(pressed)lastContact=now;
        float target=now-lastContact<480?1:0;
        amount+=(target-amount)*(1-(float)exp(-dt*(target>0?7.6:3.1)));
        joy+=((zone==TAIL?target:0)-joy)*(1-(float)exp(-dt*6));
        arch+=((zone==BACK||zone==BELLY?target:0)-arch)*(1-(float)exp(-dt*5));
        speed*=exp(-dt*6);
        float ease=1-(float)exp(-dt*7.2);
        lookX+=(limited((pointX-skull[0])/197,-1,1)*amount-lookX)*ease;
        lookY+=(limited((pointY-skull[1])/177,-1,1)*amount-lookY)*ease;
        long beat=(now-origin+1500)%5360;
        return pressed||amount>.025||joy>.04||arch>.04?33:beat<550?39:92;
    }
}
