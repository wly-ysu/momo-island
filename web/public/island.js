(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const { species, contact, framing, smooth } = Animals;
  const stage = $('stage'), pet = $('pet'), still = $('still');
  const guide = $('guide'), soundButton = $('sound'), expand = $('expand');
  const choices = [...document.querySelectorAll('.friends button')];
  const stats = window.islandStats?.(species, choices);
  let hoverStart = 0;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = createSound(soundButton);
  const photos = new Map();
  const limit = x => Math.max(-1,Math.min(1,x));
  const approach = (value,target,dt,tau) => target+(value-target)*Math.exp(-dt/tau);
  let canvas = $('scene'), artist, current = 'kitty', view, ready = false;
  let generation = 0, lastFrame = 0;
  const input = { x:836, y:325, vx:0, vy:0, moved:-100, stroke:-100, zone:null,
    finger:null, pressed:false, keyboard:false, speed:0, inside:false };
  let ease = 0, level = 0, lookX = 0, lookY = 0;
  let gazeX = 0, gazeY = 0, lift = 0, knead = 0;
  let nextBlink = performance.now()/1000 + 4.1, earAt = 2, earSide = 1;
  let nextEar = 3.2, lid = 0, earContact = -20;
  const turn=$('turn'), over=$('over'), belly=$('belly');
  const coarse=matchMedia('(pointer: coarse)');
  let camera=Views.describe(current,0), around=0;
  let wanted={key:current,index:0};
  let drag=null, arc=0, arcGoal=0, tailJoy=0, arch=0;
  let previousFrame=null, transition=null, failed=false;
  function loadImage(name,priority="auto") {
    if (!photos.has(name)) {
      const loaded = new Promise((resolve,reject)=>{
        const image = new Image();
        image.fetchPriority=priority;
        image.onload=()=>resolve(image);
        image.onerror=()=>reject(new Error('图片加载失败 '+name));
        image.src=petAsset('assets/'+name+'.webp');
      });
      photos.set(name,loaded.catch(error=>{ photos.delete(name); throw error; }));
      if (photos.size>14) photos.delete(photos.keys().next().value);
    }
    return photos.get(name);
  }

  function warm(key,view) {
    // Only look ahead while orbiting. A front view, belly or back needs no
    // speculative downloads, including when the visitor switches animals.
    const neighbours = {
      turn:['side'], side:['far'], far:['rear'], rear:['right-far','far']
    }[view.pose];
    if (!neighbours || navigator.connection?.saveData) return;
    for (const angle of neighbours) {
      const file=key+'-'+(view.right && angle!=='rear'?'right-':'')+angle;
      loadImage(file,'low').catch(()=>{});
    }
  }

  function loadFrame(key,next) {
    const image=next.index ? key+'-'+(next.right?'right-':'')+next.pose : key;
    const main=loadImage(image,'high');
    // A missing eyelid reference must not disable the whole animal.
    const secondary=next.index ? null : loadImage(key+'-closed').catch(()=>main);
    const extra=next.index ? loadImage(next.vertical?'blanket':'room-tall').catch(()=>null) : null;
    return Promise.all([main,secondary,extra]);
  }

  function initRenderer() {
    try {
      artist = location.protocol === 'file:' && !still.src.startsWith('data:') ? null : Animals.renderer(canvas);
    } catch { artist = null; }
    if (!artist) fallback();
    else canvas.addEventListener('webglcontextlost',fallback,{once:true});
  }

  function fallback() {
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    canvas = replacement;
    artist = Animals.basic(canvas);
    if (ready) {
      ready = false;
      choose(current,camera.index);
    }
  }

  function fit() {
    const w=stage.clientWidth, h=stage.clientHeight;
    if (!w || !h) return;
    const density = Math.min(devicePixelRatio||1,2.5,Math.sqrt(3400000/(w*h)));
    view = framing(current,w,h,camera);
    const { left,top,zoom } = view;
    if(canvas.width!==Math.round(w*density)) canvas.width=Math.round(w*density);
    if(canvas.height!==Math.round(h*density)) canvas.height=Math.round(h*density);
    const position = (x,y,width,height) => ({
      left: (x-left)*zoom+'px', top: (y-top)*zoom+'px',
      width: width*zoom+'px', height: height*zoom+'px'
    });
    Object.assign(still.style,position(0,0,1672,941));
    const [px,py,rx,ry]=camera.skull||species[current].skull;
    Object.assign(pet.style,position(px-rx,py-ry,2*rx,2*ry));
    lastFrame=0;
  }

  function release(keepDrag=false) {
    input.pressed=input.keyboard=input.inside=false;
    if(!keepDrag) {
      input.finger=null;
      drag=null;
      arcGoal=0;
      stage.classList.remove('orbiting');
    }
    stage.classList.remove('touching');
    delete stage.dataset.zone;
  }
  function reset(keepDrag=false) {
    release(keepDrag);
    input.zone=null;
    hoverStart=0;
    tailJoy=arch=0;
    input.stroke=input.moved=-100;
    ease=level=lookX=lookY=lid=input.speed=0;
    gazeX=gazeY=lift=knead=0;
  }

  function preserveFrame() {
    if (motion.matches || !ready) return;
    if (!previousFrame) {
      previousFrame=document.createElement('canvas');
      previousFrame.className='previous';
      previousFrame.setAttribute('aria-hidden','true');
      canvas.after(previousFrame);
    }
    transition?.cancel();
    previousFrame.width=canvas.width;
    previousFrame.height=canvas.height;
    // WebGL can discard the drawing buffer between frames. Render and copy
    // in the same task so that the outgoing angle never flashes black.
    draw(performance.now());
    previousFrame.getContext('2d',{alpha:false}).drawImage(canvas,0,0);
  }

  async function choose(key,index=0) {
    const request=++generation;
    failed=false;
    const next=Views.describe(key,index);
    wanted={key,index,vertical:next.vertical};
    const button=choices.find(option=>option.dataset.key===key);
    const busyButton=key!==current?button:index===9?belly:index===8?over:turn;
    for(const control of [...choices,turn,over,belly]) control.classList.remove('loading');
    if (key===current && index===camera.index && next.pose===camera.pose && ready) return;
    const busy=setTimeout(()=>busyButton.classList.add('loading'),185);
    try {
      const [main,rest,tall]=await loadFrame(key,next);
      if (request!==generation) return;
      const switching=current!==key;
      const shouldFade=ready && !motion.matches;
      if(shouldFade) preserveFrame();
      const keepDrag=drag?.axis && !switching;
      reset(keepDrag);
      if (switching || !ready) sound.select(key);
      artist.set(key,[main,rest],next,tall);
      current=key;
      camera=next;
      if(index<8) around=index;
      const a=species[key];
      fit();
      ready=true;
      nextBlink=performance.now()/1000+3+Math.random()*2;
      $('animal-name').textContent=a.name;
      $('breed').textContent=a.breed;
      stats?.select(key);
      pet.setAttribute('aria-label','摸摸'+a.name+'，'+camera.label);
      stage.dataset.view=index;
      stage.dataset.animal=current;
      delete stage.dataset.zone;
      for (const b of choices) {
        b.setAttribute('aria-pressed',String(b===button));
        b.title=b===button && index?'回到正面':species[b.dataset.key].name;
      }
      for(const [control,n] of [[over,8],[belly,9]]) {
        control.setAttribute('aria-pressed',String(index===n));
        control.querySelector('span').textContent=index===n?'趴好':n===8?'摸背':'翻身';
      }
      draw(performance.now());
      canvas.classList.add('ready');
      still.classList.add('away');
      if(shouldFade) {
        const duration=switching?240:drag?.axis?105:165;
        transition=previousFrame.animate([{opacity:1},{opacity:0}],{duration,easing:'ease-out'});
        transition.onfinish=()=>{
          previousFrame.width=previousFrame.height=1;
          transition=null;
        };
      }
      $('status').textContent=a.name+'，'+a.breed+'，'+camera.label;
      warm(key,camera);
    } catch (error) {
      if (request!==generation) return;
      wanted={key:current,index:camera.index};
      failed=true;
      $('status').textContent=guide.textContent='加载失败，轻点重试';
      console.error(error);
    } finally {
      clearTimeout(busy);
      if (request===generation) busyButton.classList.remove('loading');
    }
  }

  function rotate(n) {
    const start=wanted.index<8?wanted.index:around;
    choose(wanted.key,(start+n+8)%8);
  }
  function toggleView(index) {
    choose(wanted.key,wanted.index===index?around:index);
  }

  function follow(event) {
    if (!ready || !event.isPrimary) return;
    if (event.pointerType!=='mouse' && event.type==='pointermove' && input.finger!==event.pointerId) return;
    const now=performance.now()/1000;
    const x=event.clientX/view.zoom+view.left, y=event.clientY/view.zoom+view.top;
    // Give a held stroke the same margin around moving fur as a fingertip.
    const pad=event.pointerType==='mouse' && !input.pressed ? 0 : 1;
    const zone=contact(current,x,y,camera,pad);
    if (zone) stage.dataset.zone=zone;
    else delete stage.dataset.zone;
    const dt=now-input.moved;
    const speed=Math.hypot(x-input.x,y-input.y);
    const weight=dt>.15 || !dt ? 0 : Math.min(1,1/(dt*1050));
    if (!zone || !input.inside || dt>.23) hoverStart=now;
    if (zone && (speed>.1 || event.type==='pointerdown')) {
      // A deliberate pat or sustained hover counts. Merely loading a portrait,
      // rotating, changing the sound, and passing over it do not.
      if (input.pressed || (event.pointerType==='mouse' && !event.buttons && now-hoverStart>.45)) {
        stats?.pet(current);
      }
      if (now-input.stroke>.6 || (zone==='ear' && now-earContact>1.6)) {
        earSide=x<(camera.skull||species[current].skull)[0]?-1:1;
        earAt=earContact=now;
      }
      input.stroke=now;
      input.zone=zone;
      input.speed=Math.max(input.speed, Math.min(1,.15+speed*weight));
      input.vx=limit((x-input.x)*weight);
      input.vy=limit((y-input.y)*weight);
    }
    input.inside=!!zone;
    input.moved=now;
    input.x=x; input.y=y;
    stage.classList.toggle('touching',!!zone);
  }

  document.addEventListener('pointerdown',event=>{
    if (!soundButton.contains(event.target)) sound.unlock();
  },{capture:true});
  document.addEventListener('pointerup',event=>{
    if(event.pointerType!=='mouse' && sound.needsClick && !soundButton.contains(event.target)) sound.unlock();
  },{capture:true});
  document.addEventListener('keydown',event=>{
    if (!event.repeat && event.target!==soundButton) sound.unlock();
  });
  function beginTurn(event,handle=false) {
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,
      at:wanted.index,yaw:wanted.index<8?wanted.index:around,handle,axis:null,steps:0};
  }
  function steer(event) {
    if (!drag || event.pointerId!==drag.id) return false;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    const interval=Math.min(136,Math.max(80,stage.clientWidth*.09));
    if(!drag.axis && Math.hypot(dx,dy)>16) {
      drag.axis=Math.abs(dx)>Math.abs(dy)*.84?'horizontal':'vertical';
      stage.classList.add('orbiting');
      stage.classList.remove('touching');
      input.inside=false;
      input.stroke=-100;
      input.pressed=false;
      delete stage.dataset.zone;
    }
    if(!drag.axis) return false;
    if (drag.axis==='horizontal') {
      const progress=-dx/interval;
      const steps=Math.round(progress);
      arcGoal=limit((progress-steps)*2)*.155;
      if(steps!==drag.steps) {
        drag.steps=steps;
        choose(wanted.key,((drag.yaw+steps)%8+8)%8);
      }
    } else {
      const up=dy<0;
      const index=Math.abs(dy)<35 ? drag.at :
        up ? (drag.at===9?drag.yaw:8) : (drag.at===8?drag.yaw:9);
      if(index!==wanted.index) choose(wanted.key,index);
    }
    return true;
  }
  function finishTurn(event) {
    if(!drag || drag.id!==event.pointerId) return false;
    const turned=!!drag.axis;
    if(turned && drag.axis==='horizontal' && !drag.steps && Math.abs(event.clientX-drag.x)>24) {
      rotate(event.clientX<drag.x?1:-1);
    }
    arcGoal=0;
    stage.classList.remove('orbiting');
    drag=null;
    return turned;
  }

  stage.addEventListener('pointermove',event=>{
    if(steer(event)) return;
    follow(event);
    // If a press just missed the fur, let a small movement onto it start a stroke.
    if(input.inside && drag?.id===event.pointerId) drag=null;
  });
  stage.addEventListener('pointerdown',event=>{
    if (!event.isPrimary || event.button!==0) return;
    if (!ready) {
      if (failed) choose(current,camera.index);
      return;
    }
    input.pressed=true;
    input.finger=event.pointerId;
    stage.setPointerCapture(event.pointerId);
    follow(event);
    // Only a background press can start turning. A stroke stays a stroke
    // until release, even when it crosses the animal's outline.
    if(!input.inside) beginTurn(event);
  });
  stage.addEventListener('pointerup',event=>{
    if (event.pointerId!==input.finger) return;
    const turned=finishTurn(event);
    if (event.pointerType!=='mouse' || turned) release();
    else { input.pressed=false; input.finger=null; }
  });
  stage.addEventListener('pointercancel',()=>release());
  stage.addEventListener('pointerleave',()=>{
    input.inside=false;
    stage.classList.remove('touching');
    delete stage.dataset.zone;
  });
  stage.addEventListener('contextmenu',event=>event.preventDefault());
  let suppressClick=-Infinity;
  turn.addEventListener('pointerdown',event=>{
    if(!event.isPrimary || event.button!==0 || !ready) return;
    turn.setPointerCapture(event.pointerId);
    beginTurn(event,true);
  });
  turn.addEventListener('pointermove',steer);
  turn.addEventListener('pointerup',event=>{
    if(finishTurn(event)) suppressClick=event.timeStamp;
  });
  turn.addEventListener('pointercancel',()=>release());
  function keyboardPat(count=true) {
    if (count && ready) stats?.pet(current);
    const skull=camera.skull||species[current].skull;
    input.x=skull[0]; input.y=skull[1]-27;
    input.zone='face';
    input.speed=.75;
    input.stroke=performance.now()/1000;
  }
  document.addEventListener('keydown',event=>{
    if ($('ranking').open || event.altKey||event.metaKey||event.ctrlKey) return;
    if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      if (event.key==='ArrowRight') rotate(-1);
      if (event.key==='ArrowLeft') rotate(1);
      if (!event.repeat && event.key==='ArrowUp') toggleView(8);
      if (!event.repeat && event.key==='ArrowDown') toggleView(9);
      return;
    }
    if(event.key==='Escape' && !expanded()) choose(current,0);
    if ((event.code==='Space'||event.key==='Enter') && (event.target===pet||event.target===document.body)) {
      event.preventDefault();
      if (!input.keyboard) keyboardPat();
      input.keyboard=true;
    }
  });
  document.addEventListener('keyup',event=>{
    if (event.code==='Space'||event.key==='Enter') input.keyboard=false;
  });
  pet.addEventListener('click',event=>{
    if (event.detail===0) { sound.unlock(); keyboardPat(); }
  });
  // Some touch browsers suppress a synthesized click just after a swipe.
  // Handle a completed tap once, keeping native clicks for mouse and keyboard.
  function onActivate(button,action) {
    let tapped=-Infinity;
    button.addEventListener('pointerup',event=>{
      if (!event.isPrimary || event.pointerType!=='touch') return;
      const inside=button.contains(document.elementFromPoint(event.clientX,event.clientY));
      if (!inside) return;
      tapped=event.timeStamp;
      action(event);
    });
    button.addEventListener('click',event=>{
      if (event.detail && event.timeStamp-tapped<550) return;
      action(event);
    });
  }
  choices.forEach(b=>onActivate(b,()=>choose(b.dataset.key,current===b.dataset.key?0:camera.index)));
  onActivate(turn,event=>{
    if(event.timeStamp-suppressClick<400 && (event.detail || event.pointerType==='touch')) return;
    rotate(1);
  });
  onActivate(over,()=>toggleView(8));
  onActivate(belly,()=>toggleView(9));
  onActivate(soundButton,()=>{
    sound.setEnabled(!sound.enabled);
    if (sound.enabled) keyboardPat(false);
  });
  window.addEventListener('blur',()=>{ reset(); sound.stop(); });
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) reset(); });

  const root=document.documentElement;
  const enter=root.requestFullscreen || root.webkitRequestFullscreen;
  const exit=document.exitFullscreen || document.webkitExitFullscreen;
  const expanded=()=>!!(document.fullscreenElement || document.webkitFullscreenElement);
  if (enter && exit && (document.fullscreenEnabled || document.webkitFullscreenEnabled)) {
    expand.hidden=false;
    const sync=()=>{
      expand.setAttribute('aria-pressed', String(expanded()));
      expand.title=expanded()?'退出全屏':'全屏';
    };
    onActivate(expand,async()=>{
      try {
        if (expanded()) await exit.call(document);
        else await enter.call(root);
      } catch { expand.hidden=true; }
    });
    document.addEventListener('fullscreenchange',sync);
    document.addEventListener('webkitfullscreenchange',sync);
  }

  function response(active) {
    if(failed) return;
    const a=species[current];
    const hint=active && sound.needsClick;
    const idle=camera.index===9?'摸摸软软的肚皮':camera.index===8?'顺着背轻轻摸':
      camera.index?'摸摸背和尾巴':coarse.matches?'轻轻滑动，摸摸它':'左键抚摸，空白处转身';
    const reactions={
      tail:current==='bunny'?'小尾巴抖了抖':'尾巴摇了摇…',
      belly:'肚皮暖乎乎的…', back:'轻轻拱了拱背…', paw:'小爪子动了动…'
    };
    const line=drag?.axis?'松开就能摸啦':!active?idle:hint?'轻点它，听听声音':reactions[input.zone]||a.voice;
    const show=active && !hint && !drag?.axis && sound.enabled;
    if (line!==guide.textContent || $('meter').hidden===show) {
      guide.textContent=line;
      $('gesture').toggleAttribute('hidden',show);
      $('meter').hidden=!show;
    }
  }

  function draw(ms) {
    const now=ms*.001;
    const dt=lastFrame ? Math.max(0,Math.min(.06,(ms-lastFrame)*.001)) : .016;
    lastFrame=ms;
    const a=species[current];
    const reduced=motion.matches;
    const dog=current==='puppy', rabbit=current==='bunny';
    const holding=input.keyboard || (input.pressed&&input.inside);
    if (holding) input.stroke=now;
    const idle=now-input.stroke;
    const active=idle<.95;
    const moving=idle<.16 && input.inside;
    ease=approach(ease,active?1:0,dt,active?.19:.54);
    const intensity=idle<.58 ? .83+.17*input.speed : 0;
    level=approach(level,intensity,dt,active?.18:.51);
    input.speed=approach(input.speed,0,dt,.12);
    sound.play(level,input.speed);
    response(active || level>.15);

    // Ease into the hand, then lift the chin on an upward stroke. The head
    // turns around the neck while the forepaws stay resting on the blanket.
    const reach=holding || now-input.moved<2.1;
    const skull=camera.skull||a.skull;
    const localX=limit((input.x-skull[0])/205);
    const localY=limit((input.y-skull[1])/174);
    const right=reach ? localX:0;
    const down=reach ? localY:0;
    const cheek=['back','tail','belly'].includes(input.zone)?.38:1;
    const x=right*(.23+ease*.77*cheek)+(moving?input.vx*.21:0);
    const y=down*(.22+ease*.78)+(moving?input.vy*.19:0);
    lookX=approach(lookX,x,dt,.17);
    lookY=approach(lookY,y,dt,.21);
    const cycle=now*a.pace+.1*Math.sin(.9*now);
    const inhale=Math.sin(cycle)+.12*Math.sin(2*cycle);
    const nuzzle=ease*Math.sin(now*2.68);
    gazeX=approach(gazeX,right,dt,.075);
    gazeY=approach(gazeY,down,dt,.09);
    lift=approach(lift,input.zone==='chin' ? 1 : 0,dt,.17);
    knead=approach(knead,input.zone==='paw' ? 1 : 0,dt,.22);
    const chin=lift*.073;
    const roll=lookX*(dog?.112:.077)+nuzzle*.037+.008*Math.sin(now*.95);
    const yaw=-.071*lookX;
    const pitch=ease*(.049+chin)-lookY*.052+.012*nuzzle;
    const pat=ease*(7+6*Math.cos(now*2.74));
    if (now>nextEar) {
      nextEar=now+3.5+Math.random()*6;
      earAt=now;
      earSide=Math.random()<.5?-1:1;
    }
    const flick=Math.sin(Math.min(.44,Math.max(0,now-earAt))*14.28)*Math.exp(-4*Math.max(0,now-earAt));
    const twitch=(dog||rabbit?.058:.14)*flick;
    const relax=(dog||rabbit?-.029:.042)*ease;
    const left=relax+(earSide<0?twitch:0);
    const rightEar=relax+(earSide>0?twitch:0);
    const sniff=rabbit?2.7*Math.sin(now*12):.64*Math.cos(now*3.7);
    const tongue=dog && !camera.index?5*Math.sin(now*14)*(ease+.28):0;
    const press=idle<.8 || holding;
    lid=approach(lid,press?1:0,dt,press?.1:.19);
    const sinceBlink=now-nextBlink;
    const blink=smooth(0,.105,sinceBlink)*(1-smooth(.155,.37,sinceBlink));
    if (sinceBlink>.4) nextBlink=now+3.6+Math.random()*4.8;
    const closed=Math.max(smooth(.08,.9,lid),reduced?0:blink);
    const k=reduced?0:1;
    const face=camera.index?.72:1;
    const target=active ? input.zone==='belly'?1.02:input.zone==='back'?.86:.14:0;
    arch=approach(arch,target,dt,.24);
    tailJoy=approach(tailJoy,active && input.zone==='tail'?1:0,dt,.23);
    arc=approach(arc,arcGoal,dt,.056);
    const wag=(rabbit?1.1:3)+(dog?14:rabbit?2:6)*ease+(rabbit?8:21)*tailJoy;
    const phase=now*(dog?6.9:rabbit?9.8:3.6)+.36*Math.sin(1.7*now);
    const spine=arch*(.74+.32*Math.sin(now*3.73)+.17*input.speed);
    artist.draw(view,{
      angles:[pitch*k*face,yaw*k*face,roll*k*face],
      movement:[phase,wag*k,spine*k,arc*k],
      shift:[(lookX*8+nuzzle*5)*k,(pat+lookY*6)*k,10*ease*k],
      muscles:[inhale*k,left*k,rightEar*k,sniff*k],
      traits:[skull[1]-(dog||rabbit?95:83),tongue*k,Math.sin(now*4.4)*ease*((dog||rabbit?2:3.7)+3*knead)*k],
      blink:closed,
      gaze:[gazeX*(rabbit?.04:.125)*k,gazeY*.085*k],
      touch:[input.x,input.y,k*(input.inside?Math.min(1,input.speed+.18*ease):0)]
    });
  }

  function tick(ms) {
    if (ready && !document.hidden) {
      const busy=drag?.axis || Math.abs(arc)>.002 || level>.02 || input.speed>.03 || ms*.001-input.stroke<2.8;
      if (!lastFrame || ms-lastFrame>=(busy?14:32)) draw(ms);
    }
    requestAnimationFrame(tick);
  }
  const sun=document.querySelector('.sunlight');
  for (let i=0;i<18;i++) {
    const mote=document.createElement('i');
    const size=.9+Math.random()*2.3;
    mote.style.cssText='left:'+Math.random()*72+'%;top:'+Math.random()*76+'%;width:'+size+
      'px;height:'+size+'px;animation-delay:-'+Math.random()*20+'s;animation-duration:'+(9+Math.random()*16)+'s';
    sun.appendChild(mote);
  }
  initRenderer();
  new ResizeObserver(()=>{
    fit();
    if(wanted.index===9 && Views.describe(wanted.key,9).vertical!==wanted.vertical) {
      choose(wanted.key,9);
    }
  }).observe(stage);
  fit();
  choose('kitty');
  requestAnimationFrame(tick);
})();
