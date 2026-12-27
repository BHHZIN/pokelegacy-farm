'use strict';
const el=id=>document.getElementById(id);
const store=chrome.storage.local;
function warning(status,now){
  const age=now-status.at;
  if(age>=90_000)return 'Sem comunicação recente. A aba pode estar suspensa ou o jogo pode estar fechado.';
  if(!status.ok)return '';
  const p=status.progress;
  if(p&&status.at-p.clockAt>=90_000)return 'Relógio da caça sem avanço por pelo menos 90 s. Confira o Analisador e a conexão do jogo.';
  if(p&&status.at-p.killAt>=90_000)return 'Nenhum novo abate observado por pelo menos 90 s. Confira o combate e os suprimentos.';
  if(age>=35_000)return 'Leitura atrasada. O Brave pode limitar a aba em segundo plano.';
  return '';
}
async function display(){
  const {code,status,sales}=await store.get(['code','status','sales']);
  if(el('sales'))el('sales').textContent=sales?[sales.account,...sales.history].join('\n'):'Aguardando a extensão no jogo';
  el('connect').textContent=code?'Atualizar código':'Conectar';
  el('disconnect').hidden=!code;
  const state=el('status');
  const alert=code&&status?warning(status,Date.now()):'';
  state.className=alert?'warn':code&&status?.ok?'ok':'';
  state.textContent=!code?'Desconectado. O jogo não está enviando dados.':
    !status?'Aguardando leitura. Se a aba já estava aberta, recarregue o jogo.':
    (alert?alert+' ':'')+status.text;
  if(code&&status){
    const stamp=document.createElement('small');
    stamp.textContent=(status.ok?'Último envio às ':'Última tentativa às ')+new Date(status.at).toLocaleTimeString('pt-BR');
    state.append(stamp);
  }
}
if(el('reload')){
 el('version').textContent='Gardevoir '+chrome.runtime.getManifest().version+' · Versão e atualização';
 el('reload').onclick=async event=>{
  if(!event.isTrusted)return;
  const status=el('reload-status');
  try{
   const {sales}=await store.get('sales');
   if(sales?.account){
    const key='hunt:'+sales.account;
    if((await store.get(key))[key]?.pending){
     status.textContent='Confira a operação pendente no jogo antes de recarregar.';
     return;
    }
   }
   status.textContent='Recarregando a extensão. Atualize a aba do jogo.';
   chrome.runtime.reload();
  }catch{status.textContent='Não foi possível recarregar. Confira se o Gardevoir está ativo.'}
 };
}
if(el('transition')){
 store.get('transitionTab').then(({transitionTab})=>store.get('sales').then(({sales})=>{el('transition').checked=!!sales&&transitionTab===sales.tab}));
 el('transition').onchange=async e=>{
  if(!e.isTrusted)return;
  const {sales}=await store.get('sales');
  if(sales)await store.set({transitionTab:e.target.checked?sales.tab:null});
 };
}
if(el('separate'))el('separate').onclick=async e=>{
 if(!e.isTrusted)return;
 const {sales}=await store.get('sales');
 if(!sales)return;
 const res=await chrome.tabs.sendMessage(sales.tab,{type:'checkGameTab',account:sales.account}).catch(()=>null);
 if(!res?.ok){el('result').textContent='Aguarde a caça ativa.';return}
 const w=await chrome.windows.create({tabId:sales.tab,focused:false,state:'minimized'});
 el('result').textContent='Janela do jogo · '+w.state;
};
if(el('common'))el('common').onclick=async e=>{
 if(!e.isTrusted)return;
 const {sales}=await store.get('sales');
 if(!sales)return;
 const res=await chrome.tabs.sendMessage(sales.tab,{type:'sellCommon',account:sales.account}).catch(()=>null);
 el('result').textContent=res?.ok?'Viagem solicitada. Acompanhe abaixo.':'Jogo ocupado ou inativo. Confira a aba.';
};
el('pair').onsubmit=async e=>{
  e.preventDefault();
  const code=el('code').value.trim().toUpperCase();
  if(!/^[A-F0-9]{8}$/.test(code))return;
  await store.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
  await store.set({code,status:null});
  el('code').value='';
  await display();
};
el('disconnect').onclick=async()=>{
  await store.remove(['code','status']);
  el('code').value='';
  await display();
};
chrome.storage.onChanged.addListener(display);
setInterval(display,5000);
display();
