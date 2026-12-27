const test=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const fs=require('node:fs');
const url='https://pokelegacyonline.com.br/jogar';
const code=file=>fs.readFileSync('gardevoir/'+file,'utf8');
function game(body=''){
 const dom=new JSDOM('<body><button class="gba-plate" aria-label="Ana. Nível 151"></button>'+body+'</body>',{url,runScripts:'outside-only'});
 const w=dom.window;
 w.HTMLElement.prototype.getClientRects=function(){return this.isConnected?[1]:[]};
 w.setInterval=fn=>{w.tick=fn;return 1};
 return w;
}
test('mercado ignora preço agregado comum, lote, anúncio oculto, vendedor e moeda ambígua',async()=>{
 const w=game(`<section class="mercado-global">
 <div class="mgl-card"><span class="mgl-card-flag is-shiny">✦ Shiny</span><h4 class="mgl-card-name">Shiny Gardevoir</h4><div class="mgl-card-price"><b class="mkt-price is-cash">$350.500</b></div></div>
 <div class="mgl-card"><h4 class="mgl-card-name">Tauros</h4><div class="mgl-card-price"><b class="mkt-price is-cash">$1</b></div></div>
 <div class="mgg-panel"><div class="mgg-head"><h3>Gardevoir <span class="mgg-head-tier">T1</span></h3></div>
 <button class="mgg-mrow is-shiny" data-mkselect="1">Treinador A<span class="mgg-mrow-price">$320.000</span></button>
 <button class="mgg-mrow" data-mkselect="2"><span class="mgg-mrow-price">$1</span></button>
 <button class="mgg-mrow is-shiny" data-mkselect="3"><span class="mgg-mrow-price"><img> 17</span></button>
 <button class="mgg-mrow is-shiny" data-mkselect="4"><span class="mgg-mrow-price">12</span></button>
 <button class="mgg-mrow is-shiny" data-mkselect="5" style="visibility:hidden"><span class="mgg-mrow-price">$2</span></button>
 <button class="mgg-mrow is-shiny" data-mkselect="6"><span class="mgg-mrow-price">$1,2M</span></button>
 </div></section>`);
 const calls=[];
 w.chrome={runtime:{id:'test',sendMessage:async m=>{calls.push(structuredClone(m));return {ok:true}}}};
 try{
  w.eval(code('mercado.js'));
  await w.tick();await w.tick();
  assert.deepEqual(calls,[{type:'strategy',account:'Ana',offers:[{species:'Gardevoir',price:320000,currency:'GOLD'},{species:'Gardevoir',price:17,currency:'LC'}]}]);
  w.document.querySelector('.mgg-mrow-price').textContent='$300.000';
  await w.tick();
  assert.equal(calls[1].offers[0].price,300000);
  assert.doesNotMatch(code('mercado.js'),/\.click\(|fetch\(|dispatchEvent|localStorage/);
 }finally{w.close()}
});
function chooser(){
 const w=game();
 w.eval(code('gardevoir.user.js').replace('async function decideRoute(cards){',`
 window.offline=(minutes,current,home,classic=false)=>{
  const now=99999999;
  route=routes[current];plan={home:routes[home].name,since:now-minutes*60000};
  return routes.indexOf(fallback([],now,classic).target);
 };
 window.choose=(minutes,scores,goals=0,current=0,custom={},flags={},available=[0,1,2,3])=>{
  const now=99999999;
  route=routes[current];account='Ana';
  plan={since:now-minutes*60000,...flags};
  const r=strategyChoice({at:now,account,route:current,bonus:15,scores,...custom},goals,now,available.map(x=>routes[x]));
  return r&&[routes.indexOf(r.target),routes.indexOf(r.home),!!r.exploring];
 };
 async function decideRoute(cards){`));
 return w;
}
test('mínimo de 30 min, intervalo, vantagem de 15%, equipe elegível e nota zero',()=>{
 const w=chooser();
 try{
  const a=[40,46,80,null];
  assert.equal(w.choose(29,a)[0],0);
  assert.equal(w.choose(30,a,0,0,{},{},[0,1])[0],1);
  assert.equal(w.choose(30,[40,45,20,null])[0],0);
  assert.equal(w.choose(30,[0,1,0,null])[0],1);
  assert.equal(w.choose(30,a,0,0,{},{evaluated:99999998})[0],0);
  assert.equal(w.choose(30,a,0,0,{account:'Bia'}),null);
  assert.equal(w.choose(30,a,0,0,{at:0}),null);
  assert.equal(w.choose(30,a,0,0,{route:1}),null);
  assert.equal(w.choose(30,[1,999,2,3]),null);
 }finally{w.close()}
});
test('faz a missão mesmo sem nota e retorna à nova base, sem abandonar a equipe',()=>{
 const w=chooser();
 try{
  const a=[40,50,80,null],plan={home:'Encosta Vulcânica'};
  assert.equal(w.choose(44,a,8,2,{},plan)[0],2);
  assert.equal(w.choose(45,a,8,2,{},plan)[0],3);
  assert.equal(w.choose(14,a,8,3,{},plan)[0],3);
  assert.equal(w.choose(15,a,8,3,{},plan)[0],2);
  assert.equal(w.choose(2,a,0,3,{},plan)[0],2);
  assert.equal(w.choose(15,a,0,3,{},plan,[0,1,3])[0],3);
  assert.equal(w.choose(45,a,0,2,{},plan)[2],true);
  assert.equal(w.choose(2,a,0,3,{},{...plan,exploring:true})[0],3);
 }finally{w.close()}
});

test('atraso da ponte preserva a base e nova nota permite reavaliar mesmo com contratos',()=>{
 const w=chooser();
 try{
  assert.equal(w.offline(60,2,2),2);
  assert.equal(w.offline(60,2,2,true),0);
  assert.equal(w.choose(15,[45,30,80,10],2,1)[0],2);
  assert.equal(w.choose(30,[30,50,null,null],2)[0],1);
 }finally{w.close()}
});

test('uma nota recebida na conferência muda a base com Gengar, uma única vez',async()=>{
 const w=game('<button class="mt-slot active" title="Gengar · em campo"></button><button class="mt-leave"></button><div class="hunt-area-chip">Santuário Feérico</div><button class="hunt-contracts">Contratos</button>');
 const d=w.document, add=html=>d.body.insertAdjacentHTML('beforeend',html);
 let now=10000000,plan={},moves=0,syncs=0;
 w.Date.now=()=>now;
 w.setTimeout=(fn,ms)=>{now+=ms;queueMicrotask(fn)};
 w.chrome={runtime:{id:'test',onMessage:{addListener(){}},sendMessage:async msg=>{
  if(msg.type==='strategy'&&!msg.decision){
   syncs++;
   assert.equal(msg.account,'Ana');
   assert.equal(msg.goals,0);
   return {ok:true,ranking:{account:'Ana',route:msg.route,at:now,scores:[40,81,65,null],bonus:15}};
  }
  if(msg.type==='huntPrefs'){if(msg.plan)plan=msg.plan;return {ok:true,plan}}
 }}};
 try{
  w.eval(code('gardevoir.user.js').replace('if(storage)arm();',"window.review=contracts;running=true;account=trainerName();plan={since:Date.now()-1800000,enabled:true}"));
  d.addEventListener('click',e=>{
   const b=e.target;
   if(b.matches('.hunt-contracts'))add('<section class="pl-window"><button class="tasks-close">Fechar</button></section>');
   if(b.matches('.tasks-close'))b.parentElement.remove();
   if(b.matches('.hunt-area-chip'))add('<aside><input class="hunt-search"></aside>');
   if(b.matches('.hunt-card')){
    b.classList.add('selected');
    b.parentElement.insertAdjacentHTML('beforeend','<section><button class="hunt-side-close"></button>Rapidash<button class="cm-card is-on">AUTOMÁTICO</button><button class="start-hunt">CAÇAR AQUI</button></section>');
   }
   if(b.matches('.start-hunt')){
    moves++;
    d.querySelector('.hunt-area-chip').textContent=d.querySelector('.hunt-search').value;
    b.closest('aside').remove();
   }
  });
  d.addEventListener('input',e=>{
   e.target.insertAdjacentHTML('afterend','<button class="hunt-card" aria-label="Encosta Vulcânica em Kanto — nível recomendado 105,"></button>');
  });
  await w.review();await w.review();
  assert.equal(plan.home,'Encosta Vulcânica');
  assert.equal(plan.route,plan.home);
  assert.equal(moves,1);
  assert.equal(syncs,2);
 }finally{w.close()}
});
test('ficha única só coleta a variante com estrela, sem confundir preço e valor faltante',async()=>{
 const w=game(`<section class="mercado-global">
 <div class="mgg-body is-mon is-single"><div class="mgg-mondetail mmd">
  <div class="mmd-head"><div class="mmd-id"><span class="mmd-name">Tauros ✨</span></div></div>
  <div class="mmd-buy"><span>1.000 faltam</span><div class="mmd-price">Preço<b class="mkt-price is-coin">1.667</b></div></div>
 </div></div></section>`);
 const calls=[];
 w.chrome={runtime:{id:'test',sendMessage:async m=>{calls.push(structuredClone(m.offers));return {ok:true}}}};
 try{
  w.eval(code('mercado.js'));
  await w.tick();await w.tick();
  assert.deepEqual(calls,[[{species:'Tauros',price:1667,currency:'LC'}]]);
  const price=w.document.querySelector('.mkt-price'),name=w.document.querySelector('.mmd-name');
  price.className='mkt-price is-cash';price.textContent='$10.500.000';name.textContent='Tauros';
  await w.tick();assert.equal(calls.length,1);
  name.textContent='Tauros ✨';await w.tick();
  assert.deepEqual(calls[1],[{species:'Tauros',price:10500000,currency:'GOLD'}]);
  price.textContent='$100';w.document.querySelector('.mgg-body').classList.remove('is-single');
  await w.tick();assert.equal(calls.length,2);
 }finally{w.close()}
});
for(const scenario of ['completo','filtro atrasado','sem conexão','falha no segundo lote','manual','sem preço individual']){
 test('varredura de reposição · '+scenario,async()=>{
  const w=game('<div class="mt-slot active" title="Gengar · em campo"></div><section class="anz-pausa">Santuário Feérico<button class="anz-pausa__voltar">Retomar</button></section><button aria-label="Mercado Global. Negocie" id="market">Mercado Global</button>');
  const d=w.document, sent=[],clicked=[];
  let now=100000,report;
  w.Date.now=()=>now;
  w.setTimeout=(fn,ms)=>{now+=ms;queueMicrotask(fn)};
  w.chrome={runtime:{id:'test',onMessage:{addListener(){}},sendMessage:async m=>{
   if(m.marketReady)return scenario==='sem conexão'?null:{ok:true,limit:2048};
   if(m.offers){
    if(scenario==='falha no segundo lote'&&sent.length)return null;
    sent.push(...structuredClone(m.offers));
   }
   if(m.scan)report=m.scan;
   return {ok:true,count:sent.length,complete:m.scan?.complete};
  }}};
  const group=(name,price)=>`<button class="mgg-row" data-mkgroup="a"><span class="mgg-item"><b>${name}</b></span><span class="mgg-price"><b>${price}</b></span></button>`;
  d.addEventListener('click',e=>{
   const b=e.target;clicked.push(b.id);
   if(b.id==='market')d.body.insertAdjacentHTML('beforeend','<section class="mercado-global"><h2 id="mercadoGlobalTitle">Mercado Global</h2><button id="close" class="mercado-global-close">Fechar</button><nav><button id="category">Pokémon</button></nav><button id="buy">Comprar</button></section>');
   if(b.id==='category'){
    const root=d.querySelector('.mercado-global');
    root.insertAdjacentHTML('beforeend','<input data-mksearch><div class="mgl-monfilters"><select data-mkshinysel><option value="all">Todos</option><option value="only">Só Shiny</option></select></div><div class="mgg-thead">Menor preço</div><div class="mgg-tbody">'+group('Tauros','$10')+'</div><div class="mgg-tfoot">1 de 1 espécies</div>');
    root.querySelector('select').oninput=()=>{
     if(scenario==='filtro atrasado')return;
     root.querySelector('.mgg-tbody').innerHTML=group('Tauros','<img alt="Legacy Coin">1.667')+'<button class="mgg-more" data-mkloadmore id="more">Carregar mais</button>';
     root.querySelector('.mgg-tfoot').textContent='1 de 2 espécies';
     if(scenario!=='sem preço individual')root.insertAdjacentHTML('beforeend','<div class="mgg-body is-mon is-single"><div class="mgg-mondetail"><div class="mmd-head"><b class="mmd-name">Tauros ✨</b></div><div class="mmd-buy"><span class="mmd-price"><b class="mkt-price is-coin">1.667</b></span></div></div></div>');
    };
   }
   if(b.id==='more'){
    d.querySelector('.mgg-tbody').insertAdjacentHTML('beforeend',group('Rapidash','$20.000.000'));
    d.querySelector('.mgg-tfoot').textContent='2 de 2 espécies';
   }
   if(b.id==='close')b.parentElement.remove();
  });
  try{
   w.eval(code('mercado.js'));
   w.eval(code('gardevoir.user.js').replace('if(storage)arm();',"window.scan=scanShinies; running=true;account='Ana';if("+JSON.stringify(scenario)+"==='manual')plan.pending='compra';"));
   await w.scan();
   assert.ok(!clicked.includes('buy'));
   assert.equal(d.querySelector('.mercado-global'),null);
   if(scenario==='completo'){
    assert.deepEqual(sent,[{species:'Tauros',currency:'LC',price:1667},{species:'Rapidash',currency:'GOLD',price:20000000}]);
    assert.equal(report.complete,true);
   }else if(scenario==='falha no segundo lote'){
    assert.equal(sent.length,1);assert.equal(report.complete,false);
   }else assert.equal(sent.length,0);
  }finally{w.close()}
 });
}
