'use strict';
// Build independent wallpaper variants. The published website is read-only input.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const sharp=require('sharp'),{zipSync}=require('fflate');
const {project,source,build,keys}=require('./spec.cjs');
const web=name=>fs.readFileSync(path.join(source,name),'utf8').replace(/\r/g,'');
const wall=name=>fs.readFileSync(path.join(project,'wall',name),'utf8').replace(/\r/g,'');
const output=path.join(project,'out');
function change(text,from,to){
  if(typeof from==='string'?!text.includes(from):!from.test(text))throw Error('Expected source is different: '+from);
  return text.replace(from,to);
}
function scripts(mode) {
  let js=web('island.js');
  js=change(js,'const stats = window.islandStats?.(species, choices);','const app=window.momoScreen;');
  js=change(js,'const sound = createSound(soundButton);',[
    'const sound = createSound(soundButton);',
    '  app.setVoice=value=>sound.setEnabled(value); app.stop=()=>{reset();sound.stop(true);};',
    "  if(app.mode==='lively')sound.setEnabled(app.voice??false);"].join('\n'));
  js=change(js,'stats?.select(key);','');
  js=js.replace(/stats\?\.pet\(current\);/g,'void 0;');
  js=change(js,'stage.dataset.animal=current;','stage.dataset.animal=current;app.ready();');
  js=change(js,"$('ranking').open","$('wall-guide')?.open");
  js=change(js,'if (request!==generation) return;\n      wanted={key:current,index:camera.index};',[
    'if (request!==generation) return;',
    "      if(!ready&&(key!=='kitty'||index!==0)){app.fallback();return;}",
    '      app.reportError();',
    '      wanted={key:current,index:camera.index};'
  ].join('\n'));
  js=change(js,'if (ready && !document.hidden) {','if (ready && !document.hidden && !app.paused) {');
  js=change(js,'if (!lastFrame || ms-lastFrame>=(busy?14:32)) draw(ms);',[
    'const rate=busy?20:(Math.abs(ms*.001-nextBlink)<.45||ms*.001-earAt<.45?32:76);',
    '      if(!lastFrame||ms-lastFrame>=rate)draw(ms);'
  ].join('\n'));
  js=change(js,"choose('kitty');",'app.init(choose);');
  // Some WebKit ports stop compositing a visible WebGL canvas after a resize.
  // Keep the calibrated 3-D pipeline and present its frames to a 2-D canvas.
  js=change(js,'  function initRenderer() {',[
    "  const webkit=/AppleWebKit/.test(navigator.userAgent)&&(!/Chrome\\/|Chromium\\//.test(navigator.userAgent)||/iPhone|iPad|iPod/.test(navigator.userAgent));",
    '  function onscreen(target){',
    '    if(!webkit)return Animals.renderer(target);',
    "    const source=document.createElement('canvas'), engine=Animals.renderer(source);",
    '    if(!engine)return null;',
    "    const output=target.getContext('2d',{alpha:false});",
    "    source.addEventListener('webglcontextlost',fallback,{once:true});",
    '    return {set:engine.set,draw(view,pose){',
    '      if(source.width!==target.width)source.width=target.width;',
    '      if(source.height!==target.height)source.height=target.height;',
    '      engine.draw(view,pose);output.drawImage(source,0,0);',
    '    }};',
    '  }',
    '  function initRenderer() {'
  ].join('\n'));
  js=change(js,'null : Animals.renderer(canvas);','null : onscreen(canvas);');
  js=change(js,'Math.min(devicePixelRatio||1,2.5,Math.sqrt(3400000/(w*h)))','Math.min(devicePixelRatio||1,2.5,4096/Math.max(w,h),Math.sqrt((webkit?2300000:3400000)/(w*h)))');
  if(mode==='lively'){
    js=change(js,'function follow(event) {',[
      'function follow(event) {',
      "    if(event.pointerType==='mouse' && !input.pressed){input.inside=false;return;}"
    ].join('\n'));
  }
  if(mode==='android'){
    // Android reports an attached mouse as the primary input on tablets and some phones.
    js=change(js,"const coarse=matchMedia('(pointer: coarse)');","const coarse={matches:true};");
  }
  const scripts={
    'sound.js':mode==='home'?change(web('sound.js'),'|| path;',"|| '../'+path;"):web('sound.js'),
    'views.js':web('views.js'),'portrait.js':web('portrait.js'),
    'screen.js':wall('screen.js'),'island.js':js
  };
  for(const code of Object.values(scripts))new Function(code);
  return scripts;
}
function html(mode) {
  let page=web('index.html');
  page=change(page,'<html lang="zh-CN">','<html lang="zh-CN" data-mode="'+mode+'">');
  page=change(page,/<title>.*?<\/title>/,'<title>摸摸岛 · 摸摸它，歇一会儿</title>');
  page=change(page,/<meta property="og:title".*?>/,'<meta property="og:title" content="摸摸岛 · 摸摸它，歇一会儿">');
  page=page.replace(/  <meta property="og:image[^\n]+\n/g,'').replace(/\?v=[0-9]+/g,'');
  page=change(page,'  <script src="popularity.js" defer></script>','  <script src="screen.js" defer></script>');
  page=change(page,'  <link rel="stylesheet" href="island.css">','  <link rel="stylesheet" href="island.css">\n  <link rel="stylesheet" href="pet-screen.css">');
  page=change(page,/        <button type="button" id="popularity"[\s\S]*?<\/button>/,[
    '        <button type="button" id="wall-button" aria-label="添加到主屏幕" disabled>',
    '          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 3.5h14a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5Z M12 8v8m-4-4h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    '          <span>加到桌面</span>',
    '        </button>'
  ].join('\n'));
  page=change(page,/          <span id="pop-count"[\s\S]*?<\/span>\s*<\/span>/,'');
  page=change(page,/<dialog id="ranking"[\s\S]*?<\/dialog>/,'<div id="wall-hint" role="status"></div>\n    '+wall('add.html'));
  if(mode==='home'){
    page=change(page,'</head>',[
      '  <link rel="manifest" href="home.webmanifest">',
      '  <meta name="mobile-web-app-capable" content="yes">',
      '  <meta name="apple-mobile-web-app-capable" content="yes">',
      '  <meta name="apple-mobile-web-app-title" content="摸摸岛">',
      '  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
      '  <link rel="apple-touch-icon" sizes="180x180" href="icon-180.png">',
      '</head>'].join('\n'));
    page=page.replace(/(src|href)="assets\//g,'$1="../assets/');
  }else if(mode==='lively'){
    page=page.replace(/  <link rel="preload"[^\n]*\n/g,'');
    page=page.replace(/<img([^>]*) src="assets\/([a-z-]+\.webp)"/g,'<img$1 data-photo="assets/$2"');
    page=change(page,'  <script src="sound.js"','  <script src="files.js" defer></script>\n  <script src="sound.js"');
    page=page.replace('id="wall-button"','id="wall-button" hidden');
  }
  return page;
}
function iconData(){
  const paw=web('assets/mark.svg').replace(/^.*?<g/s,'<g').replace('</svg>','').replace('#522f1e','#fff9eb');
  return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="512" height="512"><defs><linearGradient id="t" x1=".16" y1="0" x2=".87" y2="1"><stop stop-color="#ffa453"/><stop offset="1" stop-color="#ea622d"/></linearGradient></defs><rect width="64" height="64" fill="url(#t)"/><g transform="translate(10 10) scale(.69)">'+paw+'</g></svg>');
}
function save(folder,files) {
  for(const [k,value] of Object.entries(files)){
    let dest=path.join(folder,k);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,value);
  }
}
async function run(){
  fs.mkdirSync(output,{recursive:true});
  const assets={};
  for(const f of fs.readdirSync(path.join(source,'assets'))){
    if(!/^[a-z-]+\.(webp|svg|mp3)$/.test(f))continue;
    assets['assets/'+f]=fs.readFileSync(path.join(source,'assets',f));
  }
  for(const mode of ['home','lively','android']){
    const files={'index.html':html(mode),...scripts(mode),
      'island.css':mode==='home'?web('island.css').replaceAll('url("assets/','url("../assets/'):web('island.css'),
      'pet-screen.css':wall('pet-screen.css')};
    if(mode==='home'){
      files['home.webmanifest']=wall('home.webmanifest');
      for(const n of [180,192,512])files['icon-'+n+'.png']=await sharp(iconData()).resize(n,n).png().toBuffer();
      const h=crypto.createHash('sha256');
      for(const file of [...Object.values(files),...Object.values(assets)])h.update(file);
      files['sw.js']=wall('sw.js').replace('__VERSION__',h.digest('hex').slice(0,16));
      save(path.join(build,'home','pet'),files);
      save(path.join(build,'home'),assets);
    }else if(mode==='lively'){
      const media={};
      for(const [key,b] of Object.entries(assets))if(!key.endsWith('.svg')){
        media[key]='data:'+(key.endsWith('webp')?'image/webp':'audio/mpeg')+';base64,'+b.toString('base64');
      }else files[key]=b;
      files['files.js']='window.momoFiles='+JSON.stringify(media)+';';
      files['LivelyInfo.json']=JSON.stringify({AppVersion:'2.0.0.0',Title:'摸摸岛',Thumbnail:'thumbnail.jpg',Preview:null,Desc:'按住左键抚摸。鼠标移到下方可以换宠物、转身和翻肚皮。',Author:'摸摸岛',License:null,Contact:null,Type:1,FileName:'index.html',Arguments:null,IsAbsolutePath:false},null,2);
      files['LivelyProperties.json']=JSON.stringify({
        animal:{type:'dropdown',text:'陪伴你的小动物',value:0,items:['橘子','糯米','布丁','芋圆','栗子']},
        pose:{type:'dropdown',text:'起始姿势',value:0,items:['正面','左前方','左侧','左后方','背面','右后方','右侧','右前方','俯视','翻肚皮']},
        voice:{type:'checkbox',text:'抚摸时发声',value:false}},null,2);
      files['thumbnail.jpg']=await sharp(assets['assets/kitty.webp']).resize(600).jpeg({quality:90}).toBuffer();
      save(path.join(build,mode),files);
      const zip=zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,Buffer.from(v)])),{level:6});
      fs.writeFileSync(path.join(output,'MomoIsland-Lively-1.0.zip'),zip);
    }else{
      files['index.html']=change(files['index.html'],'左键抚摸，空白处转身','轻轻滑动，摸摸它');
      for(const css of ['island.css','pet-screen.css']){
        files[css]=files[css].replace(/env\(safe-area-inset-(left|right|top|bottom)\)/g,'max(var(--native-$1,0px),env(safe-area-inset-$1,0px))');
      }
      save(path.join(build,mode,'www'),{...files,...assets});
      save(path.join(build,mode),{'icon.png':await sharp(iconData()).resize(192).png().toBuffer()});
    }
    console.log('Built',mode,Object.keys(files).length,'files');
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
