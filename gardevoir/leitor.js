// Observador isolado do Chromium. Não escreve no DOM nem solicita informações ao jogo.
(() => {
  'use strict';
  const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
  const fold = s => clean(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/[−–—]/g, '-').toLowerCase();
  const label = e => clean(e?.getAttribute('aria-label'));
  const visible = e => e.getClientRects().length && getComputedStyle(e).visibility === 'visible';
  function one(selector) {
    const matches = Array.from(document.querySelectorAll(selector)).filter(visible);
    return matches.length === 1 ? matches[0] : null;
  }
  function number(s, allowAbbreviation = false) {
    if (!s) return null;
    const raw = s.replace(/[\s$]/g, '');
    if (!/^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?[km]?$/.test(raw)) return null;
    if (!allowAbbreviation && /[,km]/.test(raw)) return null;
    const scale = raw.endsWith('m') ? 1e6 : raw.endsWith('k') ? 1e3 : 1;
    const value = Math.round(Number(raw.replace(/\./g, '').replace(',', '.').replace(/[km]$/, '')) * scale);
    return Number.isSafeInteger(value) ? value : null;
  }
  const amount = String.raw`([+-]?\s*\$?\s*[+-]?\s*\d[\d.]*(?:,\d+)?[km]?)(?![\d.,km])`;
  function counters(dock) {
    // Isolar a sessão evita confundir "PRÓXIMO NÍVEL" e "Histórico da rota".
    const t = fold(dock).split(/historico da rota|contratos da hunt|status da hunt/)[0];
    const duration = t.match(/\bsessao\s*:?\s*(\d{1,5}):([0-5]\d):([0-5]\d)\b/);
    const kills = number(t.match(/\bpokemons? derrotados\s*([\d.]+)/)?.[1] ??
      t.match(/⚔\ufe0f?\s*([\d.]+)/u)?.[1]);
    if (!duration || kills == null) return null;
    const seconds = +duration[1] * 3600 + +duration[2] * 60 + +duration[3];
    const caught = number(t.match(/\bpokemons? capturados\s*([\d.]+)/)?.[1] ??
      t.match(/◓\ufe0f?\s*([\d.]+)/u)?.[1]);
    if (caught != null && caught > kills) return null;
    const read = (pattern, approximate = false, tail = '') => {
      const m = t.match(new RegExp('\\b' + pattern + '\\s*' + amount + tail));
      return number(m?.[1], approximate);
    };
    const total = pattern => read(pattern + '(?!\\s*\\/)(?:\\s+i\\b)?', false, '(?!\\s*\\/)');
    const quantity = name => read(name + '\\s*[x×]');
    const abs = n => n == null ? null : Math.abs(n);
    const revives = [quantity('(?<!super )(?<!hyper )(?<!hiper )revive'), quantity('super revive'), quantity('h[yi]per revive')].filter(v => v != null);
    return {
      seconds, kills, caught,
      xp: read('xp ganha') ?? read('xp total'),
      xpRate: read('xp\\s*\\/\\s*h', true, '\\s+loot\\s*\\/') ?? read('xp\\s*\\/\\s*h', true),
      goldRate: read('saldo da cacada\\s*\\/\\s*h', true) ??
        read('saldo da cacada', true, '\\s*\\/\\s*h'),
      balance: total('saldo da cacada'),
      loot: total('loot recolhido'),
      care: abs(total('cura e revive')),
      capture: abs(total('investido em captura')),
      ultra: quantity('ultra ball'), legacy: quantity('legacy ball'),
      hyper: quantity('hiper pocao'),
      revive: revives.length === 1 ? revives[0] : null,
    };
  }
  function boosts() {
    // Só nomes conhecidos e multiplicadores. Temporizadores são deliberadamente ignorados.
    const s = fold(one('#boostStrip')?.innerText);
    const event = fold(label(one('button[aria-label^="Tem bônus ligado"]')));
    const tokens = [];
    for (const [k, pretty] of [['exp','EXP'],['shiny','Shiny'],['loot','Loot']]) {
      const factor = s.match(new RegExp('\\b' + k + '\\s+(\\d{1,2}(?:[.,]\\d{1,2})?)[x×]'))?.[1];
      const global = s.match(new RegExp('(\\d{1,2}(?:[.,]\\d{1,2})?)[x×]\\s+' + k + '\\s+global'))?.[1];
      if (factor) tokens.push(pretty+' '+factor+'x');
      if (global) tokens.push(global+'x '+pretty+' GLOBAL');
    }
    // A eficiência de loot (por exemplo, 80% na Mina de Ferro) é da rota.
    // Não a comparar como se fosse um bônus externo do perfil.
    if (event.includes('loot em dobro')) tokens.push('Loot evento 2x');
    if (event.includes('captura de shiny em dobro')) tokens.push('Shiny evento 2x');
    if (/exp(?:eriencia)? em dobro/.test(event)) tokens.push('EXP evento 2x');
    return tokens.sort().join(' · ').slice(0,150);
  }
  function snapshot() {
    if (location.origin !== 'https://pokelegacyonline.com.br' ||
        !/^\/jogar\/?$/.test(location.pathname) || window.top !== window) return null;
    const plate = one('.gba-plate');
    if (!plate) return null;
    const trainer = clean(plate.innerText).match(/^(.{1,40}?)\s+NV\.?\s*(\d{1,4})$/iu);
    const account = trainer?.[1] ?? label(plate).match(/^(.{1,40}?)\. (?:Seu perfil|Nível)/u)?.[1];
    const level = number(trainer?.[2] ?? label(plate).match(/Nível (\d{1,4})\b/u)?.[1]);
    if (!account || !/^[\p{L}\p{M}\p{N}_ .'-]+$/u.test(account) || !level) return null;
    const activeSlot = one('.mt-slot.active');
    const mon = clean(activeSlot?.title).match(/^(.+?)\s*·\s*em campo$/i)?.[1] || '';
    const pokemon = /^[\p{L}\p{M}\p{N} .’'♀♂:-]{1,50}$/u.test(mon) ? mon : '';
    const chip = clean(one('.hunt-area-chip')?.innerText).replace(/^📍\s*/u,'');
    const paused = one('.anz-pausa');
    const priorRoute = paused?.innerText?.split('\n').map(clean).find((line,i,rows)=>i>0&&/sessao pausada/.test(fold(rows[i-1])));
    const rawRoute = paused ? priorRoute : chip;
    const route = rawRoute && /^[\p{L}\p{M}\p{N} .’'()ºª-]{1,70}$/u.test(rawRoute) ? rawRoute : '';
    const bonuses = boosts();
    if (paused) return {account,level,pokemon,route,bonuses,active:false,seconds:0,kills:0,caught:null,
      xp:null,xpRate:null,goldRate:null,balance:null,loot:null,care:null,capture:null,ultra:null,legacy:null,hyper:null,revive:null};
    const dock = one('.hunt-dock');
    if (!dock || !route || !pokemon || !one('.mt-leave')) return null;
    const values = counters(dock.innerText);
    return values && {account, level, route, pokemon, active:true, bonuses, ...values};
  }
  // O navegador pode reduzir a frequência dos temporizadores em segundo plano.
  // Observar apenas o HUD permite receber mudanças reais quando a aba ainda roda.
  const HEARTBEAT=10_000, MIN_SEND=3_000, MIN_READ=450;
  const targets=['.hunt-dock','.anz-pausa','.hunt-area-chip','.mt-slot.active','.gba-plate'];
  let timer=null, observed=[], lastRead=-Infinity, sentAt=-Infinity, prior;
  const observer=new MutationObserver(()=>tick('hud'));
  function bind() {
    const next=targets.map(one).filter(Boolean);
    if (observed.length===next.length && observed.every((e,i)=>e===next[i])) return;
    observer.disconnect();
    observed=next;
    for(const el of next) observer.observe(el,{
      subtree:true,childList:true,characterData:true,attributes:true,
      attributeFilter:['title','aria-label']
    });
  }
  function stop(){
    if(timer!==null)clearInterval(timer);
    timer=null;
    observer.disconnect();
    observed=[];
  }
  function tick(reason='heartbeat') {
    try {
      if (!chrome.runtime?.id) return stop();
      const now=Date.now();
      if(reason==='hud' && now>=lastRead && now-lastRead<MIN_READ)return;
      lastRead=now;
      if(reason!=='hud'||observed.some(el=>!el.isConnected))bind();
      if(reason!=='refresh' && now>=sentAt && now-sentAt<MIN_SEND)return;
      const sample = snapshot();
      if(reason==='hud' && now>=sentAt && now-sentAt<HEARTBEAT) {
        // Mudanças puramente visuais e a passagem de segundos não geram rajadas.
        // Em uma troca de painel, aguardar uma leitura completa.
        if(!sample)return;
        const meaningful=['active','account','route','pokemon','level','kills','caught','xp','bonuses'];
        if(sample.seconds>=prior?.seconds && meaningful.every(k=>sample[k]===prior[k]))return;
      }
      prior=sample;
      sentAt=now;
      chrome.runtime.sendMessage({type:'sample',sample}).catch(()=>{});
    } catch {
      // O DOM pode desaparecer durante uma atualização. Tentar no próximo pulso.
      if(!chrome.runtime?.id)stop();
    }
  }
  function resume(){
    if(timer===null)timer=setInterval(tick,HEARTBEAT);
    tick('resume');
  }
  function suspend(){
    tick('suspend');
    stop();
    sentAt=-Infinity;
  }
  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if (sender.id === chrome.runtime.id && message?.type === 'refresh') {
      tick('refresh');
      reply({ok:true});
    }
  });
  document.addEventListener('visibilitychange',()=>tick('visibility'));
  document.addEventListener('freeze',suspend);
  document.addEventListener('resume',resume);
  window.addEventListener('pagehide',suspend);
  window.addEventListener('pageshow',resume);
  resume();
})();
