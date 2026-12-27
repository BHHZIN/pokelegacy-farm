const test=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const fs=require('node:fs');

function panel(t){
 const {window:w}=new JSDOM('<body><button class="gba-plate" aria-label="Ana. Nível 152"></button></body>',{
  url:'https://pokelegacyonline.com.br/jogar',runScripts:'outside-only'
 });
 t.after(()=>w.close());
 let now=50000;
 const sends=[];
 w.setInterval=()=>1;
 w.Date.now=()=>now;
 w.HTMLElement.prototype.getClientRects=function(){return this.isConnected?[1]:[]};
 w.settings={profile:'ana',mode:'shiny',weights:[50,35,15],id:'a',routes:true,contracts:true,emergency:true,shiny:null,daily:false,dailyMask:0,other:null,cash:false,gengar:'off'};
 w.chrome={runtime:{id:'test',onMessage:{addListener(){}},sendMessage:async m=>{
  if(m.type==='saleStatus')sends.push(m.text);
  return {ok:true,control:w.settings};
 }}};
 w.eval(fs.readFileSync('gardevoir/gardevoir.user.js','utf8').replace('if(storage)arm();',`
  account='Ana';running=true;
  window.api={syncControl,log,el,renderPolicy,stop};
 `));
 return {w,...w.api,sends,advance:ms=>now+=ms};
}
test('estratégia fixa no registro, inclusive recolhido e depois de muitas mensagens',async t=>{
 const {syncControl,log,el,w,sends}=panel(t);
 assert.match(el('policy').textContent,/aguardando o Diário/);
 await syncControl();
 assert.equal(el('policy').textContent,'Estratégia · Shiny · 50/35/15');
 assert.match(el('events').textContent,/Estratégia · Shiny/);
 assert.equal(el('log').contains(el('policy')),true);
 el('fold').click();
 assert.equal(el('detail').hidden,true);
 assert.equal(el('events').hidden,true);
 assert.equal(el('policy').closest('[hidden]'),null);
 for(let n=0;n<100;n++)log('Contratos conferidos');
 assert.equal(el('policy').textContent,'Estratégia · Shiny · 50/35/15');
 w.settings={...w.settings,id:'b',mode:'progress',weights:[50,25,25]};
 await syncControl();
 assert.equal(el('policy').textContent,'Estratégia · Progressão · 50/25/25');
 el('fold').click();
 assert.equal(el('events').hidden,false);
 assert.match(el('events').textContent,/Estratégia · Progressão/);
 assert.equal(sends.filter(s=>s.includes('Estratégia')).length,2);
});
test('foco automático muda sem recarga e não repete eventos em pulsos ou alteração de rotina',async t=>{
 const {syncControl,el,w,sends}=panel(t);
 w.settings={...w.settings,mode:'auto'};
 await syncControl();
 assert.match(el('policy').textContent,/Automático → Shiny/);
 await syncControl();
 w.settings={...w.settings,id:'b',daily:true};
 await syncControl();
 assert.equal(sends.length,1);
 w.settings={...w.settings,id:'c',weights:[70,20,10]};
 await syncControl();
 assert.match(el('policy').textContent,/Automático → Economia · 70\/20\/10/);
 assert.equal(sends.length,2);
});
test('avisa sobre atraso e reconexão da mesma estratégia sem criar mensagens repetidas',async t=>{
 const {syncControl,el,w,advance,renderPolicy,sends,stop}=panel(t);
 await syncControl();
 advance(30001);
 renderPolicy();
 assert.match(el('policy').textContent,/desatualizada · Shiny/);
 await syncControl();
 assert.equal(el('policy').dataset.state,'live');
 const previous=w.settings;
 w.settings=null;
 await syncControl();
 assert.equal(el('policy').dataset.state,'waiting');
 w.settings=previous;
 await syncControl();
 assert.equal(el('policy').dataset.state,'live');
 assert.equal(sends.length,1);
 el('fold').click();
 stop('Pelo usuário',false);renderPolicy();
 assert.equal(el('events').hidden,false);
 assert.match(el('policy').textContent,/pausada/);
});
