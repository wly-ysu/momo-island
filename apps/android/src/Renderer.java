package com.momodaopet.island;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.opengl.*;
import android.os.SystemClock;
import android.view.Surface;
import java.io.*;
import java.util.HashMap;
import static java.lang.Math.*;
import static android.opengl.EGL14.*;
import static android.opengl.GLES20.*;

/** GLES objects live exclusively on the wallpaper render thread. */
final class Renderer {
    final Scene s;
    EGLDisplay display=EGL_NO_DISPLAY;
    EGLContext context=EGL_NO_CONTEXT;
    EGLSurface window=EGL_NO_SURFACE;
    int width,height,program;
    final int[] textures=new int[3];
    final String[] imageNames=new String[3];
    final HashMap<String,Integer> uniforms=new HashMap<>();
    static void require(boolean ok,String where){if(!ok)throw new IllegalStateException(where+" EGL="+eglGetError());}
    static int compile(int kind,String src){
        int sh=glCreateShader(kind);glShaderSource(sh,src);glCompileShader(sh);
        int[] done={0};glGetShaderiv(sh,GL_COMPILE_STATUS,done,0);
        if(done[0]==0)throw new IllegalStateException("GL shader "+glGetShaderInfoLog(sh));
        return sh;
    }
    Renderer(Scene scene){s=scene;}
    int u(String name){
        Integer loc=uniforms.get(name);
        if(loc==null){loc=glGetUniformLocation(program,name);uniforms.put(name,loc);}
        return loc;
    }
    void attach(Surface surface)throws IOException{
        display=eglGetDisplay(EGL_DEFAULT_DISPLAY);require(display!=EGL_NO_DISPLAY,"display");
        int[] ver=new int[2];require(eglInitialize(display,ver,0,ver,1),"init");
        int[] opts={EGL_RENDERABLE_TYPE,EGL_OPENGL_ES2_BIT,EGL_SURFACE_TYPE,EGL_WINDOW_BIT,
            EGL_RED_SIZE,8,EGL_GREEN_SIZE,8,EGL_BLUE_SIZE,8,EGL_DEPTH_SIZE,0,EGL_NONE};
        EGLConfig[] configs=new EGLConfig[1];int[] n=new int[1];
        require(eglChooseConfig(display,opts,0,configs,0,1,n,0)&&n[0]>0,"config");
        context=eglCreateContext(display,configs[0],EGL_NO_CONTEXT,new int[]{EGL_CONTEXT_CLIENT_VERSION,2,EGL_NONE},0);
        require(context!=EGL_NO_CONTEXT,"context");
        window=eglCreateWindowSurface(display,configs[0],surface,new int[]{EGL_NONE},0);require(window!=EGL_NO_SURFACE,"window");
        require(eglMakeCurrent(display,window,window,context),"current");
        int vs=compile(GL_VERTEX_SHADER,s.shader("animal.vert")),fs=compile(GL_FRAGMENT_SHADER,s.shader("animal.frag"));
        program=glCreateProgram();glAttachShader(program,vs);glAttachShader(program,fs);glLinkProgram(program);
        glDeleteShader(vs);glDeleteShader(fs);int[] ok={0};glGetProgramiv(program,GL_LINK_STATUS,ok,0);
        if(ok[0]!=GL_TRUE)throw new IllegalStateException(glGetProgramInfoLog(program));
        glUseProgram(program);
        String[] at={"point","skin","features","coat"};int[] sizes={3,4,2,3};int offset=0;
        for(int i=0;i<4;i++){
            int loc=glGetAttribLocation(program,at[i]);require(loc>=0,"attribute");
            glEnableVertexAttribArray(loc);s.vertices.position(offset);glVertexAttribPointer(loc,sizes[i],GL_FLOAT,false,48,s.vertices);
            offset+=sizes[i];
        }
        s.vertices.position(0);
        glGenTextures(3,textures,0);
        String[] names={"awake","resting","tall"};
        for(int i=0;i<3;i++){
            glActiveTexture(GL_TEXTURE0+i);glBindTexture(GL_TEXTURE_2D,textures[i]);
            glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_WRAP_S,GL_CLAMP_TO_EDGE);
            glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_WRAP_T,GL_CLAMP_TO_EDGE);
            glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_MIN_FILTER,GL_LINEAR);
            glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_MAG_FILTER,GL_LINEAR);
            glUniform1i(u(names[i]),i);
        }
        glDisable(GL_BLEND);glDisable(GL_DEPTH_TEST);glDisable(GL_CULL_FACE);
    }
    void texture(int which,String name)throws IOException{
        if(name.equals(imageNames[which]))return;
        glActiveTexture(GL_TEXTURE0+which);glBindTexture(GL_TEXTURE_2D,textures[which]);
        if(name.isEmpty()){
            glTexImage2D(GL_TEXTURE_2D,0,GL_RGB,1,1,0,GL_RGB,GL_UNSIGNED_BYTE,null);
        }else try(InputStream in=s.files.open("www/assets/"+name+".webp")){
            Bitmap bmp=BitmapFactory.decodeStream(in);
            if(bmp==null)throw new IOException("decode "+name);
            try{GLUtils.texImage2D(GL_TEXTURE_2D,0,bmp,0);}finally{bmp.recycle();}
        }
        imageNames[which]=name;
    }
    void configure(int w,int h,boolean changed)throws IOException{
        width=w;height=h;glViewport(0,0,w,h);
        if(changed||imageNames[0]==null){
            texture(0,s.tag);texture(1,s.view==0?s.key+"-closed":"");
            texture(2,s.vertical?"blanket":"room-tall");
            glUniform4fv(u("eyes"),1,s.eyes,0);glUniform4fv(u("lids"),1,s.lid,0);
            glUniform2f(u("pivot"),s.skull[0],s.skull[1]+(s.view==9?10:45));
            glUniform2fv(u("muzzle"),1,s.nose,0);
            glUniform4f(u("mode"),s.edge,s.view==0?0:1,s.vertical?1:0,1);
            glUniform2f(u("size"),s.vertical?941:1672,s.vertical?1672:941);
            int err=glGetError();if(err!=GL_NO_ERROR)throw new IllegalStateException("texture error "+err);
        }
        glUniform4f(u("view"),s.left,s.top,s.spanX,s.spanY);
    }
    static float wave(float t){return (float)sin(t);}
    static float smooth(float x){x=Scene.limited(x,0,1);return x*x*(3-2*x);}
    void render(long now){
        float age=(now-s.origin)/1000f;
        float time=age%1600;
        float f=s.amount;
        float tilt=s.view==0?1:.72f;
        boolean dog=s.animal==2,bunny=s.animal==4;
        float chin=s.zone==Scene.CHIN?.068f:0;
        float roll=(dog?.1f:.078f)*s.lookX+.035f*wave(time*2.7f)*f+.006f*wave(time);
        glUniform3f(u("angles"),(f*(.052f+chin)-s.lookY*.051f)*tilt,-.07f*s.lookX*tilt,roll*tilt);
        float w=dog?6.9f:bunny?9.8f:3.6f;
        float wag=(bunny?1.1f:3)+(dog?14:bunny?2:6)*f+(bunny?8:22)*s.joy;
        glUniform4f(u("movement"),time*w+.36f*wave(1.7f*time),wag,s.arch*(.78f+.3f*wave(time*3.73f)),0);
        glUniform3f(u("shift"),s.lookX*8+5*f*wave(2.68f*time),f*(7+5*wave(time*2.74f))+s.lookY*5,10*f);
        float beat=time*s.pace+.10f*wave(time*.9f);
        float puff=wave(beat)+.12f*wave(beat*2);
        float since=(time+3)%6.4f;
        float flick=since>.47f?0:(float)(sin(14*since)*exp(-3*since))*(dog||bunny?.09f:.20f);
        float relax=(dog||bunny?-.029f:.042f)*f;
        boolean left=((int)((time+3)/6.4f)&1)==0;
        glUniform4f(u("muscles"),puff,relax+(left?flick:0),relax+(!left?flick:0),bunny?2.7f*wave(time*12):.6f*wave(time*4));
        glUniform3f(u("traits"),s.skull[1]-(dog||bunny?95:83),dog&&s.view==0?4*wave(time*14)*(f+.28f):0,
            wave(time*4.4f)*f*((dog||bunny?2:3.7f)+(s.zone==Scene.PAW?3:0)));
        float cycle=((now-s.origin+1500)%5360)/1000f;
        float blink=smooth(cycle/.118f)*smooth((.407f-cycle)/.22f);
        glUniform1f(u("blink"),max(blink,smooth((f-.05f)/.85f)));
        glUniform2f(u("gaze"),s.lookX*(bunny?.04f:.125f),s.lookY*.085f);
        glUniform3f(u("touch"),s.pointX,s.pointY,s.pressed?min(1,s.speed+.18f*f):0);
        glDrawElements(GL_TRIANGLES,s.count,GL_UNSIGNED_SHORT,s.triangles);
        if(!eglSwapBuffers(display,window))throw new IllegalStateException("swap "+eglGetError());
    }
    void release(){
        if(display==EGL_NO_DISPLAY)return;
        eglMakeCurrent(display,EGL_NO_SURFACE,EGL_NO_SURFACE,EGL_NO_CONTEXT);
        if(context!=EGL_NO_CONTEXT)eglDestroyContext(display,context);
        if(window!=EGL_NO_SURFACE)eglDestroySurface(display,window);
        eglTerminate(display);eglReleaseThread();
        display=EGL_NO_DISPLAY;context=EGL_NO_CONTEXT;window=EGL_NO_SURFACE;
    }
}
