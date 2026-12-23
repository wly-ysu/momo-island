'use strict';
const fs=require('node:fs'), path=require('node:path'), http=require('node:http'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {unzipSync}=require('fflate');
const {chromium,webkit}=require(process.env.MOMO_PLAYWRIGHT||'playwright');
const {build,project}=require('./spec.cjs');
const live=process.argv[2]==='live';
const root=path.join(build,'home'),qa=path.join(build,'proofs');
fs.mkdirSync(qa,{recursive:true});
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.mp3':'audio/mpeg','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
  let target=decodeURIComponent(new URL(req.url,'http://localhost/').pathname);
  if(target.endsWith('/'))target+='index.html';
  const file=path.resolve(root,'.'+target);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});
  fs.createReadStream(file).pipe(res);
});
const urls=[],errors=[],warnings=[];
const inspect=p=>{
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(String(e.message).slice(0,150)));
  p.on('console',m=>{if(m.type()==='error')warnings.push(m.text().slice(0,160));});
  p.on('request',req=>{if(req.url().startsWith('http'))urls.push(new URL(req.url()).pathname);});
};
const check=(p,k,v)=>p.waitForSelector('#stage[data-animal="'+k+'"][data-view="'+v+'"]');
const image=(p,n)=>p.screenshot({path:path.join(qa,n+'.jpg'),type:'jpeg',quality:89,timeout:18000});
const awake=p=>p.evaluate(()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'Shift',code:'ShiftLeft'}));});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/pet/';
  const browser=await webkit.launch({headless:true});
  try{
  for(const mode of ['plain','preserved','software','copy']){
    const p=await browser.newPage({viewport:{width:395,height:800},hasTouch:true});
    inspect(p);
    await p.addInitScript(mode=>{
      const real=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(t,params){
        if(t==='webgl'&&mode==='software')return null;
        if(t==='webgl'&&mode==='preserved')params={...params,preserveDrawingBuffer:true};
        const context=real.call(this,t,params);
        if(t==='webgl'&&context&&this.id==='scene'&&!context.seen){
          context.seen=true;const draw=context.drawElements.bind(context);
          let frame=0;
          context.drawElements=(...args)=>{
            draw(...args);
            if(frame++<4){
              const buf=new Uint8Array(4);
              context.readPixels(this.width>>1,this.height>>1,1,1,context.RGBA,context.UNSIGNED_BYTE,buf);
              window.checkGL={pix:Array.from(buf),r:context.getParameter(context.RENDERER),frame,err:context.getError()};
            }
            if(mode==='copy'){
              if(!window.extra){
                const c=document.createElement('canvas');c.style.cssText='position:absolute;inset:0;width:100%;height:100%;';this.after(c);
                c.width=this.width;c.height=this.height;window.extra=c.getContext('2d');
              }
              window.extra.drawImage(this,0,0);
            }
          };
        }
        return context;
      };
    },mode);
    await p.goto(url);await check(p,'kitty',0);await p.waitForTimeout(280);
    await p.setViewportSize({width:800,height:396});await p.waitForTimeout(300);
    await p.setViewportSize({width:393,height:852});await p.waitForTimeout(460);
    console.log(mode,await p.evaluate(()=>{let c=document.querySelector('#scene');return [navigator.userAgent,c.width,c.height,c.className,c.getBoundingClientRect().height,getComputedStyle(c).opacity,window.checkGL||!!c.getContext('2d'),!!document.hidden,window.extra?.getImageData(190,420,1,1).data[0]]}));
    await image(p,'probe-'+mode);
    if(mode==='plain'){
      await p.evaluate(()=>{const c=document.querySelector('#scene'); c.style.transform='translateZ(0)'});
      await p.waitForTimeout(250);await image(p,'probe-layer');
      await p.evaluate(()=>{const c=document.querySelector('#scene'); const old=c.parentNode;c.remove();old.prepend(c);});
      await p.waitForTimeout(250);await image(p,'probe-reinsert');
    }
    await p.close();
  }
  }finally{await browser.close();server.close();}
  for (const name of ['plain','copy','software','preserved','layer','reinsert']){
    const d=await require('sharp')(path.join(qa,'probe-'+name+'.jpg')).extract({left:100,top:300,width:100,height:100}).greyscale().raw().toBuffer();
    console.log(name,Math.max(...d)-Math.min(...d));
  }
  console.log('errors',errors,warnings);
})().catch(e=>{console.error(e);process.exit(1)});
