// The public site reads relative paths. A self-contained file can supply
// the same assets as embedded data URLs.
function petAsset(path) { return window.momoFiles?.[path] || path; }

// A single looping voice plus a soft, speed-sensitive rustle. No sound on page load.
function createSound(button) {
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  let local = (location.protocol === 'file:' && !window.momoFiles) || !AudioEngine;
  const pending = new Map();
  const buffers = new Map();
  let context, voice, brush, enabled = true, activated = false;
  let current = 'kitty';
  let lastLevel = 0;
  try { enabled = localStorage.getItem('island.sound') !== 'off'; } catch {}

  function updateButton() {
    button.setAttribute('aria-pressed', String(enabled));
    button.title = enabled ? '关闭声音' : '开启声音';
  }
  updateButton();

  function prepare(key) {
    if (pending.has(key)) return;
    const url = petAsset('assets/' + key + '.mp3');
    if (local) {
      const player = new Audio(url);
      player.loop = true;
      player.preload = 'auto';
      pending.set(key,player);
    } else {
      const bytes = fetch(url).then(response => {
        if (!response.ok) throw new Error('Audio unavailable');
        return response.arrayBuffer();
      }).catch(() => { pending.delete(key); return null; });
      pending.set(key,bytes);
    }
  }

  function decode(key) {
    if (local || !context || buffers.has(key)) return;
    prepare(key);
    buffers.set(key,null);
    pending.get(key).then(bytes => {
      if (!bytes) { buffers.delete(key); return; }
      return context.decodeAudioData(bytes.slice(0)).then(buffer => buffers.set(key,buffer));
    }).catch(() => buffers.delete(key));
  }

  function startBrush() {
    const hz = context.sampleRate;
    const noise = context.createBuffer(1,hz*2,hz);
    const data = noise.getChannelData(0);
    for (let i=0; i<data.length; i++) data[i] = Math.random()*2-1;
    const air = context.createBufferSource();
    air.buffer = noise;
    air.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1250;
    brush = context.createGain();
    brush.gain.value = 0;
    air.connect(filter).connect(brush).connect(context.destination);
    air.start();
  }

  function unlock() {
    if (!enabled || document.hidden) return;
    activated = true;
    if (local) return;
    if (!context) {
      try {
        context = new AudioEngine();
        startBrush();
      } catch {
        // Retain ordinary media playback on browsers with Web Audio disabled.
        context?.close?.().catch(()=>{});
        context = brush = null;
        local = true;
        pending.clear();
        prepare(current);
        return;
      }
    }
    if (context.state !== 'running') context.resume().catch(() => {});
    decode(current);
  }

  function stop(immediate = false) {
    if (brush) brush.gain.setTargetAtTime(0,context.currentTime,.02);
    lastLevel = 0;
    if (!voice) return;
    if (local) {
      voice.pause();
      voice.currentTime = 0;
    } else {
      const t = context.currentTime;
      voice.gain.gain.setTargetAtTime(0,t,.018);
      voice.player.stop(t + (immediate?0:.1));
    }
    voice = null;
  }

  function select(key) {
    stop();
    current = key;
    prepare(key);
    decode(key);
  }

  function setEnabled(value) {
    enabled = value;
    if (enabled) unlock();
    else stop();
    updateButton();
    try { localStorage.setItem('island.sound',enabled?'on':'off'); } catch {}
  }

  function play(level, speed) {
    if (!activated || !enabled || document.hidden) return;
    if (level < .012 && speed < .01) {
      if (voice) stop();
      return;
    }
    const rate = Animals.species[current].speed;
    if (local) {
      if (!voice) {
        voice = pending.get(current);
        voice.playbackRate = rate;
        voice.volume = .01;
        voice.play().catch(() => { voice = null; activated = false; });
      }
      voice.volume = Math.min(1,level*.8);
      return;
    }
    if (context.state !== 'running') return;
    const now = context.currentTime;
    brush.gain.setTargetAtTime(.056*speed,now,.06);
    if (!voice) {
      if (!buffers.get(current)) return;
      const player = context.createBufferSource();
      player.buffer = buffers.get(current);
      player.loop = true;
      player.playbackRate.value = rate;
      const gain = context.createGain();
      gain.gain.value = 0;
      player.connect(gain).connect(context.destination);
      player.start();
      voice = { player, gain };
    }
    if (Math.abs(lastLevel-level) > .002) {
      voice.gain.gain.setTargetAtTime(level*.83,now,.045);
      lastLevel = level;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop(true);
      if (context) context.suspend().catch(() => {});
    } else if (activated && enabled) unlock();
  });
  window.addEventListener('pagehide', () => stop(true));
  prepare(current);
  return { unlock, play, select, setEnabled, stop,
    get enabled() { return enabled; },
    get needsClick() { return enabled && (!activated || (!local && context?.state !== 'running')); }
  };
}
