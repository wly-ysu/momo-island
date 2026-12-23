package com.momodaopet.island;

import android.graphics.*;
import android.view.SurfaceHolder;
import java.io.*;
import static java.lang.Math.*;

/** Fallback for older GPU drivers. Project the same weighted joints on the CPU. */
final class CanvasPet {
    final Scene s;
    final Paint paint=new Paint(Paint.FILTER_BITMAP_FLAG|Paint.ANTI_ALIAS_FLAG);
    Bitmap photo,closed,room;
    String tag;
    static final int X=60,Y=44;
    final float[] points=new float[(X+1)*(Y+1)*2];
    final int[] samples=new int[(X+1)*(Y+1)];
    CanvasPet(Scene state){s=state;}
    Bitmap read(String name)throws IOException{
        try(InputStream in=s.files.open("www/assets/"+name+".webp")){
            Bitmap bmp=BitmapFactory.decodeStream(in);if(bmp==null)throw new IOException("missing image");return bmp;
        }
    }
    void prepare()throws IOException{
        if(s.tag.equals(tag))return;
        close();
        photo=read(s.tag);closed=s.view==0?read(s.key+"-closed"):null;
        room=read(s.vertical?"blanket":"room-tall");
        for(int y=0;y<=Y;y++)for(int x=0;x<=X;x++){
            int gx=s.vertical?round((s.xs.length-3)*y/(float)Y):round((s.xs.length-3)*x/(float)X);
            int gy=s.vertical?round((s.ys.length-3)*x/(float)X):round((s.ys.length-3)*y/(float)Y);
            samples[y*(X+1)+x]=(s.xs.length*(gy+1)+gx+1)*12;
        }
        tag=s.tag;
    }
    void draw(SurfaceHolder h,long now){
        Canvas c=h.lockCanvas();if(c==null)return;
        try{
            int w=c.getWidth(),height=c.getHeight();
            c.drawBitmap(room,null,new Rect(0,0,w,height),paint);
            float t=(now-s.origin)*.001f,breath=(float)sin(t*s.pace);
            float pitch=.065f*s.lookY,turn=.07f*s.lookX;
            float cp=(float)cos(pitch),sp=(float)sin(pitch),ct=(float)cos(turn),st=(float)sin(turn);
            for(int j=0;j<=Y;j++)for(int i=0;i<=X;i++){
                int p=j*(X+1)+i,m=samples[p];
                float x=i*(s.vertical?941:1672)/(float)X,y=j*(s.vertical?1672:941)/(float)Y;
                float head=s.vertices.get(m+3),body=s.vertices.get(m+5),tail=s.vertices.get(m+9),tip=s.vertices.get(m+10);
                float z=s.vertices.get(m+2)-35,f=1-z/2250f;
                float dx=(x-s.skull[0])*f,dy=(y-s.skull[1])*f;
                float u=dx*ct+z*st,depth=z*ct-dx*st;
                float v=dy*cp+depth*sp;
                z+=(depth*cp-dy*sp-z)*head;
                dx+=(u-dx+7*s.lookX)*head;dy+=(v-dy-8*s.amount)*head;
                dy-=breath*(6*body+2*head)+11*s.arch*body;
                dy+=tail*tip*(3+s.joy*28)*sin(t*5.4-2*tip);
                z+=body*12*breath;f=1/(1-z/2250f);
                points[2*p]=(dx*f+s.skull[0]-s.left)*s.zoom;
                points[2*p+1]=(dy*f+s.skull[1]-s.top)*s.zoom;
                if(i==0)points[2*p]=min(0,points[2*p]);
                if(i==X)points[2*p]=max(w,points[2*p]);
                if(j==0)points[2*p+1]=min(0,points[2*p+1]);
                if(j==Y)points[2*p+1]=max(height,points[2*p+1]);
            }
            c.drawBitmapMesh(photo,X,Y,points,0,null,0,paint);
            if(closed!=null){
                float age=((now-s.origin+1500)%5360)*.001f;
                float blend=max(s.amount,Renderer.smooth(age/.14f)*Renderer.smooth((.42f-age)/.24f));
                if(blend>.05f){
                    c.save();Path eyes=new Path();
                    for(int j=0;j<4;j+=2)eyes.addOval(new RectF((s.eyes[j]-60-s.left)*s.zoom,(s.eyes[j+1]-55-s.top)*s.zoom,
                           (s.eyes[j]+60-s.left)*s.zoom,(s.eyes[j+1]+52-s.top)*s.zoom),Path.Direction.CW);
                    c.clipPath(eyes);paint.setAlpha(min(255,round(blend*255)));
                    c.drawBitmapMesh(closed,X,Y,points,0,null,0,paint);
                    paint.setAlpha(255);c.restore();
                }
            }
        }finally{h.unlockCanvasAndPost(c);}
    }
    void close(){
        if(photo!=null)photo.recycle();if(closed!=null)closed.recycle();if(room!=null)room.recycle();
        photo=closed=room=null;tag=null;
    }
}
