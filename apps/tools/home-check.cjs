const {chromium}=require(process.env.MOMO_PLAYWRIGHT||'playwright');
(async()=>{
 const dir=require('node:fs').mkdtempSync(require('node:path').resolve('build','test-web-'));
 const b=await chromium.launchPersistentContext(dir,{channel:'chrome',headless:true,args:['--mute-audio'],viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 try{
   const p=await b.newPage();p.on('requestfailed',r=>{const u=new URL(r.url());console.log('request failure',u.hostname,u.pathname.slice(0,75),r.failure()?.errorText);});
   p.on('pageerror',e=>console.error(e.message.slice(0,120)));
   const c=await p.context().newCDPSession(p);
   await c.send('Page.enable');
   await p.goto('https://momodao.netlify.app/pet/',{waitUntil:'load'});
   await p.waitForSelector('#stage[data-animal="kitty"]');
   await p.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration('./'))?.active);
   const m=await c.send('Page.getAppManifest');
   const check=await c.send('Page.getInstallabilityErrors');
   const d=JSON.parse(m.data||'{}');
   console.log({errors:m.errors,display:d.display,name:d.name,scope:d.scope,issues:check.installabilityErrors});
   await p.waitForTimeout(1000);
   await b.setOffline(true);
   await p.reload({waitUntil:'load'});await p.waitForSelector('#stage[data-animal="kitty"]');
   await p.waitForTimeout(450);
   await p.screenshot({path:'build/proofs/retina-home.jpg',type:'jpeg',quality:88,scale:'css'});
   console.log('standalone metadata',await p.evaluate(()=>[document.querySelector('link[rel="apple-touch-icon"]')?.href,document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content]));
 }finally{await b.close();}
})().catch(e=>{console.log(String(e).slice(0,270));process.exitCode=1;});
