package com.momodaopet.island;

import android.annotation.SuppressLint;
import android.app.*;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.Locale;

/** Offline pet picker. Android renders the actual home background in PetWallpaper. */
public final class HomeActivity extends Activity {
    static final String PREFS="momo_screen";
    static final String[] NAMES={"橘子","糯米","布丁","芋圆","栗子"};
    static final String[] VIEWS={"正面","左前方","左侧","左后方","背面","右后方","右侧","右前方","俯视","翻肚皮"};
    static final String HOST="appassets.androidplatform.net";
    static final String URL="https://"+HOST+"/island/index.html";
    WebView web;
    boolean dialogOpen;
    private static String mime(String file){
        if(file.endsWith(".html"))return "text/html";
        if(file.endsWith(".js"))return "text/javascript";
        if(file.endsWith(".css"))return "text/css";
        if(file.endsWith(".webp"))return "image/webp";
        if(file.endsWith(".svg"))return "image/svg+xml";
        if(file.endsWith(".mp3"))return "audio/mpeg";
        return "application/octet-stream";
    }
    private static WebResourceResponse denied(){
        return new WebResourceResponse("text/plain","utf-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
    }
    private final class LocalFiles extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
        @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest request){
            Uri u=request.getUrl();String path=u.getPath();
            if(!"https".equals(u.getScheme())||!HOST.equals(u.getHost())||path==null||
                    !path.matches("/island/(assets/)?[A-Za-z0-9_-]+\\.[A-Za-z0-9]+"))return denied();
            String name=path.substring("/island/".length());
            try{
                InputStream input=getAssets().open("www/"+name);
                return new WebResourceResponse(mime(name),name.endsWith(".webp")||name.endsWith(".mp3")?null:"UTF-8",input);
            }catch(IOException e){return denied();}
        }
        @Override public void onPageFinished(WebView w,String url){adjustBars();publishInsets(w.getRootWindowInsets());}
        @Override public boolean onRenderProcessGone(WebView w,RenderProcessGoneDetail why) {
            if(web!=null){ ((ViewGroup)web.getParent()).removeView(web);web.destroy();web=null; }
            if(!isFinishing()&&!isDestroyed())recreate();return true;
        }
    }
    public final class Controls {
        @JavascriptInterface public void preview(int k,int v,boolean sound) {
            if(k<0||k>=5||v<0||v>9)return;
            runOnUiThread(()->{
                if(web!=null&&URL.equals(web.getUrl())&&!dialogOpen&&!isFinishing()&&!isDestroyed()) options(k,v,sound);
            });
        }
    }
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private void options(int k,int v,boolean sound) {
        WallpaperManager manager=WallpaperManager.getInstance(this);
        if(!manager.isWallpaperSupported()||!manager.isSetWallpaperAllowed()){
            Toast.makeText(this,"当前系统不允许设置壁纸，仍可在这里抚摸。",Toast.LENGTH_LONG).show();return;
        }
        final SharedPreferences prefs=getSharedPreferences(PREFS,MODE_PRIVATE);
        final ComponentName service=new ComponentName(this,PetWallpaper.class);
        WallpaperInfo wi=null;
        try{wi=manager.getWallpaperInfo();}catch(SecurityException ignored){}
        boolean installed=wi!=null&&wi.getComponent().equals(service);
        LinearLayout opts=new LinearLayout(this);opts.setOrientation(LinearLayout.VERTICAL);
        opts.setPadding(dp(22),dp(12),dp(22),dp(6));
        TextView help=new TextView(this);
        help.setText("在主屏幕没有图标的地方轻点或短距离抚摸。大幅滑动可能会翻页或展开通知栏。");
        help.setTextColor(Color.rgb(90,65,47));help.setTextSize(15);help.setLineSpacing(dp(3),1);
        opts.addView(help);
        CheckBox audio=new CheckBox(this);
        audio.setText("抚摸壁纸时轻声回应");
        audio.setTextColor(Color.rgb(93,55,35));audio.setTextSize(15);audio.setMinHeight(dp(50));
        audio.setChecked(sound&&prefs.getBoolean("voice",false));opts.addView(audio);
        dialogOpen=true;
        AlertDialog d=new AlertDialog.Builder(this,android.R.style.Theme_Material_Light_Dialog_Alert)
            .setTitle(NAMES[k]+"  ·  "+VIEWS[v]).setView(opts)
            .setPositiveButton(installed?"更新壁纸":"预览壁纸",(dialog,id)->{
                prefs.edit().putInt("animal",k).putInt("view",v).putBoolean("voice",audio.isChecked())
                    .putLong("stamp",SystemClock.elapsedRealtime()).apply();
                if(installed){Toast.makeText(this,"已更新主屏幕上的小伙伴",Toast.LENGTH_SHORT).show();return;}
                Intent preview=new Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER);
                preview.putExtra(WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT,service);
                try{startActivity(preview);}
                catch(ActivityNotFoundException|SecurityException e){
                    try{startActivity(new Intent(WallpaperManager.ACTION_LIVE_WALLPAPER_CHOOSER));}
                    catch(RuntimeException unavailable){Toast.makeText(this,"请在系统的动态壁纸菜单中选择「摸摸岛」",Toast.LENGTH_LONG).show();}
                }
            }).setNegativeButton("取消",null).create();
        d.setOnDismissListener(ignored->{dialogOpen=false;adjustBars();});d.show();
    }
    private void adjustBars(){
        if(web==null)return;
        if(Build.VERSION.SDK_INT>=30){
            WindowInsetsController ctl=getWindow().getInsetsController();
            if(ctl!=null){
                ctl.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                ctl.hide(WindowInsets.Type.systemBars());
            }
        }else{
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_LAYOUT_STABLE|
                    View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_FULLSCREEN);
        }
    }
    // Full-bleed photography, while buttons stay outside holes and curved screen edges.
    private void publishInsets(WindowInsets insets){
        if(Build.VERSION.SDK_INT<28||web==null||insets==null||!URL.equals(web.getUrl()))return;
        DisplayCutout cut=insets.getDisplayCutout();
        int left=0,top=0,right=0,bottom=0;
        if(cut!=null){
            left=cut.getSafeInsetLeft();top=cut.getSafeInsetTop();
            right=cut.getSafeInsetRight();bottom=cut.getSafeInsetBottom();
        }
        String sizes="["+left+","+top+","+right+","+bottom+"]";
        web.evaluateJavascript("if(document.documentElement){"+sizes+
            ".forEach((v,i)=>document.documentElement.style.setProperty('--native-'+['left','top','right','bottom'][i],"+
            "Math.ceil(v/window.devicePixelRatio)+'px'));}",null);
    }
    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        if(Build.VERSION.SDK_INT>=28){
            WindowManager.LayoutParams params=getWindow().getAttributes();
            params.layoutInDisplayCutoutMode=Build.VERSION.SDK_INT>=30
                ?WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                :WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(params);
        }
        if(Build.VERSION.SDK_INT>=30)getWindow().setDecorFitsSystemWindows(false);
        try{web=new WebView(this);}catch(RuntimeException ex){
            TextView notice=new TextView(this);notice.setText("请先在系统中启用 Android System WebView，再打开摸摸岛。");
            notice.setTextColor(0xff633f26);notice.setGravity(Gravity.CENTER);notice.setPadding(dp(32),0,dp(32),0);setContentView(notice);return;
        }
        web.setBackgroundColor(0xfff6e2c8);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);web.setHorizontalScrollBarEnabled(false);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setBlockNetworkLoads(true);settings.setSupportMultipleWindows(false);
        settings.setTextZoom(100);settings.setSupportZoom(false);
        web.setWebViewClient(new LocalFiles());
        web.addJavascriptInterface(new Controls(),"IslandWallpaper");setContentView(web);
        web.setOnApplyWindowInsetsListener((v,i)->{
            publishInsets(i);
            return i;
        });
        adjustBars();web.loadUrl(URL);
    }
    @Override public void onConfigurationChanged(Configuration c){super.onConfigurationChanged(c);adjustBars();}
    @Override public void onWindowFocusChanged(boolean yes){super.onWindowFocusChanged(yes);if(yes)adjustBars();}
    @Override public void onPause(){if(web!=null){web.evaluateJavascript("window.momoScreen?.stop?.()",null);web.onPause();}super.onPause();}
    @Override public void onResume(){super.onResume();if(web!=null)web.onResume();}
    @Override public void onDestroy(){
        if(web!=null){web.removeJavascriptInterface("IslandWallpaper");web.stopLoading();((ViewGroup)web.getParent()).removeView(web);web.destroy();web=null;}
        super.onDestroy();
    }
}
