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
  p.setDefaultTimeout(live?60000:12000);
  p.on('pageerror',e=>errors.push(String(e.message).slice(0,150)));
  p.on('console',m=>{if(m.type()==='error')warnings.push(m.text().slice(0,160));});
  p.on('request',req=>{if(req.url().startsWith('http'))urls.push(new URL(req.url()).pathname);});
};
const check=(p,k,v)=>p.waitForSelector('#stage[data-animal="'+k+'"][data-view="'+v+'"]');
async function image(p,n) {
  const w=p.viewportSize().width,h=p.viewportSize().height;let std=0;
  for(let i=0;i<2;i++) {
    const file=await p.screenshot({path:path.join(qa,n+'.jpg'),type:'jpeg',quality:89,timeout:18000});
    const data=await require('sharp')(file).resize(180,180,{fit:'fill'}).extract({left:56,top:55,width:68,height:70}).greyscale().raw().toBuffer();
    const avg=data.reduce((a,b)=>a+b,0)/data.length;
    std=Math.sqrt(data.reduce((a,b)=>a+(b-avg)**2,0)/data.length);
    if(std>9)return;
    await p.waitForTimeout(560);
  }
  errors.push(['Unpainted viewport',n,w,h,std]);
}
const awake=p=>p.evaluate(()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'Shift',code:'ShiftLeft'}));});
async function testLayout(p,w,h,name,touch) {
  await p.setViewportSize({width:w,height:h});
  await p.waitForTimeout(170);await awake(p);await p.waitForTimeout(90);
  const metrics=await p.evaluate(()=>{
    const boxes=[...document.querySelectorAll('header button,footer button,header h1,.caption')].filter(node=>node.getBoundingClientRect().width&&getComputedStyle(node).visibility!=='hidden');
    const issues=[];
    boxes.forEach((box,i)=>{
      const b=box.getBoundingClientRect(),name=box.id||box.dataset.key||box.className;
      if(b.x<-1||b.y<-1||b.right>innerWidth+1||b.bottom>innerHeight+1)issues.push([name,'clipped']);
      if(box.tagName==='BUTTON'){
        const top=document.elementFromPoint(b.x+b.width*.5,b.y+b.height*.5);
        if(!box.contains(top))issues.push([name,'covered',top?.id]);
      }
      for(let j=0;j<i;j++){
        const c=boxes[j].getBoundingClientRect();
        if(Math.min(b.right,c.right)-Math.max(b.left,c.left)>3&&Math.min(b.bottom,c.bottom)-Math.max(b.top,c.top)>3)issues.push([name,'overlap',boxes[j].id]);
      }
    });
    const stage=document.querySelector('#stage');
    const key=stage.dataset.animal,n=Number(stage.dataset.view),c=Views.describe(key,n);
    const v=Animals.framing(key,innerWidth,innerHeight,c);
    const point=([x,y])=>[(x-v.left)*v.zoom,(y-v.top)*v.zoom];
    const head=point(c.skull||Animals.species[key].skull);
    const center=point(n===9?c.belly:n===8?c.trunk[0]:c.skull||Animals.species[key].skull);
    const tail=n?point(c.tail.at(-1)):null;
    for(const pt of [head,center,tail])if(pt&&!document.elementFromPoint(...pt)?.closest('#stage'))issues.push(['blocked animal',pt.map(Math.round)]);
    return {issues,center,head,tail};
  });
  if(metrics.issues.length)errors.push([name,metrics.issues]);
  if(touch)await p.touchscreen.tap(...metrics.center);
  else {await p.mouse.move(...metrics.center);await p.mouse.down();await p.mouse.move(metrics.center[0]+14,metrics.center[1],{steps:4});await p.mouse.up();}
  await p.waitForTimeout(75);
  return metrics;
}
async function browserRun(engine,tag,url) {
  const chrome=tag==='chrome';
  let browser=await engine.launch(chrome?{channel:'chrome',headless:true,args:['--mute-audio']}:{headless:true});
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:1,locale:'zh-CN'});
  try {
    const p=await ctx.newPage();inspect(p);
    await p.goto(url,{waitUntil:'load'});await check(p,'kitty',0);
    assert.equal(await p.locator('#scene').getAttribute('class'),'ready');
    await image(p,tag+'-atstart');
    await awake(p);await p.click('#sound');
    await p.click('#wall-button');
    if(await p.locator('#wall-guide').evaluate(n=>n.open))await p.click('#got-it');
    await image(p,tag+'-afterdialog');
    const dims=live?[[390,844],[844,390],[1024,1366],[1366,1024]]:chrome?[[320,568],[360,740],[390,844],[430,932],[510,400],[600,960],[744,1133],[768,1024],[820,1180],[834,1194],[1024,1366],[844,390],[932,430],[1024,768],[1194,834],[1366,1024],[1280,720],[1440,900],[1920,1080],[2560,1080],[3200,900]]:[[375,667],[393,852],[852,393],[430,932],[507,1024],[768,1024],[834,1194],[1024,1366],[1366,1024]];
    for(const [w,h] of dims){
      const label=tag+'-'+w+'x'+h;
      await testLayout(p,w,h,label,true);
      if([320,390,393,768,844,834,1366,3200,507].includes(w))await image(p,label);
    }
    console.log(tag,'tested',dims.length,'viewports');
    await p.setViewportSize({width:390,height:844});await awake(p);
    await awake(p);await p.tap('#belly');await check(p,'kitty',9);await p.waitForTimeout(300);
    await testLayout(p,390,844,tag+'-belly-p',true);await image(p,tag+'-vertical');
    await testLayout(p,844,390,tag+'-belly-l',true);await p.waitForTimeout(460);await image(p,tag+'-horizontal');
    await awake(p);await p.tap('[data-key=puppy]');await check(p,'puppy',9);
    await awake(p);await p.tap('#over');await check(p,'puppy',8);await p.waitForTimeout(300);
    await testLayout(p,768,1024,tag+'-back',true);await image(p,tag+'-back');
    await awake(p);await p.tap('[data-key=kitty]');await check(p,'kitty',8);await awake(p);await p.tap('[data-key=kitty]');await check(p,'kitty',0);
    if(chrome){
      await p.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration('./'))?.active);
      await p.reload({waitUntil:'load'});await check(p,'kitty',0);
      await awake(p);await p.tap('#belly');await check(p,'kitty',9);
      await p.waitForTimeout(520);
      await ctx.setOffline(true);await p.reload({waitUntil:'load'});await check(p,'kitty',9);
      await awake(p);await p.tap('[data-key=kitty]');await check(p,'kitty',0);
      console.log('Offline home relaunch: cached chosen pose + front passed');
      await ctx.setOffline(false);
    }
    if(!live&&chrome){
      const zip=unzipSync(fs.readFileSync(path.join(project,'out','MomoIsland-Lively-1.0.zip')));
      const info=JSON.parse(Buffer.from(zip['LivelyInfo.json']));
      assert(info.Type===1&&zip[info.FileName]&&zip[info.Thumbnail]);
      const dir=path.join(qa,'import');fs.mkdirSync(dir,{recursive:true});
      for(const [file,body]of Object.entries(zip)){
        const dest=path.resolve(dir,file);assert(dest.startsWith(dir+path.sep));fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,body);
      }
      const offline=await browser.newContext({viewport:{width:1366,height:768},offline:true});
      const lp=await offline.newPage();inspect(lp);const previous=urls.length;
      await lp.goto(pathToFileURL(path.join(dir,info.FileName)).href);
      await check(lp,'kitty',0);await image(lp,'lively-visible');
      await lp.evaluate(()=>window.livelyPropertyListener('animal',2));await check(lp,'puppy',0);
      await lp.evaluate(()=>window.livelyPropertyListener('pose',2));await check(lp,'puppy',2);
      const m=await testLayout(lp,1366,768,'lively side',false);
      await lp.mouse.move(...m.tail);await lp.mouse.down();await lp.mouse.move(m.tail[0]+8,m.tail[1]+1,{steps:4});
      assert.equal(await lp.getAttribute('#stage','data-zone'),'tail');
      await lp.mouse.up();await image(lp,'lively-tail');
      await lp.waitForTimeout(7300);assert(await lp.locator('#island').evaluate(n=>n.classList.contains('quiet')));
      await image(lp,'lively-quiet');
      await lp.mouse.move(700,759);await lp.waitForSelector('.friends');assert.equal(await lp.isVisible('.friends'),true);
      assert.equal(previous,urls.length);console.log('Lively metadata, offline, properties, tail drag, idle and restore passed');
      await offline.close();
    }
  }finally{await browser.close();}
}
(async()=>{
  if(!live)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url=live?'https://momodao.netlify.app/pet/':'http://127.0.0.1:'+server.address().port+'/pet/';
  for(const [engine,tag] of [[chromium,'chrome'],[webkit,'webkit']]){
    try{await browserRun(engine,tag,url);}catch(e){errors.push(tag+' '+String(e.stack).slice(0,450));}
  }
  if(urls.some(p=>p.startsWith('/api/')))errors.push('unexpected API call');
  console.log('errors',JSON.stringify(errors).slice(0,1850),'console',warnings.slice(0,4));
  assert.equal(errors.length,0);
})().catch(e=>{console.error(String(e).slice(0,200));process.exitCode=1;}).finally(()=>server.close());
