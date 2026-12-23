// The portrait, sounds and gestures also work without network access.
window.islandStats = function islandStats(species, choices) {
  'use strict';
  if (!/^https?:$/.test(location.protocol) || !window.crypto?.getRandomValues) return;
  const $ = id => document.getElementById(id);
  const open = $('popularity'), panel = $('ranking'), list = $('ranking-list');
  const keys = choices.map(b => b.dataset.key);
  const format = n => n.toLocaleString('zh-CN');
  const short = n => n >= 100000000 ? (n/100000000).toFixed(1)+'亿' :
    n >= 10000 ? (n/10000).toFixed(1).replace(/\.0$/,'')+'万' : format(n);
  const crown = '<svg class="crown" viewBox="0 0 32 28" aria-hidden="true"><path d="M2.7 8 10 13.5 16 3l6 10.5L29.3 8l-3.6 15H6.3Z"/><path d="M7.8 25.2h16.4" fill="none"/><circle cx="3" cy="7.5" r="2"/><circle cx="16" cy="3" r="2"/><circle cx="29" cy="7.5" r="2"/><path d="m16 13.5 2.5 3.3-2.5 3.3-2.5-3.3Z" style="stroke:none;fill:#fff4bb"/></svg>';
  const tokens = new Map(), queue = new Set(), sent = new Set();
  let selected = keys[0], latest, busy = false, timer, refreshSoon = false;
  let offline = false, previous = '';
  const rows = new Map();

  function token(scope) {
    if (tokens.has(scope)) return tokens.get(scope);
    const name = 'momo.anonymous.'+scope;
    let id;
    try { id = localStorage.getItem(name); } catch {}
    if (!/^[0-9a-f]{32}$/.test(id || '')) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');
      try { localStorage.setItem(name,id); } catch {}
    }
    tokens.set(scope,id);
    return id;
  }

  for (const button of choices) {
    const key = button.dataset.key;
    button.insertAdjacentHTML('beforeend',crown);
    const item = document.createElement('li');
    item.innerHTML = '<button type="button"><span class="rank-num"></span><span class="rank-photo"></span><span class="rank-name"></span><span class="medal" hidden></span><strong class="rank-total"></strong></button>';
    const photo = item.querySelector('.rank-photo');
    photo.classList.add('photo-'+key);
    photo.append(button.querySelector('img').cloneNode());
    item.querySelector('.rank-name').textContent = species[key].name;
    item.querySelector('button').addEventListener('click', () => {
      panel.close();
      if (key !== selected) button.click();
    });
    rows.set(key,item);
  }

  function caption() {
    if (!latest) return;
    const n = latest.counts[selected];
    $('touched').textContent = short(n)+' 人摸过';
    $('pop-count').title = format(n)+' 人摸过'+species[selected].name;
    $('pop-count').hidden = false;
  }

  function render(data) {
    latest = data;
    offline = false;
    open.hidden = false;
    open.classList.remove('unavailable');
    const {online, counts} = data;
    $('online').textContent = short(online)+' 人在线';
    open.setAttribute('aria-label',format(online)+' 人在线，查看人气榜');
    caption();
    const sorted = keys.slice().sort((a,b) => counts[b]-counts[a]);
    const peak = counts[sorted[0]];
    const winners = peak ? sorted.filter(key => counts[key] === peak) : [];
    const info = format(online)+' 人在线';
    $('rank-note').textContent = info + (peak ? ' · 按摸过它的人数排名' : ' · 谁会成为第一位人气王？');
    const signature = keys.map(k=>counts[k]).join(',');
    if (previous === signature) return;
    previous = signature;
    const focus = list.contains(document.activeElement) ? document.activeElement : null;
    const fragment = document.createDocumentFragment();
    sorted.forEach(key => {
      const n = counts[key], winner = winners.includes(key);
      const row = rows.get(key);
      const choice = choices[keys.indexOf(key)];
      choice.classList.toggle('champion',winner);
      const badge = winners.length > 1 ? '并列人气王' : '人气王';
      choice.setAttribute('aria-label',species[key].name+'，'+species[key].breed+'，'+format(n)+' 人摸过'+(winner?'，'+badge:''));
      row.classList.toggle('winner',winner);
      row.querySelector('.rank-num').innerHTML = winner ? crown : n ? String(sorted.findIndex(k => counts[k]===n)+1) : '–';
      row.querySelector('.medal').hidden = !winner;
      row.querySelector('.medal').textContent = badge;
      row.querySelector('.rank-total').textContent = format(n)+' 人';
      fragment.append(row);
    });
    list.replaceChildren(fragment);
    focus?.focus({preventScroll:true});
  }

  async function sync() {
    if (document.hidden || busy) return;
    clearTimeout(timer);
    refreshSoon = false;
    busy = true;
    const pet = queue.values().next().value;
    const timeout = new AbortController();
    const stop = setTimeout(() => timeout.abort(), 8500);
    try {
      const payload = {online:token('active')};
      if (pet) Object.assign(payload,{pet,mark:token(pet)});
      const response = await fetch('/api/island', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payload), credentials:'omit', cache:'no-store', keepalive:true, signal:timeout.signal
      });
      if (!response.ok) throw Error('island');
      const data = await response.json();
      const valid = n => Number.isSafeInteger(n) && n>=0;
      if (!valid(data.online) || !keys.every(k=>valid(data.counts?.[k]))) throw Error('counts');
      if (pet) { sent.add(pet); queue.delete(pet); }
      render(data);
    } catch {
      offline = true;
      open.hidden = false;
      open.classList.add('unavailable');
      open.setAttribute('aria-label','人气榜，正在重连');
      $('online').textContent = '重连中';
      $('rank-note').textContent = latest ? '正在重连，暂时显示上次的排名' : '正在重连，仍可以继续摸摸它们';
    } finally {
      clearTimeout(stop);
      busy = false;
      if (!document.hidden) {
        const delay = offline ? 10000 : queue.size || refreshSoon ? 0 : panel.open ? 7000 : 24000;
        timer = setTimeout(sync,delay);
      }
    }
  }

  open.addEventListener('click', () => {
    if (!panel.open) panel.showModal();
    if (busy) refreshSoon = true; else sync();
  });
  $('close-ranking').addEventListener('click', () => panel.close());
  panel.addEventListener('click', event => { if (event.target === panel) panel.close(); });
  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer);
    if (!document.hidden) sync();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) sync(); });
  window.addEventListener('online',sync);
  sync();
  return {
    select(key) { selected = key; caption(); },
    pet(key) {
      if (!keys.includes(key) || sent.has(key) || queue.has(key)) return;
      queue.add(key);
      if (!offline) sync();
    }
  };
};
