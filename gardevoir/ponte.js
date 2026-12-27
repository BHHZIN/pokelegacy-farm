// Ponte MV3. Apenas o service worker conhece o código de pareamento.
'use strict';
chrome.action.onClicked.addListener(()=>chrome.runtime.openOptionsPage());
const ENDPOINT='http://127.0.0.1:34761/v1/amostra';
const WALLET='http://127.0.0.1:34761/v1/carteira';
const OPTIONAL=['caught','xp','goldRate','xpRate','balance','loot','care','capture','ultra','hyper','revive','legacy'];
const store=chrome.storage.local;
const restrict=store.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
let saleQueue=Promise.resolve();
const lock=new Set();
const onlyDigits=(x)=>Number.isSafeInteger(x)&&x>=0;
function allowSample(raw) {
  if (!raw || typeof raw!=='object' || typeof raw.active!=='boolean') return null;
  const {account,route,pokemon,level,active,seconds,kills,bonuses}=raw;
  if (![account,route,pokemon,bonuses].every(x=>typeof x==='string') ||
      !/^[\p{L}\p{M}\p{N}_ .'-]{1,40}$/u.test(account) ||
      !/^[\p{L}\p{M}\p{N} .’'()ºª-]{0,70}$/u.test(route) ||
      !/^[\p{L}\p{M}\p{N} .’'♀♂:-]{0,50}$/u.test(pokemon) ||
      !/^[\p{L}\p{N} ·.,%]{0,150}$/u.test(bonuses) ||
      !onlyDigits(level)||!level||level>9999||!onlyDigits(seconds)||!onlyDigits(kills)||
      (active&&(!route||!pokemon))) return null;
  const sample={account,route,pokemon,level,active,seconds,kills,bonuses};
  for(const k of OPTIONAL){
    const n=raw[k]??null;
    if(n!==null&&(!Number.isSafeInteger(n)||(n<0&&k!=='goldRate'&&k!=='balance')))return null;
    sample[k]=n;
  }
  return sample;
}
function sourceOK(sender) {
  if(sender.id!==chrome.runtime.id || !sender.tab || sender.frameId!==0)return false;
  try{
    const u=new URL(sender.url);
    return u.origin==='https://pokelegacyonline.com.br' && /^\/jogar\/?$/.test(u.pathname);
  }catch{return false}
}
async function mark(code,text,ok=false,sample=null){
  // Uma solicitação antiga não deve recriar o estado depois de Desconectar.
  if((await store.get('code')).code!==code)return;
  const at=Date.now();
  const status={text,at,ok};
  if(ok&&sample?.active){
    // O worker MV3 pode ser suspenso entre dois pulsos. A primeira leitura
    // confirmada guarda a referência até haver avanço real do Analisador.
    const old=(await store.get('status')).status?.progress;
    const {seconds,kills,route,pokemon}=sample;
    const same=old && old.route===route && old.pokemon===pokemon &&
      seconds>=old.seconds && kills>=old.kills && old.clockAt<=at && old.killAt<=at;
    const clockAt=same && seconds===old.seconds ? old.clockAt : at;
    const killAt=same && kills===old.kills ? old.killAt : at;
    status.progress={seconds,kills,route,pokemon,clockAt,killAt};
  }
  await store.set({status});
}
async function send(raw){
  await restrict;
  const {code}=await store.get('code');
  if(!/^[A-F0-9]{8}$/.test(code||''))return;
  const sample=allowSample(raw);
  if(!sample){
    await mark(code,'Abra o Analisador e deixe o tempo e os abates visíveis.');
    return;
  }
  if(lock.has(sample.account))return;
  lock.add(sample.account);
  try{
    const response=await fetch(ENDPOINT,{
      method:'POST', credentials:'omit',redirect:'error',mode:'cors',
      cache:'no-store',signal:AbortSignal.timeout(6500),
      headers:{'Content-Type':'application/json','X-Diario-Code':code},
      body:JSON.stringify(sample),
    });
    if(response.status===401||response.status===403){
      await mark(code,'Código recusado. Confira o código mostrado pelo Diário.');
      return;
    }
    const ack=await response.json();
    if(!response.ok||ack?.ok!==true){
      const reason={
        'Treinador diferente do perfil em teste':'Treinador diferente. Verifique o perfil em teste.',
        'Código inválido':'Atualize o código com os oito caracteres mostrados pelo Diário.',
        'Coleta inativa':'Inicie a coleta no Diário de Caça.',
        'Muitas tentativas. Aguarde um minuto.':'Aguarde um minuto e atualize o código.'
      };
      await mark(code,Object.hasOwn(reason,ack?.error)?reason[ack.error]:'Leitura recusada. Confira o código e o perfil no Diário.');
      return;
    }
    await mark(code,sample.active?sample.route+' · '+sample.kills.toLocaleString('pt-BR')+' abates':'Pausa informada ao Diário.',true,sample);
  }catch{
    await mark(code,'Diário indisponível. Mantenha o aplicativo aberto.');
  }finally{
    lock.delete(sample.account);
  }
}
// Saldo da carteira enviado pela automação no Mercado Local. Sem pareamento
// ativo a mensagem é descartada em silêncio; o Diário não precisa responder.
async function sendWallet(wallet,account){
  await restrict;
  const {code}=await store.get('code');
  if(!/^[A-F0-9]{8}$/.test(code||''))return;
  if(!Number.isSafeInteger(wallet)||wallet<0||typeof account!=='string')return;
  try{
    await fetch(WALLET,{
      method:'POST', credentials:'omit',redirect:'error',mode:'cors',
      cache:'no-store',signal:AbortSignal.timeout(6500),
      headers:{'Content-Type':'application/json','X-Diario-Code':code},
      body:JSON.stringify({account,wallet}),
    });
  }catch{}
}
async function exchange(message){
  await restrict;
  const {code}=await store.get('code');
  const {account,route,goals,offers}=message;
  if(!/^[A-F0-9]{8}$/.test(code||'')||typeof account!=='string'||!account||account.length>40)return null;
  let payload;
  if(message.sync===true){
    payload={account,sync:true,ack:message.ack,tasks:message.tasks===true,travel:message.travel===true};
  }else if(message.daily||message.huntDaily||message.supplies){
    payload={account,id:message.id,daily:message.daily,huntDaily:message.huntDaily,supplies:message.supplies};
  }else if(message.materials){
    const {darkness,venom,gold}=message.materials;
    if(![darkness,venom,gold].every(onlyDigits))return null;
    payload={account,materials:{darkness,venom,gold}};
  }else if(message.decision){
    if(!['profit','sample','least','materials','mission','return','score','daily','shiny','benchmark','yield'].includes(message.decision)||!onlyDigits(message.destination)||message.destination>=8)return null;
    payload={account,decision:message.decision,destination:message.destination};
  }else if(message.marketReady===true){
    payload={account,marketReady:true};
  }else if(message.scan){
    const {start,total,complete}=message.scan;
    if(!onlyDigits(start)||!onlyDigits(total)||total>50000)return null;
    payload={account,scan:{start,total,complete:complete===true}};
  }else if(Array.isArray(offers)){
    if(!offers.length||offers.length>20)return null;
    payload={account,offers:offers.map(({species,currency,price})=>({species,currency,price}))};
  }else{
    if(!onlyDigits(route)||route>=8||!onlyDigits(goals)||goals>=256)return null;
    payload={account,route,goals};
  }
  const response=await fetch('http://127.0.0.1:34761/v1/estrategia',{
    method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(2000),
    headers:{'Content-Type':'application/json','X-Diario-Code':code},body:JSON.stringify(payload)
  });
  if(!response.ok||(await store.get('code')).code!==code)return null;
  const ack=await response.json();
  return ack?.ok?{ok:true,control:ack.control,limit:ack.limit,count:ack.count,complete:ack.complete,ranking:ack.ranking,classic:ack.classic===true}:null;
}
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(!sourceOK(sender))return false;
  if(message?.type==='strategy'){
    exchange(message).then(reply,()=>reply(null));
    return true;
  }
  if(message?.type==='transition'){
    restrict.then(async()=>{
      const {transitionTab}=await store.get('transitionTab');
      if(transitionTab!==sender.tab.id)return reply({changed:false});
      const id=sender.tab.windowId,win=await chrome.windows.get(id,{populate:true});
      if(win.tabs?.length!==1||win.tabs[0].id!==transitionTab)return reply({changed:false});
      if(message.restore===true&&win.state==='minimized'){
        await chrome.windows.update(id,{state:'normal',focused:false});
        return reply({changed:true});
      }
      if(message.restore===false&&win.state==='normal'&&!win.focused){
        await chrome.windows.update(id,{state:'minimized'});
        return reply({changed:true});
      }
      reply({changed:false});
    }).catch(()=>reply({changed:false}));
    return true;
  }
  if(message?.type==='saleStatus'&&typeof message.text==='string'&&typeof message.account==='string'){
    saleQueue=saleQueue.then(async()=>{
      await restrict;
      const win=await chrome.windows.get(sender.tab.windowId);
      const {sales}=await store.get('sales');
      const history=sales?.account===message.account?sales.history:[];
      const line=new Date().toLocaleTimeString('pt-BR')+' '+win.state+' · '+message.text.slice(0,230);
      await store.set({sales:{tab:sender.tab.id,account:message.account,history:[line,...history].slice(0,16)}});
      reply({ok:true});
    }).catch(()=>reply({ok:false}));
    return true;
  }
  if(message?.type==='huntPrefs'){
    const k=message.key;
    if(typeof k!=='string'||!/^hunt:[\p{L}\p{M}\p{N}_ .'-]{1,40}$/u.test(k))return false;
    restrict.then(async()=>{
      const p=message.plan;
      if(p!==undefined){
        if(!p||typeof p!=='object'||Array.isArray(p)||JSON.stringify(p).length>1200||
          Object.keys(p).some(n=>!['enabled','travel','tasks','mons','route','since','previous','home','exploring','evaluated','goalAt','dailyAttempts','dailyTrip','dailyTripAt','lastHunt','skipUntil','economyTrip','visits','pending'].includes(n)))throw Error();
        await store.set({[k]:p});
      }
      reply({ok:true,plan:(await store.get(k))[k]||{}});
    }).catch(()=>reply({ok:false}));
    return true;
  }
  if(message?.type==='wallet'){
    const w=message.wallet,a=message.account;
    if(Number.isSafeInteger(w)&&w>=0&&typeof a==='string'&&a.length<=160)
      sendWallet(w,a).then(()=>reply({received:true}),()=>reply({received:false}));
    return true;
  }
  if(message?.type!=='sample')return false;
  send(message.sample).then(()=>reply({received:true}),()=>reply({received:false}));
  return true;
});
