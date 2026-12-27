// ==UserScript==
// @name Gardevoir • Reposição local
// @version 3.8.1
// @match https://pokelegacyonline.com.br/jogar*
// @grant none
// @run-at document-idle
// ==/UserScript==
(() => {
'use strict';
let account='', releaseLock=null;
const RESERVE=100;
const low=(name,n)=>Number.isSafeInteger(n)&&n>=0&&n<=(name==='Ultra Ball'?RESERVE:0);
const routes=[
 {name:'Santuário Feérico',region:'Hoenn',lead:'Gengar',species:'Gardevoir',level:176,type:'Fada'},
 {name:'Fazenda de Kanto',region:'Kanto',lead:'Blaziken',species:'Tauros',level:75,type:'Normal'},
 {name:'Encosta Vulcânica',region:'Kanto',lead:'Gengar',species:'Rapidash',level:105,type:'Fogo'},
 {name:'Mina de Ferro',region:'Hoenn',lead:'Blaziken',species:'Mawile',level:118,type:'Metálico'},
 {name:'Torre Assombrada',region:'Kanto',lead:'Gengar',species:'Gastly',level:95,type:'Fantasma',material:true},
 {name:'Pico dos Lutadores',region:'Kanto',lead:'Gengar',species:'Machamp',level:138,type:'Lutador',missionOnly:true},
 {name:'Dojo de Hoenn',region:'Hoenn',lead:'Gengar',species:'Meditite',level:105,type:'Lutador',missionOnly:true},
 {name:'Núcleo Metálico',region:'Johto',lead:'Blaziken',species:'Scizor',level:142,type:'Metálico',missionOnly:true}
];
let route=routes[0], missionAt=0;
async function preferences(key,plan){
 const response=await chrome.runtime.sendMessage({type:'huntPrefs',key,plan});
 if(!response?.ok)throw Error('Preferências indisponíveis. Recarregue a extensão.');
 return response.plan;
}
const storage=globalThis.chrome?.runtime?.id?{
 get:async k=>({[k]:await preferences(k)}),
 set:async data=>preferences(...Object.entries(data)[0])
}:null;
const key=()=> 'hunt:'+account;
let plan={};
async function savePlan(patch){
 plan={...plan,...patch};
 if(storage)await storage.set({[key()]:plan});
}
function reserve(lv){
 const step=x=>Math.max(0,Math.min(5,x));
 return BATCH*(395+250*step(lv-145)+300*step(lv-245));
}
const routeName=()=>{const chip=one('.hunt-area-chip');return clean(chip?.querySelector('.hunt-area-chip-nome')?.textContent||txt(chip).replace('📍','')).normalize('NFC')};
// A rota real do jogo manda. As quatro rotas conhecidas servem só para viagem e
// desvio; uma rota fora da lista continua sendo caçada no mesmo lugar, sem
// travar a leitura de estoque, as vendas e a reposição.
const slotLead=()=>clean(one('.mt-slot.active')?.title).split(/\s*·\s*/)[0]||'';
function pausedRoute(){
 const box=one('.anz-pausa');
 if(!box)return '';
 const matches=routes.filter(r=>txt(box).includes(r.name));
 return matches.length===1?matches[0].name:'';
}
const observed=()=>{const n=routeName()||pausedRoute();const known=routes.find(r=>r.name===n);return known?known:{name:n,region:'',lead:slotLead(),species:'',level:0,type:'',local:true}};
const BATCH = 1000;
const guard = (ok,message) => { if(!ok) throw Error(message); };
const clean = v => String(v ?? '').replace(/\s+/g,' ').trim();
const txt = e => clean(e?.innerText ?? e?.textContent);
const num = s => /^\d{1,3}(?:\.\d{3})+$|^\d+$/.test(clean(s)) ? Number(clean(s).replaceAll('.','')) : NaN;
const cash = s => /^\$\s*[\d.]+$/.test(clean(s)) ? num(clean(s).replace('$','')) : NaN;
const fmt = v => v.toLocaleString('pt-BR');
const visible = e => Boolean(e?.isConnected && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
const all = (s,r=document) => Array.from(r.querySelectorAll(s)).filter(visible);
const one = (s,r=document) => {
 const a=all(s,r);
 guard(a.length<=1,'Mais de um controle para '+s);
 return a[0];
};
const label = e=>e?.getAttribute('aria-label')||'';
const sleep = ms=>new Promise(resolve=>setTimeout(resolve,ms));
function supplies(level){
 const revive = level<=150?['Revive',250]:level<=250?['Super Revive',1500]:['Hyper Revive',3000];
 return [['Ultra Ball',90],['Hiper Poção',55],revive];
}
function saleCandidates(cards){
 // Apenas duplicatas da espécie-alvo, nunca a última, nem os melhores exemplares.
 const normal=cards.filter(p=>p.name==='Gardevoir' && p.normal && Number.isInteger(p.iv) && p.iv>=0 && p.iv<=100 && p.stars>=1 && p.stars<=5);
 const best=normal.slice().sort((a,b)=>b.stars-a.stars || b.iv-a.iv)[0];
 return normal.filter(p=>p!==best && p.free && p.iv<=61 && p.stars<=3 && p.price>0);
}
if(location.origin!=='https://pokelegacyonline.com.br' || !/^\/jogar\/?$/.test(location.pathname) || window.top!==window || document.getElementById('gardevoir-assistente'))return;
const host=document.createElement('div');
host.id='gardevoir-assistente';
host.style.cssText='position:fixed;z-index:2147483646;right:10px;bottom:12px;max-width:calc(100vw - 24px);';
const panel=host.attachShadow({mode:'closed'});
panel.innerHTML='<style>:host{all:initial}section{width:264px;max-width:90vw;background:#10202b;color:#fff;font:13px/1.4 system-ui;padding:12px;border:1px solid #467173;border-radius:14px;box-shadow:0 4px 18px #0005}p{margin:6px 0;overflow-wrap:anywhere}button{cursor:pointer;background:#78efd0;color:#091b27;border:none;border-radius:7px;padding:7px 10px;font:bold 12px system-ui}button:disabled{opacity:.5}small{color:#bdd4dc}#fold{float:right;padding:2px 7px}#log{margin:8px 0}#policy{display:block;background:#163a3c;color:#95ffdf;font-weight:700;border-left:3px solid #78efd0;padding:5px 8px;border-radius:4px;overflow-wrap:anywhere}#policy[data-state=waiting]{background:#34312d;color:#ffe0a4;border-color:#eaba68}#events{max-height:105px;overflow:auto;white-space:pre-line;margin-bottom:0}input{vertical-align:middle}label{display:block}</style><section><button id="fold">−</button><b>Gardevoir · Automação 3.8.1</b><p id="state">Desligado</p><div id="detail"><small>Risco de punição por automação externa. Vendas definitivas. Compra 1.000 de cada suprimento zerado.</small><label><input id="mons" type="checkbox" checked>Vender duplicatas fracas de Gardevoir</label><label><input id="tasks" type="checkbox" checked>Missões diárias e contratos</label><label><input id="travel" type="checkbox" checked>Rotas do Diário e desvios de missão</label><label><input id="dry" type="checkbox">Só conferir estoque</label></div><div id="log" aria-label="Registro do Gardevoir"><span id="policy" role="status">Estratégia · aguardando o Diário</span><p id="events"></p></div><button id="toggle">Iniciar</button></section>';
document.body.append(host);
const el=id=>panel.getElementById(id);
const owner=document.createElement('p');
owner.id='owner';
el('state').before(owner);
el('detail').querySelector('small').textContent='Vendas definitivas. Risco de banimento. Lotes de 1.000 ao zerar cura ou revive, ou chegar a 100 Ultra Balls. Uma conta por perfil.';
const trainerName=()=>clean(label(one('.gba-plate')).split('. Seu perfil')[0].split('. Nível')[0]);
function refreshOwner(){
 if(!running)owner.textContent='Perfil · '+(trainerName()||'aguardando treinador');
}
const note=s=>{if(running||!s.startsWith('Ativo ·'))el('state').textContent=s};
function report(text){
 if(storage&&account&&globalThis.chrome?.runtime?.id)chrome.runtime.sendMessage({type:'saleStatus',account,text:clean(text).slice(0,230)}).catch(()=>{});
}
const log=s=>{report(s);el('events').textContent=(new Date().toLocaleTimeString('pt-BR')+' '+s+'\n'+el('events').textContent).slice(0,1800)};
el('fold').onclick=()=>{const d=el('detail');d.hidden=!d.hidden;el('events').hidden=d.hidden;el('fold').textContent=d.hidden?'+':'−'};
let running=false,busy=false,cycle=false,guardTimer=0,next=0,visits=[],lastWarning='',lastCheck=0,panelSince=0,rearm=0;
refreshOwner();
setInterval(refreshOwner,3000);
const market=()=>one('section.mercado-local');
function identity(){
 const e=one('.gba-plate');
 guard(account && trainerName()===account,'Perfil divergente ou jogo indisponível');
 const level=num(label(e).match(/Nível (\d+)/)?.[1]);
 guard(level>0,'Nível não reconhecido');
 return level;
}
function atHunt(){
 const name=routeName().toLocaleLowerCase('pt-BR');
 return name.includes(route.name.toLocaleLowerCase('pt-BR')) && !!one('.mt-leave');
}
function paused(){
 const p=one('.anz-pausa');
 return p && txt(p).includes(route.name) && one('.anz-pausa__voltar',p);
}
function active(){
 guard(!storage||globalThis.chrome?.runtime?.id,'Extensão recarregada. Atualize a aba do jogo');
 guard(running && host.isConnected,'Interrompido');
 guard(location.origin==='https://pokelegacyonline.com.br' && /^\/jogar\/?$/.test(location.pathname),'Página alterada');
 identity();
 guard(!all('[aria-modal=true],dialog[open],[role=dialog]').some(x=>/captcha|verificação humana|sou humano|desconectado|reconectar/i.test(txt(x))),'Verificação manual necessária');
}
function confirmed(){
 const t=clean(one('.mt-slot.active')?.title).toLocaleLowerCase('pt-BR');
 if(!atHunt())return false;
 // Rota fora da lista: o Pokémon em campo é o que o próprio jogo colocou lá.
 if(route.local)return t.includes('em campo');
 return t.includes(route.lead.toLocaleLowerCase('pt-BR'))&&t.includes('em campo');
}
function field(){
 guard(confirmed(),'Exige '+route.lead+' em campo em '+route.name);
}
function city(){
 active();
 guard(paused() && !atHunt(),'Sessão pausada não reconhecida');
}
// Em aba em segundo plano o Brave reduz os temporizadores. Janelas curtas de
// espera viram uma única tentativa e falham; a margem maior sustenta a noite.
async function until(fn,msg,ms=45000){
 const end=Date.now()+ms;
 do{
  active();
  const v=fn();
  if(v)return v;
  await sleep(250);
 }while(Date.now()<end);
 throw Error(msg);
}
async function click(b){
 active();
 guard(visible(b) && !b.disabled && b.getAttribute('aria-disabled')!=='true','Controle indisponível');
 b.click();
 await sleep(340);
}
const helperButton=()=>one('button[aria-label^="Poke Helper."]');
// Não modificar campos em edição. Só adiar enquetes reconhecidas e sem resposta marcada.
const blockers=()=>all('.pl-window:not(.gba-miniteam,.hunt-dock,.hunt-status,.jt-widget,.rl-dock),dialog[open],[aria-modal="true"]');
const blocked=()=>blockers().length>0||Boolean(document.activeElement?.matches('input,textarea,[contenteditable=true]'));
async function postponePoll(){
 const poll=one('.opoll-panel');
 if(!poll||el('dry').checked||!txt(poll).includes('Enquete oficial')||
    poll.querySelector('input:checked,[aria-pressed=true],[aria-selected=true],textarea')||
    document.activeElement?.matches('input,textarea,[contenteditable=true]'))return false;
 const later=one('button.opoll-later',poll);
 if(!later||txt(later)!=='Responder depois'||later.disabled)return false;
 field();
 await click(later);
 log('Enquete adiada sem votar');
 return true;
}
async function inventory(){
 field();
 guard(!one('.helper-close'),'Feche o Helper antes da leitura');
 await click(helperButton());
 const result={};
 try {
  await until(()=>one('.helper-close'),'Helper não abriu');
  const names=supplies(identity());
  for(const [id,name] of [['hpPotEnabled',names[1][0]],['hpRevEnabled',names[2][0]],['hpCatchEnabled',names[0][0]]]){
   await until(confirmed,'Equipe ou rota sem confirmação');
   const sw=document.getElementById(id);
   guard(sw?.checked,'Ative '+id+' no Helper');
   const card=sw.closest('.helper-card');
   const tile=()=>all('button.helper-tile',document.getElementById(id).closest('.helper-card')).find(b=>b.title.startsWith(name+' —') && (id==='hpCatchEnabled'?b.title.includes('bola padrão'):b.classList.contains('sel')));
   if(!tile() && !card.classList.contains('open')){
    const head=one('.helper-head',card);
    guard(head && (id==='hpCatchEnabled'||txt(head).includes(name)),'Confira a configuração de '+name);
    await click(head);
   }
   const b=await until(tile,'Não reconheci o estoque de '+name,90000);
   result[name]=num(b.title.match(/—\s*([\d.]+)x\b/)?.[1]);
   guard(Number.isSafeInteger(result[name]),'Quantidade ilegível para '+name);
   if(id==='hpCatchEnabled'){
    const catchCard=document.getElementById(id).closest('.helper-card');
    const shiny=all('button.helper-tile',catchCard).find(t=>t.title.includes('bola dos shinies'));
    guard(document.getElementById('hpShinyEnabled')?.checked,'Ative Capturar TODO shiny no Helper');
    const legacy=shiny?.title.match(/^Legacy Ball — ([\d.]+)x/);
    guard(legacy||shiny?.title.startsWith('Ultra Ball —'),'Confira a bola de shiny. Use Legacy ou Ultra.');
    if(legacy){
     const first=all('.hsq-list .hsq-row',catchCard)[0];
     guard(document.getElementById('hpAutoSwapBall')?.checked && first?.dataset.hpSwapRow==='ultra_ball' && txt(one('.hsq-num',first))==='1' && first.querySelector('input')?.checked!==false,'Ligue a troca automática com Ultra em primeiro lugar');
     const n=num(legacy[1]);
     log(n?'Shiny: '+fmt(n)+' Legacy → Ultra':'Shiny: reserva Ultra em uso');
    }else log('Shiny: Ultra Ball');
   }
  }
 }finally{
  const close=one('.helper-close');
  if(running && close)await click(close);
 }
 return result;
}
function store(){
 city();
 const root=market();
 guard(root && txt(one('#mercadoLocalTitle',root))==='Mercado Local','Mercado Local não confirmado');
 return root;
}
function gold(){
 const v=cash(txt(one('.mkt-wallet-cash b',store())));
 guard(Number.isSafeInteger(v),'Saldo ilegível');
 return v;
}
// A carteira só é legível no Mercado Local. Encaminho o saldo ao Diário a cada
// viagem, para que o aplicativo mostre o caixa sem depender de leitura manual.
async function sendWallet(){
 if(!globalThis.chrome?.runtime?.id||!account)return;
 try{
  const v=gold();
  if(Number.isSafeInteger(v))await chrome.runtime.sendMessage({type:'wallet',wallet:v,account});
 }catch{}
}
async function tab(name,selector){
 const b=one('[data-localtab="'+name+'"]',store());
 if(b?.getAttribute('aria-current')!=='true')await click(b);
 await until(()=>all(selector,store()).length,'A aba '+name+' não carregou');
}
async function transition(action){
 const change=restore=>chrome.runtime.sendMessage({type:'transition',restore}).catch(()=>null);
 const restored=storage&&(await change(true))?.changed;
 try{await action()}finally{if(restored)await change(false)}
}
function expectedFainted(){
 return all('.mt-slot').some(b=>[b.title,label(b)].some(v=>clean(v)===route.lead+' · desmaiado'));
}
function checkRecoveryField(recovery){
 if(recovery){
  active();
  guard(atHunt()&&expectedFainted(),'Pokémon esperado não confirmado como desmaiado');
 }else field();
}
async function healExpected(){
 city();
 if(expectedFainted()){
  const btn=one('button[data-heal-team][title*="de graça"]');
  guard(btn,'Cura gratuita não localizada. Confira o Pokécenter');
  note('Curando equipe na cidade');
  await click(btn);
  await until(()=>!expectedFainted()&&teamSlots(route.lead).length===1,'Cura da equipe não confirmada',90000);
 }
 city();
 const slots=teamSlots(route.lead);
 guard(slots.length===1,'Equipe ambígua para '+route.lead);
 if(one('.mt-slot.active')?.title!==route.lead+' · em campo'){
  await click(slots[0]);
  await until(()=>one('.mt-slot.active')?.title===route.lead+' · em campo','Pokémon não voltou ao campo',15000);
 }
}
async function reachCity(recovery=false){
 checkRecoveryField(recovery);
 note('Voltando à cidade');
 await transition(async()=>{
  checkRecoveryField(recovery);
  await click(one('.mt-leave'));
  await until(()=>paused()&&!atHunt(),'Não encontrei a sessão pausada',240000);
  report('Cidade confirmada');
 });
 city();
}
async function openCity(recovery=false){
 if(recovery&&paused()&&!atHunt())city();
 else await reachCity(recovery);
 if(recovery)await healExpected();
 const shop=()=>one('button[aria-label^="Mercado Local."]');
 if(!shop())await click(all('button.hudbar-group-btn').find(b=>txt(b)==='Comércio'));
 await click(await until(shop,'Mercado Local indisponível'));
 await until(market,'O personagem não chegou à loja',180000);
 await tab('buy','.mlo-card');
}
async function sellLoot(){
 note('Conferindo sobras de caça');
 await tab('sell','.mlo-sellwrap');
 const junk=()=>one('[data-localcat="junk"]',store());
 if(junk()?.dataset.active!=='true')await click(junk());
 function check(){
  const root=store();
  guard(junk()?.dataset.active==='true' && txt(junk()).includes('Sobra de caça') && one('[data-localsearch]',root)?.value==='','Filtro de sobras não confirmado');
  const rows=all('.mlo-sell-row',root);
  guard(rows.length===num(txt(one('.mkt-chip-count',junk()))) && rows.every(r=>r.classList.contains('is-junk')&&!/pedra|shiny|stone|held|addon|token|chave|gem|essence|legacy|bilhete|orb|escama|protegido/i.test(txt(r))),'Lista de sobras inconsistente');
  return rows;
 }
 const rows=check();
 if(!rows.length){log('Nenhuma sobra comum');return}
 const count=()=>num(txt(one('.mlo-sellbar-info span:first-child b',store())));
 guard(count()===0,'Há itens pré-selecionados');
 const before=gold();
 // O NPC muda o ícone de seleção e reordena linhas. O conteúdo do item deve permanecer igual.
 const signature=r=>JSON.stringify([r.getAttribute('data-localsell'),txt(r).replace(/^[^\p{L}\p{N}$]+/u,'').replace(/[✓✔☐☑□■]+$/u,'').trim()]);
 const original=rows.map(signature).sort();
 guard(!rows.some(r=>r.getAttribute('aria-pressed')==='true'),'Há linhas selecionadas');
 await click(one('[data-localselectall]',store()));
 const total=cash(txt(one('.mlo-sellbar-info .mkt-price',store())));
 function reviewLoot(){
 const b=one('#btnConfirmLocalSell',store());
 const selected=check();
 const allTotal=cash(txt(one('.mlo-sellbar-all b',store())));
 const price=cash(txt(b).match(/^vender por\s*(\$\s*[\d.]+)$/i)?.[1]);
 const chosen=selected.filter(r=>r.getAttribute('aria-pressed')==='true');
 const marked=chosen.length;
 const current=selected.map(signature).sort();
 const mismatch=current.findIndex((v,i)=>v!==original[i]);
 report('Seleção '+count()+'/'+rows.length+' · marcadas '+marked+' · total '+total+' · resumo '+allTotal+' · botão '+price+' · '+chosen.map(r=>txt(r).slice(0,40)).join(', '));
 if(mismatch>=0)report('Linha mudou · '+original[mismatch]+' → '+current[mismatch]);
 guard(Number.isSafeInteger(total)&&total>0&&price===total&&allTotal===total&&marked>0&&count()===marked&&selected.length===original.length&&
   chosen.every(r=>!r.disabled&&r.getAttribute('aria-disabled')!=='true'&&!/bloqueado|favorito|equipado|revive|poção|ball\b/i.test(txt(r)))&&
   mismatch===-1&&gold()===before,'Lote de loot divergente');
 guard(cash(txt(one('.mlo-sellbar-info .mkt-price',store())))===total,'Resumo de venda alterado');
 return b;
 }
 reviewLoot();
 await transaction('venda de sobras',reviewLoot,()=>gold()===before+total,'Venda de loot não confirmada. Não vou repetir.');
 log('Sobras +'+fmt(total)+' · saldo '+fmt(before)+' → '+fmt(gold()));
}
function readCards(){
 return all('button.mlp-card-select',store()).map(b=>{
  const name=txt(one('.mlp-name',b));
  const lock=one('.mlp-salelock',b.closest('article'));
  const stars=txt(one('.mlp-stars',b));
  return {
   b,name,id:b.dataset.heathersel,
   iv:num(txt(one('.mlp-iv-row b',b)).replace('%','')),
   stars:/^★+☆*$/.test(stars)&&stars.length===5?stars.split('☆')[0].length:0,
   normal:!!one('[data-tip-dex="282"][data-tip-shiny="0"]',b),
   free:!b.disabled && label(b)===name && lock?.getAttribute('aria-pressed')==='false' && !one('.mkt-tag',b) && !/time|shiny|protegido|mega|addon|held/i.test(txt(b)),
   price:cash(txt(one('.mlp-price',b)))
  };
 });
}
async function sellDuplicates(){
 if(!el('mons').checked)return;
 note('Conferindo duplicatas de Gardevoir');
 await tab('pokemon','.mlp-bar');
 const count=()=>num(txt(one('.mlp-selcount b',store())));
 guard(count()===0,'Há Pokémon selecionados manualmente');
 const targets=saleCandidates(readCards()).slice(0,30);
 if(!targets.length)return;
 const sum=targets.reduce((s,p)=>s+p.price,0),before=gold();
 const ids=new Set(targets.map(t=>t.id));
 guard(ids.size===targets.length && !ids.has(undefined),'Identificação ambígua');
 for(const p of targets){
  const now=saleCandidates(readCards()).find(t=>t.id===p.id);
  guard(now && now.b.getAttribute('aria-pressed')==='false','A lista de Pokémon mudou');
  await click(now.b);
 }
 function validate(){
  const list=readCards();
  const selected=list.filter(t=>t.b.getAttribute('aria-pressed')==='true');
  const eligible=saleCandidates(list);
  guard(count()===ids.size && selected.length===ids.size && selected.every(p=>ids.has(p.id)&&eligible.includes(p)) && cash(txt(one('.mlp-total b',store())))===sum,'Seleção de Pokémon divergente');
 }
 validate();
 await click(one('[data-heatheropenconfirm]',store()));
 const confirmButtons=()=>all('button',store()).filter(b=>txt(b)==='Vender '+targets.length);
 await until(()=>confirmButtons().length===1,'Falta confirmação da Heather');
 function reviewDuplicates(){
 const [confirm]=confirmButtons();
 guard(confirmButtons().length===1&&gold()===before,'Confirmação de duplicatas divergente');
 validate();
 const box=all('div,section,article,dialog',store()).filter(e=>e.contains(confirm) && txt(e).includes('Não dá para desfazer') && txt(e).includes('Você recebe $'+fmt(sum))).pop();
 guard(box && txt(box).includes('Você vai vender '+targets.length+' Pokémon') && !/4★|5★|no seu time/i.test(txt(box)),'Resumo de venda inesperado');
 return confirm;
 }
 reviewDuplicates();
 await transaction('venda de duplicatas',reviewDuplicates,()=>gold()===before+sum,'Venda de Pokémon sem confirmação. Não vou repetir.');
 log(targets.length+' duplicatas +'+fmt(sum));
}
function item(name){
 const matches=all('.mlo-card',store()).filter(e=>txt(one('.mlo-card-name',e))===name);
 guard(matches.length===1,'Produto ausente ou ambíguo: '+name);
 return matches[0];
}
function owned(name){
 const s=one('.mlo-card-owned',item(name));
 if(/^você não tem nenhum(a)?$/i.test(txt(s)))return 0;
 return num(txt(one('b',s)));
}
async function transaction(kind,review,confirmed,error){
 guard(!plan.pending,'Operação pendente de conferência');
 await savePlan({pending:kind});
 // O NPC pode recriar o botão enquanto o Brave grava a intenção. Revalidar
 // na mesma tarefa do clique. Depois do envio, jamais clicar novamente.
 let dispatched=false;
 try{
  const deadline=Date.now()+15000;
  do{
   active();
   const button=review();
   if(visible(button)&&!button.disabled&&button.getAttribute('aria-disabled')!=='true'){
    dispatched=true;
    button.click();
    break;
   }
   await sleep(250);
  }while(Date.now()<deadline);
  guard(dispatched,'Botão não liberado antes da transação. Nenhum clique enviado.');
  await until(confirmed,error);
 }catch(e){
  if(!dispatched)await savePlan({pending:null});
  throw e;
 }
 await savePlan({pending:null});
}
async function refill(name,price,quantity=BATCH){
 note('Repondo '+name);
 const before=gold(),cost=price*quantity;
 const initial=owned(name);
 guard(low(name,initial) && before>=cost,'Saldo insuficiente ou estoque alterado');
 if(!one('.mlo-qty',item(name)))await click(one('.mlo-buy',item(name)));
 if(quantity===BATCH)await click(await until(()=>one('[data-buyqty-set="1000"]',item(name)),'Seletor de lote indisponível'));
 else{
  const input=one('input.mlo-qty-num',item(name));
  guard(input&&quantity>0&&quantity<=500,'Quantidade de emergência inválida');
  input.value=String(quantity);
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.dispatchEvent(new Event('change',{bubbles:true}));
 }
 function reviewPurchase(){
 const article=item(name);
 const buy=one('.mlo-qty-confirm',article);
 if(!buy)return null;
 guard(owned(name)===initial && gold()===before && cash(txt(one('.mlo-card-price .mkt-price',article)))===price &&
  Number(one('.mlo-qty-num',article)?.value)===quantity && cash(txt(one('[data-buyqty-total]',article)))===cost &&
  num(txt(buy).match(/^COMPRAR\s*×\s*([\d.]+)$/i)?.[1])===quantity,'Preço ou lote de '+name+' mudou');
 return buy;
 }
 await transaction('compra de '+name,reviewPurchase,()=>gold()===before-cost && owned(name)===initial+quantity,'Compra de '+name+' não confirmada. Não vou repetir.');
 log(fmt(quantity)+' '+name+' −'+fmt(cost));
}
// Única visita à vitrine por viagem de reposição. Nenhum comando de negociação.
async function scanShinies(){
 const reader=globalThis.gardevoirMarket;
 if(!storage||!reader||!running||plan.pending||el('dry').checked)return;
 const send=async body=>{
  const reply=await chrome.runtime.sendMessage({type:'strategy',account,...body});
  guard(reply?.ok,'Diário sem confirmação');
  return reply;
 };
 const root=()=>one('.mercado-global');
 const panel=()=>{
  const m=root();
  return m&&txt(one('#mercadoGlobalTitle',m))==='Mercado Global'?m:null;
 };
 const start=Date.now(),deadline=start+60000;
 const check=()=>{
  city();
  guard(!plan.pending&&!market()&&one('.mt-slot.active')?.title===route.lead+' · em campo','Sessão alterada');
  guard(Date.now()<deadline,'Tempo da vitrine esgotado');
 };
 async function waitFor(fn,message,ms=8000){
  return until(()=>{check();return fn()},message,ms);
 }
 let opened=false,total=0,loaded=0,complete=false,problem='',attempted=false;
 const sent=new Set();
 try{
  check();
  guard(!root()&&!blocked(),'Outro painel aberto');
  const ready=await send({marketReady:true});
  if(!ready.limit)return;
  check();
  attempted=true;
  reader.pause(true);
  note('Consultando o Mercado Global');
  const shop=()=>one('button[aria-label^="Mercado Global."]');
  if(!shop())await click(all('button.hudbar-group-btn').find(b=>txt(b)==='Comércio'));
  const entry=await waitFor(shop,'Mercado Global indisponível');
  check();
  opened=true;
  await click(entry);
  await waitFor(panel,'Vitrine não abriu',25000);
  const filter=()=>one('.mgl-monfilters select[data-mkshinysel]',panel());
  if(!filter()){
   const category=await waitFor(()=>{
    const buttons=all('nav button, .mkt-nav button, button[data-mkcat="pokemon"]',panel()).filter(b=>txt(b)==='Pokémon');
    return buttons.length===1&&buttons[0];
   },'Categoria Pokémon ausente');
   await click(category);
  }
  const foot=()=>txt(one('.mgg-tfoot',panel())).match(/^([\d.]+) de ([\d.]+) espécies?$/i);
  const rows=()=>all('.mgg-tbody button.mgg-row[data-mkgroup]',panel());
  const signature=()=>[foot()?.[2],...rows().slice(0,4).map(b=>txt(b))].join('|');
  const pick=await waitFor(()=>filter()&&foot()&&rows().length&&filter(),'Lista de Pokémon incompleta');
  guard(one('input[data-mksearch]',panel())?.value===''&&
   all('.mgl-monfilters select:not([data-mkshinysel])',panel()).every(s=>s.selectedIndex===0),'Filtros personalizados na vitrine');
  const before=signature(),changed=pick.value!=='only';
  const only=[...pick.options].find(o=>o.value==='only'&&txt(o)==='Só Shiny');
  guard(only,'Filtro shiny não encontrado');
  if(changed){
   pick.value=only.value;
   // A vitrine processa o filtro no input. Alguns controles são recriados durante a atualização.
   pick.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
   if(pick.isConnected)pick.dispatchEvent(new Event('change',{bubbles:true}));
  }
  await waitFor(()=>filter()?.value==='only'&&foot()&&(!changed||signature()!==before),'Filtro shiny não confirmado',18000);
  await sleep(500);
  // Confirmar também uma ficha individual antes de confiar nos preços agrupados.
  const confirmedList=()=>{
   const m=panel();
   if(!m||!foot()||filter()?.value!=='only')return false;
   const offers=reader.readOffers(m,true);
   const individual=reader.readOffers(m);
   return individual.some(i=>offers.some(o=>o.species===i.species&&o.currency===i.currency&&o.price===i.price));
  };
  if(!confirmedList()){
   const first=rows()[0];
   guard(first&&!first.querySelector('[data-mkbuy]'),'Sem espécie para conferir');
   await click(first);
  }
  await waitFor(confirmedList,'A ficha não confirmou o menor preço shiny');
  for(let page=0;page<42;page++){
   check();
   const info=foot();
   guard(info&&filter()?.value==='only','Filtro alterado');
   const count=num(info[1]);
   if(!total)total=num(info[2]);
   guard(total===num(info[2])&&count>loaded&&count<=total&&count===rows().length,'Lista de anúncios mudou');
   const offers=reader.readOffers(panel(),true);
   guard(offers.length>0,'Sem cotações válidas');
   loaded=count;
   note('Preços shiny · '+loaded+' de '+total);
   const pending=offers.filter(o=>!sent.has(o.species+'|'+o.currency));
   for(let i=0;i<pending.length;i+=20){
    check();
    const chunk=pending.slice(i,i+20);
    await send({offers:chunk});
    chunk.forEach(o=>sent.add(o.species+'|'+o.currency));
   }
   if(loaded===total){complete=sent.size===total;break}
   check();
   const more=one('button.mgg-more[data-mkloadmore]',panel());
   guard(more&&txt(more)==='Carregar mais','Fim da lista não confirmado');
   await click(more);
   await waitFor(()=>foot()&&num(foot()[1])>loaded,'Próximo lote não carregou');
  }
 }catch(e){problem=e.message}
 finally{
  if(attempted){
   try{
    if(opened&&running&&panel()){
     city();
     const close=one('button.mercado-global-close',panel());
     if(close)await click(close);
     if(root())await until(()=>!root(),'Vitrine aberta',4000);
    }
   }catch(e){problem=problem||e.message}
   reader.pause(false);
   if(running){
    city();
    try{
     const ack=await send({scan:{start,total,complete}});
     log('Mercado shiny · '+(ack.complete?'completo':'parcial')+' · '+ack.count+' de '+total+(problem?' · '+problem:''));
    }catch{log('Mercado shiny · envio incompleto')}
   }
  }else if(problem&&running)log('Mercado shiny indisponível · '+problem);
 }
}
async function trip(empty,lootOnly=false,recovery=false){
 cycle=true;
 try{
  visits=(plan.visits||visits).filter(t=>Date.now()-t<3600000);
  guard(lootOnly||visits.length<4,'Quatro retornos em uma hora. Confira o consumo.');
  if(!lootOnly)visits.push(Date.now());
  await savePlan({visits});
  report('Indo ao mercado');
  await openCity(recovery);
  if(recovery)empty=supplies(identity()).filter(([name])=>low(name,owned(name)));
  report('Mercado aberto · '+fmt(gold()));
  for(const [name] of empty)guard(low(name,owned(name)),'O NPC não confirmou estoque baixo de '+name);
  for(const [name,price] of empty)guard(cash(txt(one('.mlo-card-price .mkt-price',item(name))))===price,'Preço ou lote mudou antes da venda');
  // A triagem opcional não pode impedir uma compra urgente já coberta.
  for(const sell of (lootOnly?[sellLoot]:[sellLoot,sellDuplicates])){
   try{await sell()}catch(e){
    if(!running||plan.pending||!market()||/manual|perfil|interrompido|pendente/i.test(e.message))throw e;
    city();
    log('Venda ignorada · '+e.message);
   }
  }
  await tab('buy','.mlo-card');
  const budget=gold();
  const due=empty.reduce((n,[,price])=>n+price*BATCH,0);
  let orders=empty.map(([name,price])=>({name,price,quantity:BATCH}));
  if(due>budget){
   const revive=orders.find(o=>o.name==='Super Revive');
   const remaining=budget-orders.filter(o=>o!==revive).reduce((sum,o)=>sum+o.price*o.quantity,0);
   guard(revive&&remaining>=revive.price,'Saldo insuficiente para os lotes necessários');
   revive.quantity=Math.min(500,Math.floor(remaining/revive.price));
   log('Saldo limitado · reposição de '+fmt(revive.quantity)+' Super Revives');
  }
  if(due&&budget<reserve(identity()))log('Usando a reserva para repor suprimentos');
  for(const {name,price,quantity} of orders)await refill(name,price,quantity);
  await sendWallet();
  await click(one('.mercado-local-close',store()));
  await until(()=>!market()&&paused(),'Não encontrei a rota para voltar');
  city();
  if(!lootOnly&&empty.length)await scanShinies();
  city();
  await resumeFromCity();
 }finally{cycle=false}
}
async function resumeFromCity(){
  city();
  guard(one('.mt-slot.active')?.title===route.lead+' · em campo','Pokémon saiu de campo');
  note('Retomando '+route.name);
  report('Retomando '+route.name);
  await transition(async()=>{
   city();
   await click(paused());
   await until(atHunt,'Não foi possível retomar a caça',240000);
  });
  field();
  log('Caça retomada');
}
const scanNow=document.createElement('button');
scanNow.type='button';
scanNow.textContent='Consultar preços e voltar';
scanNow.title='Vai à cidade só para ler a vitrine. Não compra nem vende.';
scanNow.style.marginLeft='8px';
scanNow.onclick=async event=>{
 if(!event.isTrusted||!running||busy||cycle||plan.pending||el('dry').checked||blocked()||!confirmed())return;
 if(/Acabou /i.test(label(helperButton()))){next=0;return}
 busy=cycle=true;
 try{
  await reachCity();
  await scanShinies();
  await resumeFromCity();
  next=0;
  note('Ativo · '+route.name);
 }catch(e){if(running)halt(e.message)}
 finally{cycle=busy=false}
};
el('toggle').after(scanNow);
// O Santuário é a base. Desvios curtos usam apenas contratos já aceitos.
const contractFor=r=>r.type+' de '+r.region;
const activeCards=()=>all('.contract-card').filter(c=>one('button.contract-abandon,button.contract-claim',c));
const hasGoal=(cards,r)=>cards.some(c=>txt(c).includes(contractFor(r))&&!one('.contract-claim',c));
const goHour=60*60*1000, excursion=15*60*1000;
function teamSlots(name){
 const cleanName=s=>clean(s).replace(/\s*·\s*em campo$/i,'').normalize('NFC');
 return all('.mt-slot').filter(e=>{
  const values=[label(e),e.title].map(cleanName).filter(Boolean);
  return values.length>0&&values.every(x=>x===name);
 });
}
function chooseRoute(cards,now){
 if(route.local)return route;
 if(route.name!==routes[0].name){
  if(!hasGoal(cards,route)||now-(plan.since??now)>=excursion)return routes[0];
  return route;
 }
 if(now-(plan.since??now)<goHour-excursion)return route;
 const available=routes.slice(1).filter(r=>!r.material&&hasGoal(cards,r)&&teamSlots(r.lead).length===1);
 return available.find(r=>r.name!==plan.previous)||available[0]||route;
}
// A ponte só devolve notas. Destinos, equipe e ações permanecem na lista local.
function goalsFor(cards){
 return routes.reduce((mask,r,i)=>hasGoal(cards,r)?mask|(1<<i):mask,0);
}
// O relógio da aba não prova rendimento. As taxas abaixo vêm de trechos medidos pelo Diário.
const trialMs=5*60000;
const indexOf=r=>routes.indexOf(r);
function emergencyChoice(rank,goals,now,available){
 const info=rank?.emergency,i=indexOf(route);
 if(!info?.loss||i<0||rank.account!==account||rank.route!==i||!Number.isSafeInteger(rank.at)||
    now<rank.at||now-rank.at>90000||!Array.isArray(info.rates)||!Array.isArray(info.minutes)||
    ![5,6,routes.length].includes(info.rates.length)||info.minutes.length!==info.rates.length||
    !info.minutes.every(n=>Number.isFinite(n)&&n>=0)||!info.rates.every(n=>n===null||Number.isSafeInteger(n)))return null;
 const {rates,minutes}=info;
 if(minutes[i]<5||rates[i]==null||rates[i]>=0)return null;
 const home=routes.find(r=>r.name===plan.home)||routes[0],elapsed=now-(plan.since??now);
 const others=available.filter(r=>!r.missionOnly&&r!==route&&(!r.material||rank.objective==='stones'));
 const rate=r=>rates[indexOf(r)],time=r=>minutes[indexOf(r)];
 const mission=r=>!!(goals&(1<<indexOf(r)));
 const measured=others.filter(r=>time(r)>=5&&rate(r)!=null).sort((a,b)=>rate(b)-rate(a));
 const stay={target:route,home};
 if(elapsed<trialMs)return stay;
 // Os contratos continuam a ser entregues e um desvio recebe pelo menos uma janela de teste.
 if(route!==home&&mission(route)&&elapsed<excursion)return null;
 if(route===home&&elapsed>=goHour-excursion&&others.some(mission)){
  const priorityTest=others.filter(r=>mission(r)&&time(r)<5).sort((a,b)=>time(a)-time(b))[0];
  return priorityTest?{target:priorityTest,home:priorityTest,kind:'sample',reason:'Prejuízo · medir 5 min com contrato'}:null;
 }
 const best=measured[0];
 if(best&&rate(best)>0)return {target:best,home:best,kind:'profit',reason:'Recuperar caixa · '+fmt(rate(best))+' gold/h'};
 const priority=r=>mission(r)?0:r.material?1:2;
 const test=others.filter(r=>time(r)<5).sort((a,b)=>priority(a)-priority(b)||time(a)-time(b))[0];
 if(test)return {target:test,home:test,kind:'sample',reason:'Prejuízo · medir 5 min'+(mission(test)?' com contrato':test.material?' com pedras':'')};
 // Sem lucro comprovado, não alternar a cada conferência por pequenas oscilações.
 const threshold=Math.max(1,Math.abs(rates[i])*.05);
 if(best&&rate(best)-rates[i]>=threshold)return {target:best,home:best,kind:'least',reason:'Menor perda observada · '+fmt(rate(best))+' gold/h'};
 return route===home?stay:null;
}
function materialChoice(rank,now,available,home){
 const tower=routes.find(r=>r.material);
 if(rank.objective!=='stones'||!available.includes(tower)||route===tower||route!==home)return null;
 if(now-(plan.goalAt||0)<3600000||now-(plan.since??now)<15*60000)return null;
 return {target:tower,home,kind:'materials',exploring:true,reason:'Gengar 3/5 · buscar Darkness e Venom'};
}
// Uma configuração por treinador. Dados da página nunca são comandos.
let control=null,lastSync=0,passAt=0,changed=false,syncFailed=false;
const slot=n=>Number.isInteger(n)&&n>=0&&n<routes.length;
const freshControl=()=>control&&Date.now()-lastSync<30000&&Date.now()>=lastSync?control:null;
const canContract=()=>el('tasks').checked&&!syncFailed&&(!control||freshControl()?.contracts===true);
const strategyNames={auto:'Automático',economy:'Economia',shiny:'Shiny',progress:'Progressão',balanced:'Equilibrada',custom:'Personalizado'};
const focusNames={'70/20/10':'Economia','50/35/15':'Shiny','50/25/25':'Progressão','60/25/15':'Equilibrada'};
let lastPolicy='';
function renderPolicy(){
 const line=el('policy');
 let text='Estratégia · aguardando o Diário',state='waiting';
 if(!running)text='Estratégia · automação pausada';
 else if(el('dry').checked)text='Estratégia · só conferir estoque';
 else if(control&&account&&owner.textContent==='Perfil · '+account){
  const weights=control.weights.join('/');
  const focus=control.mode==='auto'?focusNames[weights]:'';
  const name=strategyNames[control.mode]+(focus?' → '+focus:'');
  const description=name+' · '+weights;
  if(freshControl()&&lastSync){
   text='Estratégia · '+description;
   state='live';
   const key=account+'|'+description;
   if(key!==lastPolicy){
    lastPolicy=key;
    log(text);
   }
  }else text='Estratégia desatualizada · '+description;
 }
 if(line.textContent!==text){
  line.textContent=text;
  line.dataset.state=state;
  line.title='Pesos em % · economia / shiny / progressão';
 }
}
setInterval(renderPolicy,3000);
function validControl(c){
 return c&&typeof c.id==='string'&&c.id.length<1600&&typeof c.profile==='string'&&
  ['auto','balanced','economy','progress','shiny','custom'].includes(c.mode)&&
  Array.isArray(c.weights)&&c.weights.length===3&&c.weights.every(n=>Number.isFinite(n)&&n>=0&&n<=100)&&
  c.weights.reduce((a,b)=>a+b,0)===100&&[c.daily,c.contracts,c.cash,c.emergency,c.routes].every(v=>typeof v==='boolean')&&
  Number.isInteger(c.dailyMask)&&c.dailyMask>=0&&c.dailyMask<256&&(c.shiny===null||slot(c.shiny))&&
  (!c.other||typeof c.other.key==='string'&&typeof c.other.item==='string'&&typeof c.other.item2==='string'&&(c.other.route===null||slot(c.other.route)));
}
async function syncControl(){
 if(!storage||!running||plan.pending||el('dry').checked)return;
 const owner=account;
 const message={type:'strategy',sync:true,account:owner,ack:control?.id,tasks:el('tasks').checked,travel:el('travel').checked};
 const response=await chrome.runtime.sendMessage(message).catch(()=>null);
 if(!running||owner!==account||trainerName()!==owner)return;
 const c=response?.control;
 if(!validControl(c)){syncFailed=true;if(control)lastSync=0;renderPolicy();return}
 syncFailed=false;lastSync=Date.now();
 if(control?.id===c.id){renderPolicy();return}
 if(control?.daily!==c.daily||control?.readAt!==c.readAt)passAt=0;
 if(control?.readAt!==c.readAt)huntDailyAt=0;
 if(JSON.stringify(control?.huntDaily)!==JSON.stringify(c.huntDaily))huntDailyAt=0;
 if(control?.other?.key!==c.other?.key||control?.gengar!==c.gengar)bagAt=0;
 control=c;missionAt=0;changed=true;
 readMaterials=c.gengar!=='off'||!!c.other;
 renderPolicy();
}
function dailyMask(text){
 const norm=v=>clean(v).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const t=norm(text);
 if(!/\b(?:derrot\w*|captur\w*|cac\w*|abat\w*|selvage\w*|venca)\b/.test(t)||
    /\b(?:pvp|arena|raid\w*|duelo\w*|chefes?|compr\w*|gaste|gastar|gasto|pag\w*|vot\w*|outland|ginasio\w*|dungeon\w*|masmorra\w*|treinadores?|jogadores?)\b/.test(t))return 0;
 const words=' '+t+' ',has=v=>words.includes(' '+norm(v)+' ');
 // Espécies secundárias também contam. A região limita a rota, nunca substitui o tipo pedido.
 const species=[['Gardevoir','Milotic'],['Tauros','Kangaskhan','Chansey'],['Rapidash','Magmar'],['Mawile','Aron','Beldum','Metagross'],['Gastly','Haunter','Gengar'],['Machamp','Poliwrath','Tyrogue']];
 const types=[['fada','psiquico'],['normal'],['fogo'],['metalico','aco','pedra','psiquico'],['fantasma','veneno'],['lutador']];
 const regions=['kanto','johto','hoenn','sinnoh','unova'].filter(has);
 const exact=routes.map((r,i)=>has(r.name)||species[i]?.some(has));
 const typed=/\btipo(?:s)?\b/.test(t);
 return routes.reduce((mask,r,i)=>{
  if(regions.length&&!regions.includes(norm(r.region)))return mask;
  const type=types[i]?.some(name=>new RegExp('\\btipo(?:s)? (?:de )?'+name+'\\b').test(t));
  if(typed&&!type)return mask;
  const matches=exact.some(Boolean)?exact[i]:type||regions.length&&/\b(?:em|de|na regiao de) (?:kanto|hoenn)\b/.test(t);
  return matches?mask|(1<<i):mask;
 },0);
}
async function readPass(){
 const c=freshControl();
 if(!c?.daily||!el('tasks').checked||el('dry').checked||plan.pending||!running||Date.now()<passAt||blocked()||!confirmed())return false;
 const opener=one('button[aria-label^="Passe."]'),panel=()=>one('.legacy-pass-window');
 if(!opener||panel())return false;
 passAt=Date.now()+60000;
 const owner=account;
 try{
  field();
  await click(opener);
  const find=selector=>panel()&&one(selector,panel());
  const tab=await until(()=>find('button[data-pass-action="tab"][data-value="missions"]'),'Missões do Passe indisponíveis',8000);
  if(tab.getAttribute('aria-pressed')!=='true')await click(tab);
  const daily=await until(()=>find('button[data-pass-action="group"][data-value="daily"]'),'Diárias indisponíveis',5000);
  if(daily.getAttribute('aria-pressed')!=='true')await click(daily);
  const grid=await until(()=>find('button[data-pass-action="group"][data-value="daily"][aria-pressed="true"]')&&!find('.lp-error')&&find('.lp-mission-grid'),'Aba diária não confirmada',5000);
  const cards=all('article.lp-mission',grid);
  guard(cards.length>0&&cards.length<=24,'Grade diária incompleta');
  const rows=cards.map(card=>{
   const heading=txt(one('.lp-mission-copy h4',card)),description=txt(one('.lp-mission-copy p:not(.lp-mission-hint)',card));
   guard(heading||description,'Missão sem descrição');
   const title=clean([heading,description].filter(Boolean).join(' · ')).slice(0,150);
   const bar=one('.lp-bar--mission',card);
   const progress=(label(bar)||txt(bar)||txt(card)).match(/\d[\d.]*\s*\/\s*\d[\d.]*/)?.[0]||'';
   const done=card.classList.contains('is-complete');
   return {title,progress,done,mask:!done&&card.classList.contains('is-active')?dailyMask(description||heading):0};
  });
  active();
  field();
  if(owner!==account||freshControl()?.id!==c.id)return false;
  const reply=await chrome.runtime.sendMessage({type:'strategy',account,id:c.id,daily:rows});
  if(!reply?.ok)return false;
  passAt=Date.now()+300000;
  return true;
 }catch(e){if(running)log('Passe · '+e.message);return false}
 finally{
  if(running&&panel()){
   active();
   const close=one('.lp-header button[aria-label="Fechar"]',panel());
   if(close)await click(close);
  }
 }
}

let huntDailyAt=0,huntDailyKey='';
async function readHuntDaily(){
 const c=freshControl(),config=c?.huntDaily;
 if(!config||!running||!storage||!el('tasks').checked||el('dry').checked||plan.pending||blocked()||!confirmed())return false;
 const today=()=>new Date(Date.now()).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'});
 const day=today(),owner=account;
 const levels={easy:['facil','Fácil'],medium:['medio','Médio'],hard:['dificil','Difícil']};
 const objectives=[['kill','abate','Abate'],['capture','captura','Captura']].filter(([key])=>config[key]==='watch'||Object.hasOwn(levels,config[key]));
 if(!objectives.length)return false;
 const signature=JSON.stringify([owner,day,config]);
 if(huntDailyKey===signature&&Date.now()<huntDailyAt)return false;
 huntDailyKey=signature;
 huntDailyAt=Date.now()+60000;
 const panel=()=>one('section.mdia[aria-labelledby="missaoDiariaTitle"]');
 const opener=()=>one('button[aria-label^="Missão Diária."]');
 const ensure=()=>{
  active();field();
  guard(owner===account&&today()===day&&running&&!plan.pending&&freshControl()?.id===c.id&&el('tasks').checked&&!el('dry').checked,'Configuração alterada');
  const root=panel();
  guard(root&&txt(one('#missaoDiariaTitle',root))==='Missão Diária'&&!one('.mdia__note[data-morph-key="stale"],.mdia__alert,[data-missao-trocar-cancelar],[data-mission-pick-confirm]',root),'Dados da missão indisponíveis');
  return root;
 };
 const rows=[];
 let opened=false;
 try{
  if(panel())return false;
  if(!opener()){
   const menu=all('button.hudbar-group-btn').filter(b=>txt(one('.hudbar-group-label',b))==='Você'||txt(b)==='Você'||label(b)==='Você');
   guard(menu.length===1,'Menu Você indisponível');
   await click(menu[0]);
  }
  const entry=await until(opener,'Missão Diária indisponível',4000);
  guard(owner===account&&freshControl()?.id===c.id&&today()===day,'Perfil ou dia alterado');
  await click(entry);
  opened=true;
  await until(panel,'Painel diário indisponível',5000);
  for(const [kind,id,name] of objectives){
   const tab=()=>one('button[data-missao-aba="'+id+'"]',ensure());
   const task=()=>tab()?.getAttribute('aria-selected')==='true'&&one('.mdia__panel[data-missao-painel="'+id+'"]:not([hidden])',ensure());
   const t=await until(tab,'Aba '+name+' ausente',3500);
   if(t.getAttribute('aria-selected')!=='true')await click(t);
   const current=await until(task,'Aba '+name+' indisponível',3500);
   const selected=()=>task()?.classList?.contains('is-chosen');
   const choice=Object.hasOwn(levels,config[kind])?levels[config[kind]]:null;
   let waiting='Escolha a dificuldade';
   if(!selected()&&choice&&config.day===day&&plan.dailyAttempts?.[id]!==day){
    const [code,difficulty]=choice;
    const option=id+':'+code;
    const pick=()=>task()&&one('.mdia__pick[data-missao-opcao="'+option+'"]',task());
    const safe=()=>{
     const item=pick();
     guard(item&&!selected()&&!item.classList.contains('is-locked')&&txt(one('.mdia__pick-name',item))===difficulty&&
       !/comprar|custo|gastar|pagar|legacy coin|trocar por|preço|\$/i.test(txt(one('.mdia__pick-action',item))),'Opção diária não confirmada');
     return item;
    };
    guard(!one('[data-missao-escolher]',current),'Há uma escolha em andamento');
    if(!safe().classList.contains('is-active')){
     const dot=one('button.mdia__dot.is-'+code+'[aria-label="'+difficulty+'"]',current);
     guard(dot&&dot.dataset.missaoIr?.startsWith(id+':'),'Dificuldade não localizada');
     await click(dot);
     await until(()=>pick()?.classList?.contains('is-active'),'Dificuldade não selecionada',3500);
    }
    const choose=one('button[data-missao-confirmar="'+option+'"]',safe());
    guard(choose&&txt(choose)==='Escolher'&&label(choose)==='Escolher '+difficulty+' na Missão de '+name,'Confira a dificuldade da missão');
    await click(choose);
    const confirm=()=>{
     const card=safe();
     const b=one('button[data-missao-escolher="'+option+'"]',card);
     guard(card.classList.contains('is-active')&&card.classList.contains('is-confirming')&&
       txt(one('.mdia__confirm-text',card))==='Não dá pra trocar até a meia-noite.'&&
       b&&txt(b)==='Confirmar'&&!b.disabled&&b.getAttribute('aria-busy')!=='true','Confirmação diária divergente');
     return b;
    };
    confirm();
    // Verificar novamente o Diário antes da única ação que fixa a dificuldade no dia.
    await syncControl();
    confirm();
    await savePlan({dailyAttempts:{...plan.dailyAttempts,[id]:day}});
    await click(confirm());
    waiting='Escolha enviada · conferir no jogo';
    try{await until(selected,'Aguardando escolha diária',5000)}
    catch{ensure()}
   }else if(plan.dailyAttempts?.[id]===day)waiting='Escolha enviada · conferir no jogo';
   const p=task();
   if(!selected()){
    // A espécie só aparece depois do sorteio. Antes dele, ler os três cartões da aba.
    const options={};
    for(const [mode,[code,difficulty]] of Object.entries(levels)){
     const card=p.querySelector('.mdia__pick[data-missao-opcao="'+id+':'+code+'"]');
     if(!card||clean(card.querySelector('.mdia__pick-name')?.textContent)!==difficulty)continue;
     const amount=num(card.querySelector('.mdia__card-goal b')?.textContent);
     if(Number.isSafeInteger(amount)&&amount>0)options[mode]={amount,locked:card.classList.contains('is-locked')};
    }
    rows.push({kind,title:name+' · '+waiting,progress:'',done:false,mask:0,options});
    continue;
   }
   const readText=selector=>clean(one(selector,p)?.textContent);
   const objective=readText('.mdia__goal-name');
   const progress=readText('.mdia__goal-num');
   const status=readText('.mdia__goal-state').toLocaleLowerCase('pt-BR');
   guard(objective&&/^[\d.]+\s*\/\s*[\d.]+$/.test(progress)&&['concluída!','resgatada','em andamento'].includes(status),'Objetivo diário incompleto');
   const done=status!=='em andamento',outland=one('.mdia__tag--dif.is-outland',p);
   const places=all('.mdia__route',p);
   let mask=0;
   if(!done&&!outland){
    if(!places.length)mask=dailyMask(objective);
    for(const place of places){
     if(place.classList.contains('is-tough'))continue;
     const location=clean(one('.mdia__route-name b',place)?.textContent);
     const region=clean(one('.mdia__route-name small',place)?.textContent);
     routes.forEach((r,i)=>{if(location===r.name&&region===r.region)mask|=1<<i});
    }
   }
   const difficulty=readText('.mdia__tag--dif');
   const locations=places.map(place=>[txt(one('.mdia__route-name b',place)),txt(one('.mdia__route-name small',place))].filter(Boolean).join(' · ')).filter(Boolean).slice(0,4);
   rows.push({kind,title:(name+' · '+objective).slice(0,150),progress,done,mask,difficulty,locations,claimed:status==='resgatada'});
  }
  ensure();
  const reply=await chrome.runtime.sendMessage({type:'strategy',account,id:c.id,huntDaily:rows});
  if(!reply?.ok)return false;
  huntDailyAt=Date.now()+(rows.some(x=>!x.done&&x.progress)?60000:300000);
  return true;
 }catch(e){if(running)log('Missão Diária · '+e.message);return false}
 finally{
  if(opened&&running&&panel()){
   active();
   const close=one('.mdia__head button.mdia__close[aria-label="Fechar"]',panel());
   if(close)await click(close);
  }
 }
}
function priorityChoice(c,available,goals,rank,age){
 const options=available.filter(r=>r!==route);
 const rates=rank.emergency?.rates,minutes=rank.emergency?.minutes;
 const best=options.filter(r=>minutes?.[indexOf(r)]>=5&&rates?.[indexOf(r)]>0).sort((a,b)=>rates[indexOf(b)]-rates[indexOf(a)])[0];
 const cash=best&&rates[indexOf(best)]>Math.max(0,rates[indexOf(route)]||0)*1.15?{target:best,home:best,kind:'profit',reason:'Economia · saldo medido'}:null;
 const mask=el('tasks').checked?((c.daily?c.dailyMask:0)|(c.huntMask||0)):0;
 const onBreak=plan.dailyTripAt&&Date.now()-plan.dailyTripAt<30*60000;
 const dailyRoutes=onBreak?[]:available.filter(r=>mask&(1<<indexOf(r)));
 const daily=dailyRoutes.includes(route)&&age<15*60000?route:dailyRoutes.find(r=>r!==route&&r.name!==plan.previous)||dailyRoutes.find(r=>r!==route)||dailyRoutes[0];
 const materials=available.filter(r=>indexOf(r)===c.other?.route||(r.material&&c.gengar==='stones'));
 const shiny=available.find(r=>indexOf(r)===c.shiny);
 const preferred=(r,kind,reason)=>r&&{target:r,home:r,kind,reason};
 const choices=[
  [c.weights[0]/60,c.cash&&cash],
  [c.weights[1]/25,preferred(shiny,'shiny','Alvo shiny')],
  [c.weights[2]/15,daily&&{target:daily,home:route,kind:'daily',reason:'Missão diária',exploring:true}],
  ...materials.map(r=>[c.weights[2]/15,preferred(r,'materials','Preparar materiais')])
 ].filter(x=>x[1]).sort((a,b)=>b[0]-a[0]);
 if(choices.length){
  const next=choices.find(x=>x[1].target!==route);
  if(age>=15*60000&&next)return next[1];
  return choices[0][1];
 }
 if(c.weights[0]>=70&&cash)return cash;
 return null;
}

function huntChoice(c,available,now,age,home){
 if(!c||!c.routes)return null;
 const preferred=c.mode==='shiny'&&slot(c.shinyBase)?routes[c.shinyBase]:null;
 const base=preferred&&available.includes(preferred)?preferred:home;
 const mask=el('tasks').checked&&Number.isInteger(c.huntMask)?c.huntMask:0;
 const matches=r=>!!(mask&(1<<indexOf(r)));
 const pending=available.filter(matches);
 const stay={target:route,home:base};
 const back=()=>available.includes(base)&&base!==route?{target:base,home:base,kind:'return',reason:'Retomar base'}:stay;
 if(plan.dailyTrip&&route!==base){
  if(matches(route)&&age<excursion)return stay;
  if(matches(route)||plan.lastHunt===route.name||preferred)return back();
 }
 if(pending.length){
  if(matches(route)&&age<excursion)return stay;
  const last=plan.lastHunt;
  const canStart=!last||!plan.dailyTripAt||now-plan.dailyTripAt>=30*60000;
  if(canStart){
   const target=pending.find(r=>r!==route&&r.name!==last)||pending.find(r=>r!==route);
   if(target)return {target,home:base,kind:'daily',hunt:true,exploring:true,reason:'Missão Diária · '+target.species};
  }
  if(route!==base)return back();
  return stay;
 }
 if(preferred&&base===preferred&&route!==base&&!plan.dailyTrip){
  if(route!==home&&age<excursion&&plan.exploring)return null;
  return {target:base,home:base,kind:'shiny',reason:'Base shiny · '+base.species};
 }
 return null;
}
// Economia usa o saldo confirmado no Diário. Os pesos dos demais modos não decidem o vencedor.
function economyChoice(c,rank,goals,available,now){
 const current=indexOf(route),stay={target:route,home:route};
 const m=rank.economy;
 const validList=list=>Array.isArray(list)&&list.length===routes.length&&list.every(x=>x===null||Number.isSafeInteger(x));
 if(!m||!validList(m.rates)||!validList(m.history)||!Number.isSafeInteger(m.level)||m.level<1||
    !Number.isSafeInteger(m.start)||now<m.start||now-m.start>=7200000||!Number.isSafeInteger(m.elapsed)||m.elapsed<0||
    !Number.isSafeInteger(m.gold)||current<0)return stay;
 const rate=r=>m.rates[indexOf(r)];
 const history=r=>m.history[indexOf(r)];
 const blockedUntil=plan.skipUntil||{};
 const usable=available.filter(r=>(r===route||r.level<=m.level||rate(r)>0||history(r)>0)&&
   !(Number.isFinite(blockedUntil[indexOf(r)])&&blockedUntil[indexOf(r)]>now));
 const measured=usable.filter(r=>rate(r)!=null).sort((a,b)=>rate(b)-rate(a));
 const best=measured[0];
 // Mesmo uma rota ruim precisa de um intervalo completo. Cidade e pausas não adiantam esse relógio.
 if(m.elapsed<600||rate(route)==null)return stay;
 const hunt=el('tasks').checked?(c.huntMask||0):0;
 const objectives=hunt|(el('tasks').checked&&c.daily?c.dailyMask:0)|goals;
 const matches=(r,mask)=>!!(mask&(1<<indexOf(r)));
 const benefit=r=>matches(r,hunt)?3:matches(r,objectives)?2:r.material&&c.gengar==='stones'||c.other?.route===indexOf(r)?1:0;
 const untested=usable.filter(r=>r!==route&&rate(r)==null);
 // Primeiro histórico positivo, depois rotas sem leitura, por último perdas anteriores.
 const group=r=>history(r)>0?2:history(r)==null?1:0;
 untested.sort((a,b)=>group(b)-group(a)||benefit(b)-benefit(a)||(history(b)||0)-(history(a)||0)||b.level-a.level);
 const trip=plan.economyTrip;
 if(trip?.round===m.start&&trip.to===current&&now-trip.at<600000&&benefit(route)>0)return stay;
 const due=!plan.dailyTripAt||now-plan.dailyTripAt>=1800000;
 const tasks=usable.filter(r=>r!==route&&benefit(r)>0).sort((a,b)=>benefit(b)-benefit(a)||Number(a.name===plan.lastHunt)-Number(b.name===plan.lastHunt));
 if(due&&tasks.length&&measured.length>=2&&(benefit(route)===0||matches(tasks[0],hunt))){
  const target=tasks[0];
  return {target,home:best||route,kind:'daily',hunt:matches(target,hunt),reason:'Economia · cumprir objetivo',economyTrip:true};
 }
 const promising=untested.filter(r=>group(r)>0);
 if(untested.length&&(!best||rate(best)<=0||measured.length<3&&(promising.length||measured.length===1)||history(untested[0])>rate(best))){
  const target=untested[0];
  return {target,home:target,kind:'benchmark',reason:'Economia · testar 10 min'};
 }
 if(!best||best===route||rate(route)>=rate(best))return stay;
 if(trip?.round===m.start&&trip.to===current&&now-trip.at<600000&&!trip.mission)return stay;
 return {target:best,home:best,kind:rate(best)>0?'yield':'least',reason:(rate(best)>0?'Melhor saldo · ':'Menor perda · ')+fmt(rate(best))+' gold/h'};
}
function strategyChoice(rank,goals,now,available){
 const current=routes.indexOf(route);
 if(current<0||rank?.account!==account||rank.route!==current||!Number.isSafeInteger(rank.at)||
  now<rank.at||now-rank.at>90000||!Array.isArray(rank.scores)||![4,5,6,routes.length].includes(rank.scores.length)||
  !Number.isFinite(rank.bonus)||rank.bonus<0||rank.bonus>100||
  !rank.scores.every(n=>n===null||Number.isFinite(n)&&n>=0&&n+rank.bonus<=100.01))return null;
 const home=routes.find(r=>r.name===plan.home)||routes[0];
 const age=Math.max(0,now-(plan.since??now));
 const c=freshControl();
 if(c?.mode==='economy'&&c.routes){
  const choice=economyChoice(c,rank,goals,available,now);
  if(rank.economy&&Number.isSafeInteger(rank.economy.elapsed)&&Number.isSafeInteger(rank.economy.gold)){
   const seconds=rank.economy.elapsed;
   log('Economia · '+route.name+' · '+Math.floor(seconds/60)+'min '+seconds%60+'s · '+fmt(rank.economy.gold)+' gold');
  }
  return {...choice,round:rank.economy?.start};
 }
 available=available.filter(r=>(!r.missionOnly&&!r.material)||(r.material&&rank.objective==='stones')||r===home||!!(goals&(1<<indexOf(r)))||c?.shiny===indexOf(r)||c?.shinyBase===indexOf(r)||c?.other?.route===indexOf(r)||!!(((c?.dailyMask||0)|(c?.huntMask||0))&(1<<indexOf(r))));
 const assigned=huntChoice(c,available,now,age,home);
 if(assigned)return assigned;
 const dailyMaskNow=el('tasks').checked?((c?.dailyMask||0)|(c?.huntMask||0)):0;
 const travelingDaily=route!==home&&plan.dailyTrip;
 if(travelingDaily){
  const continuing=(dailyMaskNow&(1<<current))&&age<excursion;
  return !continuing&&available.includes(home)?{target:home,home,kind:'return',reason:'Fim do desvio diário'}:{target:route,home};
 }
 const urgent=emergencyChoice(rank,goals,now,available);
 if(urgent&&dailyMaskNow&&route===home&&age>=trialMs&&(!plan.dailyTripAt||now-plan.dailyTripAt>=30*60000)){
  const daily=priorityChoice(c,available,goals,rank,age);
  if(daily?.kind==='daily'&&daily.target!==route)return daily;
 }
 if(urgent&&(urgent.target!==route||route!==home))return urgent;
 const goal=r=>!!(goals&(1<<routes.indexOf(r)));
 const score=r=>{
  const n=rank.scores[routes.indexOf(r)];
  return n==null?null:n+(goal(r)?rank.bonus:0);
 };
 const stay={target:route,home};
 const due=changed||now-(plan.evaluated||0)>=15*60000;
 function upgrade(){
  if(!due||score(home)==null)return null;
  const best=available.filter(r=>r!==home&&score(r)!=null).sort((a,b)=>score(b)-score(a))[0];
  if(best&&score(best)>score(home)&&score(best)>=score(home)*1.15){
   return {target:best,home:best,reason:'Nota '+score(best).toFixed(1)+' contra '+score(home).toFixed(1),evaluate:true};
  }
  return null;
 }
 if(route!==home){
  if(age<excursion&&(plan.exploring||goal(route))&&!(route.material&&rank.objective!=='stones'))return stay;
  // A base já cumpriu a janela de 45 minutos antes deste desvio.
  const better=upgrade();
  if(better)return better;
  return available.includes(home)?{target:home,home,reason:'Fim do desvio'}:stay;
 }
 const options=available.filter(r=>r!==route);
 const pending=options.filter(goal);
 const missionDelay=c&&c.weights[2]>=25?15*60000:goHour-excursion;
 if(pending.length&&age>=missionDelay){
  const next=pending.find(r=>r.name!==plan.previous)||pending[0];
  return {target:next,home,kind:'mission',reason:'Contrato ativo'};
 }
 if(c&&!urgent&&(changed||age>=trialMs)){
  const preferred=priorityChoice(c,available,goals,rank,age);
  if(preferred)return preferred;
 }
 const materials=materialChoice(rank,now,available,home);
 if(materials&&age<goHour-excursion&&(!urgent||age>=15*60000))return materials;
 if(urgent)return urgent;
 if(rank.objective==='cash'&&rank.emergency&&age>=15*60000&&due){
  const {minutes,rates}=rank.emergency;
  const cash=options.filter(r=>minutes?.[indexOf(r)]>=5&&rates?.[indexOf(r)]>0).sort((a,b)=>rates[indexOf(b)]-rates[indexOf(a)])[0];
  if(cash&&minutes[current]>=5&&rates[indexOf(cash)]>1.15*Math.max(0,rates[current]))return {target:cash,home:cash,kind:'profit',reason:'Preparar caixa do Gengar'};
 }
 if((changed||age>=30*60000)&&due&&score(home)!=null){
  const better=upgrade();
  if(better&&(changed||!pending.length||goal(better.target)))return better;
 }
 if(!pending.length&&age>=goHour-excursion&&!goal(home)){
  const unmeasured=options.filter(r=>!r.material&&score(r)==null);
  const next=unmeasured.find(r=>r.name!==plan.previous)||unmeasured[0];
  if(next)return {target:next,home,exploring:true,reason:'Medir rota sem amostra'};
 }
 return {...stay,evaluate:age>=30*60000&&due&&score(home)!=null&&!pending.length};
}
function fallback(cards,now,classic){
 const home=classic?routes[0]:routes.find(r=>r.name===plan.home)||routes[0];
 if(home===routes[0]&&(!plan.exploring||classic))return {target:chooseRoute(cards,now),home};
 const age=now-(plan.since??now);
 if(route!==home){
  const done=age>=excursion||(!plan.exploring&&!hasGoal(cards,route));
  return {target:done&&teamSlots(home.lead).length===1?home:route,home};
 }
 const pending=routes.filter(r=>!r.material&&r!==home&&hasGoal(cards,r)&&teamSlots(r.lead).length===1);
 return {target:age>=goHour-excursion?(pending.find(r=>r.name!==plan.previous)||pending[0]||route):route,home};
}
let readMaterials=false,bagAt=0;
async function inspectMaterials(){
 if(!readMaterials||!storage||!running||blocked()||!confirmed()||plan.pending||el('dry').checked||Date.now()<bagAt)return;
 const bag=()=>one('section.bag-panel');
 const open=one('button[aria-label^="Mochila."]');
 if(!open||bag())return;
 bagAt=Date.now()+180000;
 let result;
 try{
  note('Conferindo materiais');
  await click(open);
  const root=await until(bag,'Mochila indisponível',5500);
  field();
  guard(txt(one('.bag-head h2',root))==='Mochila'&&one('input[data-bagsearch]',root)?.value==='','Mochila filtrada');
  const slots=all('button.sb-slot[data-invsel][data-tip-qty]',root);
  const count=num(txt(one('.bag-foot',root)).match(/^([\d.]+)\s*\//)?.[1]);
  guard(slots.length&&slots.length===count,'Mochila incompleta');
  const quantity=name=>{
   const items=slots.filter(s=>label(s)===name);
   guard(items.length<=1,'Confira a pilha de '+name);
   const value=items.length?num(items[0].dataset.tipQty):0;
   guard(Number.isSafeInteger(value)&&value>=0,'Quantidade ilegível');
   return value;
  };
  const gold=cash(txt(one('.bag-money',root)));
  guard(Number.isSafeInteger(gold)&&gold>=0,'Saldo da mochila ilegível');
  const other=freshControl()?.other;
  if(other){
   const supplies={gold,first:quantity(other.item),second:other.item2?quantity(other.item2):0};
   active();
   await chrome.runtime.sendMessage({type:'strategy',account,id:control.id,supplies}).catch(()=>null);
  }
  result={gold,darkness:quantity('Darkness Stone'),venom:quantity('Venom Stone')};
 }catch(e){if(running)log('Pedras · '+e.message)}
 finally{
  if(running&&bag()){
   active();
   const close=one('.bag-head button[aria-label="Fechar painel"]',bag());
   if(close)await click(close);
  }
 }
 if(result&&running&&trainerName()===account){
  const reply=await chrome.runtime.sendMessage({type:'strategy',account,materials:result}).catch(()=>null);
  if(reply?.ok)log('Mochila · Darkness '+result.darkness+' · Venom '+result.venom);
 }
}
async function decideRoute(cards){
 const classic=()=>({target:chooseRoute(cards,Date.now()),home:routes[0]});
 if(control&&!freshControl())return {target:route};
 if(!storage||route.local)return classic();
 const goals=goalsFor(cards);
 let reply;
 try{
  reply=await chrome.runtime.sendMessage({type:'strategy',account,route:routes.indexOf(route),goals});
 }catch{/* A reposição e os contratos independem da ponte. */}
 active();
 if(!confirmed()||(canContract()&&goals!==goalsFor(activeCards())))return {target:route};
 readMaterials=!!freshControl()?.other||['inspect','stones','cash'].includes(reply?.ranking?.objective);
 if(!reply?.ranking&&control&&(!canContract()||!reply?.classic))return {target:route};
 if(!reply?.ranking)return fallback(cards,Date.now(),reply?.classic===true);
 const available=routes.filter(r=>teamSlots(r.lead).length===1);
 const result=strategyChoice(reply.ranking,goals,Date.now(),available);
 changed=false;
 if(!result)return {target:route};
 if(result.evaluate){
  if(result.target===route&&result.home===route&&plan.home!==route.name){
   await savePlan({home:route.name,evaluated:Date.now(),exploring:false,since:Date.now()});
   log('Nova base · '+route.name);
  }else await savePlan({evaluated:Date.now()});
 }
 return result;
}
async function finishPopup(){
 if(el('dry').checked)return;
 const dialog=one('.tc-panel');
 if(!dialog)return;
 const next=one('button.tc-ok.tc-next',dialog);
 if(!next||next.disabled||!/TASK CONCLUÍDA/i.test(txt(dialog))||!/Objetivo completo/i.test(txt(dialog))||
    !/^Entregar e iniciar a Etapa [23]\b/i.test(txt(next))||!/continua nesta hunt/i.test(txt(next))||
    /abandonar|pagar|gastar|custo/i.test(txt(dialog)))return;
 field();
 await click(next);
 await until(()=>!visible(dialog)||!visible(next),'Etapa sem confirmação');
 log('Contrato entregue · próxima etapa na mesma caça');
}
async function contracts(){
 const manage=canContract();
 const opener=one('.hunt-contracts');
 if(!opener||!manage){
  if(!freshControl()||!el('travel').checked||!control.routes)return;
  const decision=await decideRoute([]);
  return performDecision(decision);
 }
 field();
 note('Conferindo contratos');
 await click(opener);
 const close=()=>one('button.tasks-close');
 await until(close,'Painel de contratos indisponível');
 let decision={target:route};
 try{
  const ready=()=>all('button.contract-claim').filter(b=>!b.disabled&&/^(📜\s*)?Entregar$/u.test(txt(b)));
  for(let i=0;i<5&&ready().length;i++){
   const b=ready()[0],card=b.closest('.contract-card');
   guard(card&&/Paga/i.test(txt(card))&&!/abandonar|pagar|gastar/i.test(txt(card)),'Entrega de contrato ambígua');
   const before=ready().length;
   await click(b);
   await until(()=>ready().length<before,'Entrega sem confirmação');
   log('Contrato entregue');
  }
  // Não abandonar, comprar, substituir ou sortear contratos.
  const vacant=()=>/\b[1-9] vagas? livres?\b/i.test(txt(close()?.closest('.pl-window')));
  if(vacant()){
   const tabHoenn=all('button.hunt-region').find(b=>/Hoenn/i.test(txt(b)));
   if(tabHoenn&&!tabHoenn.classList.contains('on'))await click(tabHoenn);
   for(const type of ['Fada','Água']){
    if(!vacant())break;
    const group=()=>all('details.task-route-group').find(g=>txt(one('.task-route-name',g))===type+' de Hoenn');
    if(!group())continue;
    if(!group().open)await click(one('summary',group()));
    const btn=all('button.tier-step.avail',group()).find(b=>/^etapa [1-3] [\d.]+ (abates|capturas) \+[\d.]+ XP Aceitar$/i.test(txt(b))&&!b.disabled);
    if(!btn)continue;
    const before=activeCards().length;
    field();
    await click(btn);
    await until(()=>activeCards().length>before&&activeCards().some(c=>txt(c).includes(type+' de Hoenn')),'Aceite sem confirmação');
    log('Contrato de '+type+' aceito');
   }
  }
  if(el('travel').checked)decision=await decideRoute(activeCards());
 }finally{
  if(running&&close())await click(close());
 }
 return performDecision(decision);
}
async function performDecision(decision){
 if(el('travel').checked&&running)await inspectMaterials();
 if(control&&decision.target!==route){
  const id=control.id;
  await syncControl();
  if(!freshControl()||id!==control.id||!running)return;
 }
 if(decision.target!==route&&!blocked()){
  await until(confirmed,'Equipe indisponível após contratos');
  if(/Acabou /i.test(label(helperButton()))){next=0;return}
  if(decision.reason)log(decision.reason+' · '+decision.target.name);
  const reason=decision.kind||(decision.home===decision.target?(decision.evaluate?'score':'return'):'mission');
  try{
   await travel(decision.target,decision.home,!!decision.exploring,decision.kind==='daily',!!decision.hunt);
  }catch(error){
   if(!decision.round||!running||!confirmed()||plan.pending||!['Região ou nível divergente','Início de caça indisponível','Destino ou modo não confirmado','Rota bloqueada'].includes(error.message))throw error;
   active();
   const close=one('.modes-inner button.modes-close[aria-label="Fechar"]');
   if(!close)throw error;
   await click(close);
   await savePlan({skipUntil:{...plan.skipUntil,[indexOf(decision.target)]:Date.now()+7200000}});
   log('Economia · pulando '+decision.target.name+' · '+error.message);
   return;
  }
  if(decision.round)await savePlan({economyTrip:{to:indexOf(route),at:Date.now(),round:decision.round,mission:!!decision.economyTrip}});
  if(storage)await chrome.runtime.sendMessage({type:'strategy',account,decision:reason,destination:indexOf(route)}).catch(()=>null);
 }
}
async function travel(target,home=routes[0],exploring=false,dailyTrip=false,hunt=false){
 field();
 const previous=route;
 const slot=()=>teamSlots(target.lead);
 guard(slot().length===1,'Equipe ambígua para '+target.lead);
 note('Indo para '+target.name);
 await click(one('.hunt-area-chip'));
 const search=await until(()=>one('input.hunt-search'),'Busca de rotas indisponível');
 search.value=target.name;
 search.dispatchEvent(new Event('input',{bubbles:true}));
 const match=()=>all('.hunt-card').filter(b=>label(b).startsWith(target.name+' em '+target.region+' —')&&label(b).includes('nível recomendado '+target.level+','));
 await until(()=>match().length===1,'Região ou nível divergente');
 guard(!match()[0].disabled&&match()[0].getAttribute('aria-disabled')!=='true'&&!match()[0].hasAttribute('data-outland-trancado'),'Rota bloqueada');
 await click(match()[0]);
 const start=await until(()=>one('button.start-hunt'),'Início de caça indisponível');
 const side=one('.hunt-side-close')?.parentElement;
 guard(match().length===1&&match()[0].classList.contains('selected')&&side?.contains(start)&&
  clean(side.textContent).includes(target.species)&&txt(one('.cm-card.is-on',side)).includes('AUTOMÁTICO')&&
  /CAÇAR AQUI/.test(txt(start))&&!/custo|pagar|gastar/i.test(txt(start)),'Destino ou modo não confirmado');
 field();
 await click(start);
 await until(()=>routeName()===target.name&&one('.mt-leave')&&!one('button.start-hunt'),'Rota não confirmada',90000);
 route=target;
 if(one('.mt-slot.active')?.title!==target.lead+' · em campo'){
  guard(slot().length===1,'Equipe mudou durante a viagem');
  await click(slot()[0]);
  await until(()=>one('.mt-slot.active')?.title===target.lead+' · em campo','Troca de Pokémon não confirmada');
 }
 field();
 await savePlan({route:route.name,since:Date.now(),home:home.name,exploring,dailyTrip,lastHunt:hunt?target.name:plan.lastHunt||'',dailyTripAt:dailyTrip?Date.now():plan.dailyTripAt||0,goalAt:target.material?Date.now():plan.goalAt||0,previous:target===home?previous.name:plan.previous||''});
 log(route.name+' · '+route.lead);
 next=0;
}
function stop(reason,persist=true){
 if(persist){
  if(storage&&account&&globalThis.chrome?.runtime?.id)savePlan({enabled:false}).catch(()=>{});
  if(rearm){clearInterval(rearm);rearm=0}
 }
 running=false;
 if(releaseLock){releaseLock();releaseLock=null}
 clearInterval(guardTimer);
 el('toggle').textContent='Iniciar';
 el('travel').disabled=el('tasks').disabled=el('dry').disabled=el('mons').disabled=false;
 el('detail').hidden=el('events').hidden=false;
 el('fold').textContent='−';
 note('Parado · '+reason);
 log(reason);
}
// Erro transitório não desliga a automação. As preferências continuam e a
// tentativa volta depois; só um erro duro (equipe, verificação, operação
// pendente) guarda o desligado para você conferir antes de retomar.
const HARD=/Extensão recarregada|Saldo insuficiente|Cura da equipe|Cura gratuita|ambígua|divergente|Verificação manual|operação pendente|Outro ciclo|Perfil divergente|Nível não reconhecido|Página alterada|Interrompido|jogo indisponível/i;
function halt(reason){
 const soft=!HARD.test(reason);
 stop(reason,!soft);
 if(soft)arm(30000);
}
function arm(delay=3000){
 if(rearm)return;
 rearm=setInterval(()=>{
  if(busy||starting)return;
  if(running){clear();return}
  if(!trainerName()||!one('.mt-slot.active')||!(routeName()||pausedRoute()))return;
  clear();
  refreshOwner();
  begin(true).catch(()=>note('Erro ao restaurar preferências'));
 },delay);
 function clear(){clearInterval(rearm);rearm=0}
}
function huntEnabled(c){
 return !!(c?.huntDaily&&[c.huntDaily.kill,c.huntDaily.capture].some(x=>x&&x!=='off'));
}
async function missionCycle(){
 const c=freshControl();
 const allowed=el('tasks').checked;
 // Cada relatório pode alterar as prioridades. Dê ao Diário um ciclo de leitura.
 if(allowed&&huntEnabled(c)&&await readHuntDaily()){
  log('Missão Diária · leitura confirmada');
  missionAt=Date.now()+4500;
  return;
 }
 if(blocked())return;
 if(allowed&&c?.daily&&await readPass()){
  log('Diárias do Passe · leitura confirmada');
  missionAt=Date.now()+4500;
  return;
 }
 if(blocked())return;
 const manage=canContract()&&!!one('.hunt-contracts');
 await contracts();
 missionAt=Date.now()+60000;
 log(manage?'Contratos conferidos':'Rotinas conferidas');
}
async function monitor(){
 if(!running || busy)return;
 busy=true;
 try{
  if(!trainerName()&&one('#screenSleepOverlay')){
   note('Aguardando o fim do modo descanso');
   return;
  }
  active();
  // A rota real pode mudar durante a noite. Acompanho o chip em vez de fixar
  // o nome capturado no início, para não travar em "aguardando" para sempre.
  const seen=observed();
  if(seen.name&&seen.name!==route.name){
   route=seen;
   await savePlan({route:route.name,since:Date.now(),home:routes[0].name,exploring:false,evaluated:0});
  }
  if(!confirmed()){
   if(expectedFainted()&&!el('dry').checked&&!blocked()){
    await trip([],false,true);
    next=0;
    return;
   }
   const pause=paused();
   if(pause&&!atHunt()){
    note('Retomando '+route.name+' · sessão pausada');
    await click(pause);
    await until(()=>confirmed(),'Não foi possível retomar a caça',90000);
   }else{
    note('Aguardando '+route.lead+' em '+route.name+' · nenhuma ação');
    return;
   }
  }
  if(!helperButton()){ note('Aguardando o Helper');return}
  if(!blocked()&&!el('dry').checked){
   const full=all('.hunt-dock button').find(b=>/^Ver extrato completo/i.test(txt(b)));
   if(full&&!full.disabled){await click(full);await until(confirmed,'Aguardando equipe após abrir extrato')}
  }
  await syncControl();
  active();
  const warning=label(helperButton()).match(/Acabou [^:]+/g)?.join(',')||'';
  const time=Date.now();
  const dueTasks=time>=missionAt&&!el('dry').checked&&(canContract()&&one('.hunt-contracts')||freshControl()&&(el('tasks').checked&&(control.daily||huntEnabled(control))||el('travel').checked&&control.routes));
  if(!dueTasks && time<next && (!warning || warning===lastWarning || time-lastCheck<10000)){note('Ativo · '+route.name);return}
  if(canContract()&&one('.tc-panel'))await finishPopup();
  if(blocked()&&await postponePoll()&&!blocked())panelSince=0;
  if(blocked()){
   if(!panelSince)panelSince=time;
   if(time-panelSince>=10000&&one('.helper-close')&&!document.activeElement?.matches('input,textarea,[contenteditable=true]')){await click(one('.helper-close'));panelSince=time}
   note('Aguardando · '+(blockers()[0]?.classList[0]||'chat em edição'));return;
  }
  panelSince=0;
  if(dueTasks&&!warning&&time<next){
   await missionCycle();
   note('Ativo · '+route.name);
   return;
  }
  note('Lendo estoques…');
  const stock=await inventory();
  const empty=supplies(identity()).filter(([name])=>low(name,stock[name]));
  const counts=Object.entries(stock).map(([n,q])=>n+' '+fmt(q)).join(' · ');
  log(counts);
  lastCheck=Date.now();lastWarning=warning;
  if(el('dry').checked){stop('Somente leitura · '+counts);return}
  if(empty.length){
   await trip(empty);
   next=Date.now()+15000;
  }else next=Date.now()+(stock['Ultra Ball']<=160||Math.min(...Object.values(stock))<25?15000:180000);
  if(dueTasks&&!empty.length){
   await missionCycle();
  }
  note('Ativo · '+route.name);
 }catch(err){if(running)halt(err.message)}
 finally{busy=false}
}
if(storage)chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(s.id!==chrome.runtime.id||s.url!==chrome.runtime.getURL('painel.html'))return;
 if(m?.type==='checkGameTab'){reply({ok:running&&account===m.account&&confirmed()&&!busy});return}
 if(m?.type!=='sellCommon')return;
 if(!running||busy||cycle||plan.pending||el('dry').checked||m.account!==account||!confirmed()||blocked()){
  reply({ok:false});return;
 }
 busy=true;
 reply({ok:true});
 trip([],true).catch(e=>{if(running)halt(e.message)}).finally(()=>{busy=false;if(running)note('Ativo · '+route.name)});
});
let starting=false;
el('toggle').onclick=()=>begin(false).catch(e=>note(e.message));
async function begin(auto){
 if(auto&&running)return;
 if(running){stop('Pelo usuário');return}
 if(busy||starting){note('Aguarde o encerramento');return}
 starting=true;
 try{await startController(auto)}finally{starting=false}
}
async function startController(auto){
 const name=trainerName();
 if(!name || owner.textContent!=='Perfil · '+name){refreshOwner();note('Confira o treinador e clique em Iniciar');return}
 if(!navigator.locks){note('Sem trava de sessão. Use o Brave atualizado.');return}
 if(account!==name){control=null;lastSync=passAt=bagAt=0;readMaterials=false}
 account=name;
 if(storage){
  plan=(await storage.get(key()))[key()]||{};
  if(auto&&!plan.enabled)return;
  if(plan.pending){
   note('Confira no jogo a operação pendente: '+plan.pending);
   if(auto)return;
   if(el('toggle').textContent!=='Já conferi saldo e estoque · retomar'){
    el('toggle').textContent='Já conferi saldo e estoque · retomar';return;
   }
   await savePlan({pending:null});
  }
  if(auto)for(const id of ['travel','tasks','mons'])el(id).checked=plan[id]===true;
 }
 route=observed();
 if(!route.name){note('Sem rota reconhecida no jogo');return}
 running=true;next=0;lastWarning='';
 el('toggle').textContent='Parar';
 el('travel').disabled=el('tasks').disabled=el('dry').disabled=el('mons').disabled=true;
 busy=true;
 navigator.locks.request('gardevoir-local-unica-aba',{ifAvailable:true},async lock=>{
  if(!running){busy=false;return}
  if(!lock){busy=false;stop('Outro ciclo já está ativo neste perfil',false);return}
  const hold=new Promise(done=>{releaseLock=done});
  try{
   active();
   const pause=paused();
   if(!el('dry').checked&&expectedFainted()){
    await trip([],false,true);
   }else if(pause&&!atHunt()&&!el('dry').checked){
    note('Retomando '+route.name+' · sessão pausada');
    await click(pause);
   }
   await until(confirmed,'Exige '+route.lead+' em campo em '+route.name,90000);
   if(storage){
    const latest=(await storage.get(key()))[key()]||{};
    if(latest.pending||!running){stop('Confira a operação pendente');return}
    plan=latest;
   }
   if(!el('dry').checked)await savePlan({enabled:true,route:route.name,home:plan.route===route.name?plan.home||routes[0].name:routes[0].name,exploring:plan.route===route.name&&!!plan.exploring,since:plan.route===route.name&&Number.isFinite(plan.since)?plan.since:Date.now(),travel:el('travel').checked,tasks:el('tasks').checked,mons:el('mons').checked});
  }catch(e){if(running)halt(e.message);return}finally{busy=false}
  if(!running)return;
  report('Monitor ativo · '+route.name);
  guardTimer=setInterval(monitor,4000);
  monitor();
  await hold;
 }).catch(()=>{busy=false;if(running)stop('Não foi possível obter a trava de sessão')});
};
// A religamento não exige a rota da lista nem a caça ativa: basta o treinador,
// o slot em campo e o nome da rota. Assim a automação volta sozinha depois de
// uma recarga, de um erro ou de uma sessão pausada.
if(storage)arm();
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&running)stop('Esc')},true);
window.addEventListener('pagehide',()=>{if(running)stop('Página fechada',false)});
document.addEventListener('pointerdown',e=>{
 if(running && (cycle||busy) && e.isTrusted && !e.composedPath().includes(host))stop('Intervenção manual');
},true);
})();
