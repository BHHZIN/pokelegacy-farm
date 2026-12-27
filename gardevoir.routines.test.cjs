const {JSDOM}=require('jsdom');
const fs=require('node:fs'),test=require('node:test'),assert=require('node:assert/strict');
function mock(t){
 const w=new JSDOM('<body><button class="gba-plate" aria-label="Ana. Nível 152"></button><div class="hunt-area-chip">Santuário Feérico</div><button class="mt-leave"></button><button class="mt-slot active" title="Gengar · em campo"></button></body>',{runScripts:'outside-only',url:'https://pokelegacyonline.com.br/jogar'}).window;
 t.after(()=>w.close());
 let now=100000000;
 w.Date.now=()=>now;
 w.setTimeout=(fn,ms)=>{now+=ms;queueMicrotask(fn)};w.setInterval=()=>1;
 w.HTMLElement.prototype.getClientRects=function(){return this.isConnected?[1]:[]};
 const calls=[];
 const initial={id:'1',profile:'a',daily:false,contracts:true,shiny:2,other:null,dailyMask:0,cash:true,mode:'shiny',weights:[50,35,15],routes:true,emergency:true,gengar:'off'};
 w.settings=initial;
 w.chrome={runtime:{id:'test',onMessage:{addListener(){}},sendMessage:async m=>{calls.push(structuredClone(m));return {ok:true,control:w.settings}}}};
 w.eval(fs.readFileSync('gardevoir/gardevoir.user.js','utf8').replace('if(storage)arm();',`
 running=true;account='Ana';plan={home:route.name,since:Date.now()-60000};
 window.api={syncControl,readPass,dailyMask,canContract,inspectMaterials,
 dailyChoice:()=>priorityChoice(control,routes,0,{emergency:null},300000),decide:(complete=false)=>strategyChoice({account,at:Date.now(),route:0,economy:complete?{start:Date.now()-2200000,elapsed:600,level:152,gold:330,rates:[1980,9000,3000,null,null,null,null,null],history:routes.map(()=>null)}:null,scores:[40,35,30,20,10],bonus:15,objective:'off',emergency:{loss:false,rates:[2000,9000,3000,2500,null],minutes:[12,10,10,8,0]}},0,Date.now(),routes).target.name};
 `));
 return {w,calls,api:w.api,d:w.document};
}
test('mesma aba recebe mudanças de foco, confirma a versão e respeita a pausa de contratos',async t=>{
 const {w,api,calls}=mock(t);
 await api.syncControl();assert.equal(api.decide(),'Encosta Vulcânica');
 w.settings={...w.settings,mode:'economy',weights:[70,20,10],id:'2',contracts:false};
 await api.syncControl();assert.equal(api.decide(),'Santuário Feérico');assert.equal(api.decide(true),'Fazenda de Kanto');assert.equal(api.canContract(),false);
 await api.syncControl();assert.equal(calls.at(-1).ack,'2');
 w.settings=null;await api.syncControl();assert.equal(api.canContract(),false);
});
test('o Passe consulta a grade diária, ignora tarefas pagas e fecha sem resgatar',async t=>{
 const {w,d,api,calls}=mock(t);
 d.body.insertAdjacentHTML('beforeend','<button id="pass" aria-label="Passe. Teste"></button>');
 const actions=[];
 d.addEventListener('click',e=>{
  actions.push(e.target.id);
  if(e.target.id==='pass')d.body.insertAdjacentHTML('beforeend','<section class="legacy-pass-window"><header class="lp-header"><button aria-label="Fechar" id="close"></button></header><button id="missions" data-pass-action="tab" data-value="missions"></button><button id="claim">Resgatar todos</button></section>');
  if(e.target.id==='missions')e.target.insertAdjacentHTML('afterend','<button id="daily" data-pass-action="group" data-value="daily"></button>');
  if(e.target.id==='daily'){
   e.target.setAttribute('aria-pressed','true');
   e.target.insertAdjacentHTML('afterend','<div class="lp-mission-grid"><article class="lp-mission is-active"><div class="lp-mission-copy"><h4>Fogo</h4><p>Derrote Pokémon do tipo Fogo</p></div>30 / 50</article></div>');
  }
  if(e.target.id==='close')e.target.closest('section').remove();
 });
 await api.syncControl();await api.readPass();assert.deepEqual(actions,[]);
 w.settings={...w.settings,id:'2',daily:true};await api.syncControl();await api.readPass();await api.readPass();
 assert.deepEqual(actions,['pass','missions','daily','close']);
 assert.equal(calls.at(-1).daily[0].mask,4);
 assert.equal(api.dailyMask('Comprar captura de Pokémon de Kanto'),0);
});
test('outra preparação só observa itens configurados e nunca gasta',async t=>{
 const {w,d,api,calls}=mock(t);
 w.settings={...w.settings,other:{key:'Blaziken',item:'Fire Stone',item2:'Punch Stone',route:2}};
 d.body.insertAdjacentHTML('beforeend','<button id="bag" aria-label="Mochila. Teste"></button>');
 d.addEventListener('click',e=>{
  if(e.target.id==='bag')d.body.insertAdjacentHTML('beforeend','<section class="bag-panel"><header class="bag-head"><h2>Mochila</h2><button id="close" aria-label="Fechar painel"></button></header><input data-bagsearch><button class="sb-slot" data-invsel data-tip-qty="17" aria-label="Fire Stone"></button><div class="bag-foot">1 / ∞ slots<b class="bag-money">$100.000</b></div></section>');
  if(e.target.id==='close')e.target.closest('section').remove();
 });
 await api.syncControl();await api.inspectMaterials();
 assert.deepEqual(calls.find(c=>c.supplies).supplies,{first:17,second:0,gold:100000});
});


test('a missão de Lutador abre um desvio de caça e preserva a base anterior',async t=>{
 const {w,api}=mock(t);
 w.settings={...w.settings,daily:true,dailyMask:32,shiny:null,cash:false};
 await api.syncControl();
 const next=api.dailyChoice();
 assert.equal(next.target.name,'Pico dos Lutadores');
 assert.equal(next.home.name,'Santuário Feérico');
 assert.equal(next.kind,'daily');
 w.settings={...w.settings,id:'pause',daily:false,dailyMask:0};
 await api.syncControl();
 assert.equal(api.dailyChoice(),null);
});
