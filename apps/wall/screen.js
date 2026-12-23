(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const mode=document.documentElement.dataset.mode;
  const standalone=window.navigator.standalone||matchMedia('(display-mode:standalone)').matches;
  const island=$('island'), stage=$('stage'), action=$('wall-button'), tips=$('wall-guide');
  const hint=$('wall-hint'), pets=['kitty','ragdoll','puppy','silver','bunny'];
  let lastTap=0, timer=0, hideTip=0, lastOver=-1000, pendingInstall, held=false;
  const busy=()=>held||tips.open||!!document.querySelector('.tools button:focus-visible,footer button:focus-visible');
  function message(text,duration=2600){
    clearTimeout(hideTip);
    hint.textContent=text;hint.classList.add('visible');
    hideTip=setTimeout(()=>hint.classList.remove('visible'),duration);
  }
  function sleep(){
    if(busy()){timer=setTimeout(sleep,900);return;}
    island.classList.add('quiet');
  }
  function reveal(t=4900){
    clearTimeout(timer);island.classList.remove('quiet');timer=setTimeout(sleep,t);
  }
  function selected(){
    return {pet:Math.max(0,pets.indexOf(stage.dataset.animal)),view:Number(stage.dataset.view)||0};
  }
  let lastChoice={pet:0,view:0};
  try{
    const saved=JSON.parse(localStorage.getItem('pet-screen-choice'));
    if(saved&&Number.isInteger(saved.pet)&&pets[saved.pet]&&Number.isInteger(saved.view)&&saved.view>=0&&saved.view<10)lastChoice=saved;
  }catch{}
  let requested=lastChoice, choose=null;
  const api=window.momoScreen={
    mode,
    init:fn=>{choose=fn;choose(pets[requested.pet],requested.view);},
    fallback:()=>{requested={pet:0,view:0};choose?.('kitty',0);},
    ready:()=>{
      if(!stage.dataset.animal)return;
      requested=selected();action.disabled=false;
      try{localStorage.setItem('pet-screen-choice',JSON.stringify(requested));}catch{}
    },
    reportError:()=>{message('这个姿势还没加载好，联网后再试试');},
    cue:message
  };
  if(mode==='lively'){
    document.querySelectorAll('img[data-photo]').forEach(img=>{img.src=window.momoFiles[img.dataset.photo];});
    action.hidden=true;
    window.livelyPropertyListener=(key,value)=>{
      if(key==='animal' && pets[value])requested.pet=Number(value);
      else if(key==='pose'&&Number.isInteger(+value)&&value>=0&&value<10)requested.view=+value;
      else if(key==='voice'){api.setVoice?.(!!value);api.voice=!!value;return;}
      else return;
      choose?.(pets[requested.pet],requested.view);
    };
    window.livelyWallpaperPlaybackChanged=data=>{
      let paused=false;
      try{paused=JSON.parse(data).IsPaused;}catch{paused=!!data?.IsPaused;}
      api.paused=paused;if(paused)api.stop?.();
    };
  }
  action.disabled=true;
  if(mode==='android'){
    action.querySelector('span').textContent='设为壁纸';
    action.setAttribute('aria-label','设为动态壁纸');
    action.addEventListener('click',()=>{
      const {pet,view}=selected();
      if(window.IslandWallpaper)window.IslandWallpaper.preview(pet,view,$('sound').getAttribute('aria-pressed')==='true');
      else message('请在摸摸岛安卓应用里设置壁纸');
    });
  }else if(mode==='home'){
    if(standalone)action.hidden=true;
    window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();pendingInstall=e;});
    window.addEventListener('appinstalled',()=>{action.hidden=true;message('已经添加到主屏幕');});
    action.addEventListener('click',async()=>{
      if(pendingInstall){
        const event=pendingInstall;pendingInstall=null;
        try{await event.prompt();await event.userChoice;return;}catch{}
      }
      if(typeof tips.showModal==='function')tips.showModal();
      else tips.setAttribute('open','');
      reveal();
    });
    $('got-it').onclick=()=>{if(tips.close)tips.close();else tips.removeAttribute('open');reveal();};
    tips.addEventListener('click',e=>{if(e.target===tips)tips.close?.();});
    if('serviceWorker' in navigator && location.protocol!=='file:'){
      navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(()=>navigator.serviceWorker.ready)
      .then(reg=>{
        const cache=()=>{
          const images=performance.getEntriesByType('resource').map(r=>r.name)
            .filter(u=>u.startsWith(location.origin+'/assets/') && /\.(webp|mp3|svg)$/.test(u));
          reg.active?.postMessage({assets:[...new Set(images)].slice(0,16)});
        };
        if(document.readyState==='complete')cache();else addEventListener('load',cache,{once:true});
      }).catch(()=>{});
    }
  }
  document.addEventListener('pointerdown',e=>{
    if(!e.isPrimary)return;
    held=true;lastTap=performance.now();hint.classList.remove('visible');
    if(!stage.contains(e.target))reveal();
  },true);
  document.addEventListener('pointerup',e=>{
    if(!e.isPrimary)return;
    held=false;
    if(!island.classList.contains('quiet')||performance.now()-lastTap<420||!stage.dataset.zone)reveal();
  },true);
  document.addEventListener('pointercancel',()=>{held=false;},true);
  document.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||held||performance.now()-lastOver<100)return;
    lastOver=performance.now();
    if(e.clientY>innerHeight*.76||e.clientY<Math.max(innerHeight*.13,95))reveal(3700);
  },{passive:true});
  document.addEventListener('keydown',()=>reveal());
  addEventListener('blur',()=>{held=false;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)held=false;else reveal();});
  addEventListener('resize',()=>reveal());
  reveal(6600);
  window.setTimeout(()=>{
    if(!held && performance.now()-lastTap>4700 && !tips.open)
      message(mode==='lively'?'鼠标移到屏幕下方，可换宠物和姿势':'轻点画面就能叫回工具栏',2400);
  },5100);
})();
