// Decisões da extensão em uma página isolada. Sem rede, perfil real ou relógio do jogo.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');

const source=fs.readFileSync(path.join(__dirname,'gardevoir','gardevoir.user.js'),'utf8');
const SANTUARIO=0,FAZENDA=1,ENCOSTA=2,MINA=3,TORRE=4;
const goal=index=>1<<index;
function simulator(t){
 const {window:w}=new JSDOM('<body><button class="gba-plate" aria-label="Ana. Nível 151"></button></body>',{
  url:'https://pokelegacyonline.com.br/jogar',runScripts:'outside-only'
 });
 t.after(()=>w.close());
 w.HTMLElement.prototype.getClientRects=function(){return this.isConnected?[1]:[]};
 w.setInterval=()=>1;
 w.eval(source.replace('if(storage)arm();',`
 window.simulate=({current=0,available=[0,1,2,3],minutesHere=12,goals=0,emergency,ordinary=false,overrides={}})=>{
  const now=100000000;
  route=routes[current];
  account='Ana';
  plan={enabled:true,travel:true,tasks:true,since:now-minutesHere*60000,home:route.name,route:route.name};
  const rank={account,route:current,at:now,scores:[40,30,20,10,null],bonus:15,...overrides};
  if(emergency!==undefined)rank.emergency=emergency;
  const choose=ordinary?strategyChoice:emergencyChoice;
  const decision=choose(rank,goals,now,available.map(i=>routes[i]));
  return decision&&{target:routes.indexOf(decision.target),home:routes.indexOf(decision.home),reason:decision.reason};
 };
 `));
 return w.simulate;
}
const loss=(rates,minutes=rates.map(n=>n===null?0:15))=>({rates:[...rates,null],minutes:[...minutes,0],loss:true});

test('sem sinal de prejuízo o plano normal permanece, incluindo o desvio de missão',t=>{
 const choose=simulator(t);
 for(const emergency of [undefined,{...loss([-90000,45000,null,null]),loss:false}]){
  assert.equal(choose({emergency}),null);
  assert.equal(choose({emergency,ordinary:true}).target,SANTUARIO);
  assert.equal(choose({emergency,ordinary:true,minutesHere:45,goals:goal(FAZENDA)}).target,FAZENDA);
 }
});

test('prejuízo sustentado permite trocar antes dos 30 min por uma rota lucrativa medida',t=>{
 const choose=simulator(t);
 const emergency=loss([-90000,null,32000,-12000]);
 const decision=choose({emergency,ordinary:true,goals:goal(FAZENDA)});
 assert.equal(decision.target,ENCOSTA);
 assert.equal(decision.home,ENCOSTA);
 assert.ok(decision.reason);
});

test('emergência procura amostras de menos de cinco minutos, priorizando o contrato ativo',t=>{
 const choose=simulator(t);
 const emergency=loss([-90000,null,-15000,-2000],[15,0,4.9,5]);
 assert.equal(choose({emergency,goals:goal(ENCOSTA)}).target,ENCOSTA);
 assert.equal(choose({emergency,goals:goal(MINA),available:[SANTUARIO,FAZENDA,MINA]}).target,FAZENDA);
});

test('uma rota inacessível não vence pela renda nem pela missão',t=>{
 const choose=simulator(t);
 const available=[SANTUARIO,ENCOSTA];
 const emergency=loss([-80000,50000,null,25000]);
 assert.equal(choose({available,emergency,goals:goal(MINA)}).target,ENCOSTA);
 const alone=choose({available:[SANTUARIO],emergency});
 assert.equal(alone?.target??SANTUARIO,SANTUARIO);
});

test('se todas as rotas medidas dão prejuízo, prefere a menor perda e evita nova troca sem ganho',t=>{
 const choose=simulator(t);
 const emergency=loss([-100000,-75000,-43000,-18000]);
 assert.equal(choose({emergency}).target,MINA);
 const next=choose({emergency,current:MINA});
 assert.equal(next?.target??MINA,MINA);
 const tie=choose({emergency:loss([-12000,-12000,-12000,-12000]),current:FAZENDA});
 assert.equal(tie?.target??FAZENDA,FAZENDA);
});

test('uma nota antiga ou de outro treinador não autoriza viagem, mesmo com prejuízo',t=>{
 const choose=simulator(t);
 const emergency=loss([-100000,30000,null,null]);
 for(const overrides of [{at:0},{account:'Bia'},{route:ENCOSTA}]){
  const decision=choose({emergency,ordinary:true,overrides});
  assert.equal(decision?.target??SANTUARIO,SANTUARIO);
 }
});

test('objetivo de pedras permite testar a Torre Assombrada quando as outras quatro rotas dão prejuízo',t=>{
 const choose=simulator(t);
 const decision=choose({
  emergency:loss([-100000,-75000,-43000,-18000]),
  overrides:{objective:'stones'},
  available:[SANTUARIO,FAZENDA,ENCOSTA,MINA,TORRE]
 });
 assert.equal(decision.target,TORRE);
});
test('uma emergência preserva os 5 min da experiência e não retesta a mesma rota imediatamente',t=>{
 const choose=simulator(t);
 const emergency=loss([-10000,40000,-30000,null]);
 assert.equal(choose({emergency,minutesHere:2,ordinary:true}).target,SANTUARIO);
 assert.equal(choose({emergency,minutesHere:5,ordinary:true}).target,FAZENDA);
});
test('o plano de pedras cria desvio para a Torre, respeita objetivos concluídos e janela de contrato',t=>{
 const choose=simulator(t);
 const input={available:[0,1,2,3,4],minutesHere:20,ordinary:true};
 assert.equal(choose({...input,overrides:{objective:'stones'}}).target,TORRE);
 assert.equal(choose({...input,overrides:{objective:'off'}}).target,SANTUARIO);
 assert.equal(choose({...input,minutesHere:45,goals:goal(FAZENDA),overrides:{objective:'stones'}}).target,FAZENDA);
});
test('usa o revive da faixa em cada reposição mantendo poção e bola escolhidas',t=>{
 const {window:w}=new JSDOM('<body></body>',{url:'https://pokelegacyonline.com.br/jogar',runScripts:'outside-only'});
 t.after(()=>w.close());
 w.setInterval=()=>1;
 w.eval(source.replace('if(storage)arm();','window.supply=supplies;window.minimum=reserve;'));
 for(const [level,name,price] of [[150,'Revive',250],[151,'Super Revive',1500],[152,'Super Revive',1500],[250,'Super Revive',1500],[251,'Hyper Revive',3000]]){
  assert.deepEqual(structuredClone(w.supply(level)),[['Ultra Ball',90],['Hiper Poção',55],[name,price]]);
 }
 assert.equal(w.minimum(152),1645000);
});
test('nunca usa pedras e ignora mochila incompleta ou filtrada',async t=>{
 for(const kind of ['completa','filtro','incompleta']){
  const {window:w}=new JSDOM('<body><button class="gba-plate" aria-label="Ana. Nível 152"></button><button class="mt-slot active" title="Gengar · em campo"></button><div class="hunt-area-chip">Santuário Feérico</div><button class="mt-leave"></button><button id="bag" aria-label="Mochila. Guarda itens"></button></body>',{url:'https://pokelegacyonline.com.br/jogar',runScripts:'outside-only'});
  t.after(()=>w.close());
  const d=w.document,readings=[],actions=[];
  w.Date.now=()=>1000000;
  w.setInterval=()=>1;w.setTimeout=f=>queueMicrotask(f);
  w.HTMLElement.prototype.getClientRects=function(){return this.isConnected?[1]:[]};
  w.chrome={runtime:{id:'local',onMessage:{addListener(){}},sendMessage:async m=>{if(m.materials)readings.push(structuredClone(m.materials));return {ok:true}}}};
  d.addEventListener('click',e=>{
   actions.push(e.target.id);
   if(e.target.id==='bag')d.body.insertAdjacentHTML('beforeend','<section class="bag-panel"><header class="bag-head"><h2>Mochila</h2><button id="close" aria-label="Fechar painel"></button></header><input data-bagsearch value="'+(kind==='filtro'?'Venom':'')+'"><button class="sb-slot" data-invsel data-tip-qty="34" aria-label="Venom Stone"></button><button id="use">Usar</button><div class="bag-foot">'+(kind==='incompleta'?2:1)+'/∞ slots<b class="bag-money">$1.250.000</b></div></section>');
   if(e.target.id==='close')e.target.closest('section').remove();
  });
  w.eval(source.replace('if(storage)arm();',"account='Ana';running=true;readMaterials=true;window.read=inspectMaterials;"));
  await w.read();await w.read();
  assert.deepEqual(actions,['bag','close']);
  assert.deepEqual(readings,kind==='completa'?[{darkness:0,venom:34,gold:1250000}]:[]);
 }
});
