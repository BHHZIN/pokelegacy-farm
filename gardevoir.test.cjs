const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const test=require('node:test');
const source=fs.readFileSync('gardevoir/gardevoir.user.js','utf8');
const url='https://pokelegacyonline.com.br/jogar';
const route='Santuário Feérico';
const money=n=>'$'+n.toLocaleString('pt-BR');
const product='Hiper Poção';
function setup(opts={}){
 const dom=new JSDOM('<body><div id="game"></div></body>',{url,runScripts:'outside-only'});
 const w=dom.window, d=w.document,game=d.querySelector('#game');
 const ops=[];
 w.navigator.locks={request:async(name,o,fn)=>fn(opts.locked?null:{name})};
 const stock={'Ultra Ball':opts.all?0:(opts.ultra??1200),'Hiper Poção':opts.full?120:0,Revive:opts.all?0:950};
 let fainted=!!opts.fainted,selectedRecovery=!opts.fainted;
 let city=!!opts.paused,tab='',cash=opts.poor?1:900000,junk=1,sel=false,picked=false,sold=false,confirm=false,open='',count=10,clock=0;
 w.HTMLElement.prototype.getClientRects=function(){return this.isConnected?[1]:[]};
 w.setInterval=()=>1;
 w.Date.now=()=>clock;
 w.setTimeout=(fn,ms)=>{clock+=ms;queueMicrotask(fn)};
 if(opts.level===151){delete stock.Revive;stock['Super Revive']=0;cash=2500000}
 if(opts.fainted){cash=1050000;delete stock.Revive;stock['Super Revive']=0;stock['Hiper Poção']=0;}
 if(opts.real){stock['Super Revive']=934;cash=240000}
 const prices={'Ultra Ball':90,'Hiper Poção':opts.bad?65:55,Revive:250,'Super Revive':1500};
 const mon=(id,iv,stars,name='Gardevoir',shiny=0,locked=false,team=false)=>'<article><button class="mlp-card-select" aria-label="'+name+(team?', no time':'')+'" data-heathersel="'+id+'" aria-pressed="'+(picked&&id===1)+'"><span class="mlp-name">'+name+'</span><b data-tip-dex="282" data-tip-shiny="'+shiny+'"></b><span class="mlp-iv-row"><b>'+iv+'%</b></span><span class="mlp-stars">'+'★'.repeat(stars)+'☆'.repeat(5-stars)+'</span><b class="mlp-price">$100</b></button><button class="mlp-salelock" aria-pressed="'+locked+'"></button></article>';
 function render(){
  const helper=['hpCatchEnabled','hpPotEnabled','hpRevEnabled'].map((id,i)=>{
   let name=Object.keys(stock)[i];
   return '<div class="helper-card"><input checked type="checkbox" id="'+id+'"><header class="helper-head">'+name+'</header><button class="helper-tile sel" title="'+name+' — '+stock[name].toLocaleString('pt-BR')+'x '+(i?'na mochila':'bola padrão')+'"></button></div>';
  }).join('');
  let chain='<input type="checkbox" checked id="hpShinyEnabled"><input id="hpAutoSwapBall" type="checkbox" '+(opts.noSwap?'':'checked')+'><button class="helper-tile" title="Legacy Ball — 0x — bola dos shinies"></button><ol class="hsq-list"><li class="hsq-row" data-hp-swap-row="ultra_ball"><span class="hsq-num">1</span><input type="checkbox" checked></li></ol>';
  let html='<button class="gba-plate" aria-label="'+(opts.name||'TreinadorDemo')+'. Nível '+(opts.level||145)+'"></button>'+(selectedRecovery?'<button class="mt-slot active" title="Gengar · em campo"></button>':'<button class="mt-slot active" title="Aggron · em campo"></button><button class="mt-slot" title="Gengar'+(fainted?' · desmaiado':'')+'">Gengar</button>');
  if(!city)html+='<div class="hunt-dock pl-window"></div><div class="hunt-area-chip">📍 '+(opts.wrong?'Mina de Ferro':route)+'</div><button class="mt-leave">sair</button><button aria-label="Poke Helper. Configura">abrir</button>'+(open==='helper'?helper.replace('</div>',chain+'</div>')+'<button class="helper-close">fechar</button>':'');
  else html+='<section class="anz-pausa">'+route+'<button class="anz-pausa__voltar">retomar</button></section><button aria-label="Mercado Local. Compre">loja</button>'+(opts.fainted?'<button data-heal-team title="Cura do time, de graça">curar</button>':'');
  if(tab){
   html+='<section class="mercado-local"><b id="mercadoLocalTitle">Mercado Local</b><span class="mkt-wallet-cash"><b>'+money(cash)+'</b></span><button class="mercado-local-close">sair npc</button>'+['buy','sell','pokemon'].map(t=>'<button data-localtab="'+t+'" aria-current="'+(t===tab)+'">'+t+'</button>').join('');
   if(tab==='buy')html+=Object.keys(stock).map(n=>'<article class="mlo-card"><h4 class="mlo-card-name">'+n+'</h4><span class="mlo-card-price"><b class="mkt-price">'+money(prices[n])+'</b></span><span class="mlo-card-owned">'+(stock[n]?'<b>'+stock[n]+'</b>':'você não tem nenhuma')+'</span><button class="mlo-buy">'+n+'</button>'+(open===n?'<div class="mlo-qty"><button data-buyqty-set="1000">mil</button><input class="mlo-qty-num" value="'+count+'"><b data-buyqty-total>'+money(count*prices[n])+'</b><button class="mlo-qty-confirm">COMPRAR ×'+count+'</button></div>':'')+'</article>').join('');
   if(tab==='sell')html+='<div class="mlo-sellwrap"><input data-localsearch><button data-localcat="junk" data-active="true">Sobra de caça <span class="mkt-chip-count">'+(opts.partial?3:junk)+'</span></button><div class="mlo-sell-row '+(opts.stone?'is-stone':'is-junk')+'" aria-pressed="'+sel+'"></div>'+(opts.partial?'<button class="mlo-sell-row is-junk" aria-pressed="'+sel+'">'+(sel?'✓ ':'☐ ')+(opts.swap&&sel?'Outro':'Pele')+' ×3 $100</button><button class="mlo-sell-row is-junk" aria-pressed="false" disabled>Preso</button>':'')+'<div class="mlo-sellbar-info"><span><b>'+(Number(sel)*(opts.partial&&!opts.countWrong?2:1))+'</b></span><b class="mkt-price">$500</b></div><div class="mlo-sellbar-all"><b>$500</b></div><button data-localselectall>marcar</button><button id="btnConfirmLocalSell">'+(opts.changed?'Vender por $501':opts.spaced?'VENDER POR $ 500':'Vender por $500')+'</button></div>';
   if(tab==='pokemon')html+='<div class="mlp-bar"><div class="mlp-selcount"><b>'+Number(picked)+'</b></div><div class="mlp-total"><b>$100</b></div><button data-heatheropenconfirm>revisar</button></div>'+mon(2,85,5)+mon(3,70,1)+mon(4,33,4)+mon(5,22,1,'Gardevoir',1)+mon(6,25,1,'Gardevoir',0,true)+mon(7,40,1,'Gardevoir',0,false,true)+mon(8,10,1,'Aron')+(sold?'':mon(1,40,2))+(confirm?'<div>Você vai vender 1 Pokémon. Não dá para desfazer. Você recebe $100 <button>Vender 1</button></div>':'');
   html+='</section>';
  }
  if(opts.poll)html+='<div class="opoll-panel pl-window">Enquete oficial<button class="opoll-later">Responder depois</button><button>Votar</button>'+(opts.selected?'<input type="checkbox" checked>':'')+'</div>';
  game.innerHTML=html;
 }
 game.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const t=b.textContent;ops.push(b.dataset.heathersel||t);
  if(t==='Responder depois')opts.poll=false;
  if(t==='abrir')open='helper';
  if(t==='fechar')open='';
  if(t==='sair')city=true;
  if(t==='loja')tab='buy';
  if(b.dataset.localtab)tab=b.dataset.localtab;
  if(t==='marcar')sel=true;
  if(t==='Vender por $500'||t==='VENDER POR $ 500'){cash+=500;junk=0}
  if(b.dataset.heathersel)picked=true;
  if(t==='revisar')confirm=true;
  if(t==='Vender 1'){sold=true;confirm=false;cash+=100}
  if(b.matches('.mlo-buy'))open=t;
  if(t==='mil')count=1000;
  if(t==='curar'){fainted=false;}
  if(t==='Gengar'&&!fainted){selectedRecovery=true;}
  if(/^COMPRAR ×\d+$/.test(t)&&!opts.lost){cash-=prices[open]*count;stock[open]+=count}
  if(t==='sair npc')tab='';
  if(t==='retomar')city=false;
  render();
 };
 game.addEventListener('input',e=>{
  if(e.target.matches('.mlo-qty-num')){
   count=Number(e.target.value);
   game.querySelector('[data-buyqty-total]').textContent=money(count*prices[open]);
   game.querySelector('.mlo-qty-confirm').textContent='COMPRAR ×'+count;
  }
 });
 render();
 w.recordPending=kind=>{
  w.pending=kind;
  if(!kind||!opts.refresh)return;
  if(kind.startsWith('compra')&&opts.newPrice)prices[open]+=10;
  render();
  const buy=d.querySelector('.mlo-qty-confirm')
  if(buy&&opts.disabled)buy.disabled=true
 };
 if(opts.vitrine){
  const msg=async m=>{
   if(m.type==='huntPrefs')return {ok:true,plan:m.plan||{}};
   if(m.marketReady)return {ok:true,limit:2048};
   if(m.offers){ops.push('cotação '+m.offers[0].price);return {ok:true}}
   if(m.scan){ops.push(m.scan.complete?'completa':'parcial');return {ok:true,count:1,complete:m.scan.complete}}
   return {};
  };
  w.chrome={runtime:{id:'local',onMessage:{addListener(){}},sendMessage:msg}};
  w.eval(fs.readFileSync('gardevoir/mercado.js','utf8'));
  const shop=d.createElement('button');
  shop.setAttribute('aria-label','Mercado Global. Negocie');d.body.appendChild(shop);
  shop.onclick=()=>{
   ops.push('vitrine');
   const root=d.createElement('section');root.className='mercado-global';
   root.innerHTML='<h2 id="mercadoGlobalTitle">Mercado Global</h2><button class="mercado-global-close">Fechar</button><input data-mksearch><div class="mgl-monfilters"><select data-mkshinysel><option value="all">Todos</option><option value="only">Só Shiny</option></select></div><div class="mgg-thead">Menor preço</div><div class="mgg-tbody"><button class="mgg-row" data-mkgroup><span class="mgg-item"><b>Tauros</b></span><span class="mgg-price"><b>$100</b></span></button></div><div class="mgg-tfoot">1 de 1 espécies</div>';
   d.body.appendChild(root);
   root.querySelector('.mercado-global-close').onclick=()=>{ops.push('fechar vitrine');root.remove()};
   root.querySelector('select').oninput=()=>{
    if(opts.vitrine==='atraso')return;
    root.querySelector('.mgg-price b').innerHTML='<img alt="Legacy Coin">1.667';
    root.insertAdjacentHTML('beforeend','<div class="mgg-body is-mon is-single"><div class="mgg-mondetail"><div class="mmd-head"><b class="mmd-name">Tauros ✨</b></div><div class="mmd-buy"><span class="mmd-price"><b class="mkt-price is-coin">1.667</b></span></div></div></div>');
   };
  };
 }
 w.eval(source.replace('mode:\x27closed\x27','mode:\x27open\x27').replace('plan={...plan,...patch};','plan={...plan,...patch};window.recordPending(plan.pending)'));
 const panel=d.querySelector('#gardevoir-assistente').shadowRoot;
 const run=async()=>{panel.querySelector('#toggle').click();await new Promise(ok=>setImmediate(ok));return panel.querySelector('#state').textContent};
 return {dom,ops,stock,run,panel};
}
for(const [name,opts,result] of [
 ['reposição e vendas',{},'Ativo'],['mudança para Super Revive',{level:151},'Ativo'],['venda de Pokémon desativada',{keep:true},'Ativo'],['três estoques zerados',{all:true},'Ativo'],['sem falta',{full:true},'Ativo'],
 ['Gengar na Mina impede qualquer operação',{wrong:true},'Exige Blaziken em campo em Mina de Ferro'],['preço alterado',{bad:true},'Preço ou lote'],['sem saldo',{poor:true},'Saldo insuficiente'],
 ['material protegido impede venda de loot sem travar reposição',{stone:true},'Ativo'],['sem confirmação de compra',{lost:true},'não confirmada'],
 ['simulação',{dry:true},'Somente leitura'],
 ['perfil secundário com reserva em 100',{ultra:100,name:'secundaria'},'Ativo'],
 ['101 bolas sem reposição',{ultra:101,full:true},'Ativo'],
 ['aba duplicada',{locked:true},'Outro ciclo'],
 ['troca desligada',{noSwap:true},'Ligue a troca']
]){
 test(name,async()=>{
  const {ops,stock,dom,run,panel}=setup(opts);
  try{
   if(opts.keep)panel.querySelector('#mons').checked=false; if(opts.dry)panel.querySelector('#dry').checked=true;
   const state=await run();assert.ok(state.includes(result),state+' '+ops);
   const buys=ops.filter(x=>x==='COMPRAR ×1000').length;
   if(opts.stone)assert.ok(!ops.includes('marcar')&&!ops.some(x=>x.startsWith('Vender por')));
   if(opts.wrong)assert.deepEqual(ops,[]);
   if(opts.full||opts.wrong||opts.dry)assert.ok(!ops.includes('sair'));
   if(opts.lost)assert.equal(buys,1);
   else if(result==='Ativo'&&!opts.full){
    assert.equal(buys,opts.all?3:opts.level||opts.ultra===100?2:1);assert.equal(ops.at(-1),'retomar');
    assert.equal(stock[product],1000);assert.deepEqual(ops.filter(x=>/^\d+$/.test(x)),opts.keep?[]:['1']);
    if(opts.ultra===100)assert.equal(stock['Ultra Ball'],1100);if(opts.level)assert.equal(stock['Super Revive'],1000);if(!opts.keep)assert.ok(ops.indexOf('Vender 1')<ops.indexOf('COMPRAR ×1000'));
   }else assert.equal(buys,0);
  }finally{dom.window.close()}
 });
}



test('retoma a caça pausada ao iniciar e segue o farm',async()=>{
 const {ops,dom,run}=setup({paused:true});
 try{
  const state=await run();
  assert.equal(ops[0],'retomar','deveria retomar a sessão pausada antes de agir');
  assert.ok(state.includes('Ativo'),state+' '+ops);
  assert.ok(ops.includes('COMPRAR ×1000'),'deveria repor os suprimentos');
 }finally{dom.window.close()}
});



test('entrega e aceita sem abandonar, desvia para Kanto com Blaziken e retorna com Gengar',async()=>{
 const {dom}=setup({full:true});
 const w=dom.window,d=w.document;
 try{
  d.querySelector('#gardevoir-assistente').remove();
  let now=1000;
  w.Date.now=()=>now;
  w.eval(source.replace('el(\'toggle\').onclick=',"window.missions=contracts; account=trainerName(); running=true; plan.since=1000; el('toggle').onclick="));
  const slot=d.querySelector('.mt-slot');
  slot.setAttribute('aria-label','Gengar');
  slot.insertAdjacentHTML('afterend','<button class="mt-slot" aria-label="Blaziken"></button><button class="hunt-contracts">Contratos</button>');
  const add=html=>d.body.insertAdjacentHTML('beforeend',html);
  const moves=[];
  let ready=true;
  const normal='<div class="contract-card">Caçada: Normal de Kanto<button class="contract-abandon">Abandonar</button></div>';
  const fairy='<div class="contract-card">Caçada: Fada de Hoenn<button class="contract-abandon">Abandonar</button></div>';
  d.querySelector('#game').onclick=null;
  d.addEventListener('click',e=>{
   const b=e.target;
   if(b.matches('.contract-abandon'))moves.push('abandonou');
   if(b.matches('.hunt-contracts'))add('<section class="pl-window"><button class="tasks-close"></button>'+normal+(ready?'<div class="contract-card">Paga 100 XP<button class="contract-claim">📜 Entregar</button></div>':fairy)+'</section>');
   if(b.matches('.contract-claim')){
    moves.push('entregou');b.parentElement.outerHTML='<div id="offer"> 1 vaga livre <details class="task-route-group"><summary><span class="task-route-name">Fada de Hoenn</span></summary><button class="tier-step avail">Etapa 1 150 abates +112.100 XP Aceitar</button></details></div>';
   }
   if(b.matches('.tier-step')){ready=false;moves.push('aceitou');d.querySelector('#offer').outerHTML=fairy}
   if(b.matches('.tasks-close'))b.parentElement.remove();
   if(b.matches('.hunt-area-chip'))add('<aside><input class="hunt-search"></aside>');
   if(b.matches('.hunt-card')){
    b.classList.add('selected');
    b.parentElement.insertAdjacentHTML('beforeend','<section><button class="hunt-side-close"></button>Tauros Gardevoir<button class="cm-card is-on">AUTOMÁTICO</button><button class="start-hunt">▶ CAÇAR AQUI</button></section>');
   }
   if(b.matches('.start-hunt')){
    const name=d.querySelector('.hunt-search').value;
    d.querySelector('.hunt-area-chip').textContent=name;moves.push(name);b.closest('aside').remove();
   }
   if(b.matches('.mt-slot')){
    d.querySelector('.mt-slot.active').classList.remove('active');b.classList.add('active');
    const n=b.getAttribute('aria-label')||b.title;b.title=n+' · em campo';moves.push(n);
    if(n==='Blaziken'){slot.removeAttribute('aria-label');slot.title='Gengar'}
   }
  });
  d.addEventListener('input',e=>{
   const r=e.target.value;
   e.target.insertAdjacentHTML('afterend','<div class="hunt-card" aria-label="'+r+' em '+(r===route?'Hoenn — nível recomendado 176,':'Kanto — nível recomendado 75,')+'"></div>');
  });
  await w.missions();now+=45*60000;await w.missions();now+=15*60000;await w.missions();
  assert.deepEqual(moves,['entregou','aceitou','Fazenda de Kanto','Blaziken',route,'Gengar']);
 }finally{w.close()}
});
test('recusa substituição de item mesmo com o mesmo total',async()=>{
 const {dom,run,ops}=setup({partial:true,swap:true});
 try{await run();assert.ok(!ops.some(x=>/^vender por/i.test(x)))}finally{dom.window.close()}
});
test('nível 151 com rastreador aberto e 240.000 gold repõe apenas a cura',async()=>{
 const {dom,run,ops,stock}=setup({level:151,real:true,ultra:1844});
 try{
  dom.window.document.body.insertAdjacentHTML('beforeend','<div class="rl-dock pl-window">Rastreador Shiny Mudkip</div>');
  assert.match(await run(),/Ativo/);
  assert.equal(ops.filter(x=>x==='COMPRAR ×1000').length,1);
  assert.equal(stock[product],1000);
  assert.equal(stock['Super Revive'],934);
  assert.equal(stock['Ultra Ball'],1844);
  assert.equal(ops.at(-1),'retomar');
 }finally{dom.window.close()}
});
for(const changed of [false,true])test(changed?'recusa preço divergente e preserva cura':'aceita espaço depois da moeda e vende uma só vez',async()=>{
 const {dom,run,ops}=setup({spaced:true,changed,keep:true});
 try{
  assert.match(await run(),/Ativo/);
  assert.equal(ops.filter(x=>/^vender por/i.test(x)).length,changed?0:1);
  assert.equal(ops.filter(x=>x==='COMPRAR ×1000').length,1);
 }finally{dom.window.close()}
});
for(const countWrong of [false,true])test(countWrong?'não aceita contagem menor que as linhas marcadas':'vende só as duas linhas marcadas das três visíveis',async()=>{
 const {dom,run,ops}=setup({partial:true,countWrong});
 try{
  assert.match(await run(),/Ativo/);
  assert.equal(ops.filter(x=>x==='Vender por $500').length,countWrong?0:1);
  assert.equal(ops.at(-1),'retomar');
 }finally{dom.window.close()}
});
for(const selected of [false,true])test(selected?'não fecha enquete em edição':'adia a enquete oficial sem voto e libera a leitura',async()=>{
 const {dom,run,ops}=setup({full:true,poll:true,selected});
 try{
  const s=await run()
  assert.equal(ops.includes('Responder depois'),!selected)
  assert.ok(!ops.includes('Votar'))
  assert.equal(ops.includes('abrir'),!selected)
  assert.match(s,selected?/Aguardando/:/Ativo/)
 }finally{dom.window.close()}
})
test('duas ocorrências do mesmo nome continuam ambíguas e títulos contraditórios são rejeitados',()=>{
 const {dom}=setup({full:true})
 const d=dom.window.document
 try{
  d.querySelector('#gardevoir-assistente').remove()
  dom.window.eval(source.replace('function chooseRoute(cards,now){','window.slots=teamSlots; function chooseRoute(cards,now){'))
  d.body.insertAdjacentHTML('beforeend','<button class="mt-slot" title="Gengar"></button><button class="mt-slot" aria-label="Gengar" title="Pikachu"></button>')
  assert.equal(dom.window.slots('Gengar').length,2)
  assert.equal(dom.window.slots('Pikachu').length,0)
 }finally{dom.window.close()}
})
for(const [label,params,expected] of [
 ['mercado recria botões enquanto a extensão salva a intenção',{},1],
 ['a alteração do preço entre análise e clique cancela a compra',{newPrice:true},0],
 ['botão desabilitado sem envio não cria cobrança pendente',{disabled:true},0],
 ['compra sem confirmação persiste como pendente e não repete',{lost:true},1]
]){
 test(label,async()=>{
  const {ops,run,dom,stock}=setup({refresh:true,...params})
  try{
   const status=await run()
   assert.equal(ops.filter(t=>t==='COMPRAR ×1000').length,expected)
   assert.equal(ops.filter(t=>t==='Vender por $500').length,1)
   assert.equal(ops.filter(t=>t==='Vender 1').length,1)
   assert.equal(dom.window.pending,params.lost?'compra de Hiper Poção':null)
   if(expected&&!params.lost){assert.match(status,/Ativo/);assert.equal(stock[product],1000);assert.equal(ops.at(-1),'retomar')}
  }finally{dom.window.close()}
 })
}

for(const vitrine of ['ok','atraso']){
 test('ciclo integral com reposição e consulta de preços · '+vitrine,async()=>{
  const {dom,run,ops,stock}=setup({vitrine});
  try{
   assert.match(await run(),/Ativo/);
   assert.equal(stock[product],1000);
   assert.equal(ops.filter(op=>op==='COMPRAR ×1000').length,1);
   const expected=vitrine==='ok'?['vitrine','cotação 1667','fechar vitrine','completa','retomar']:['vitrine','fechar vitrine','parcial','retomar'];
   assert.deepEqual(ops.slice(ops.indexOf('sair npc')+1),expected);
  }finally{dom.window.close()}
 });
}

test('time desmaiado na cidade recupera o líder e repõe o revive em lote menor sem repetir a compra',async()=>{
 const {dom,run,ops,stock}=setup({paused:true,fainted:true,level:151});
 try{
  assert.match(await run(),/Ativo/);
  assert.equal(stock['Super Revive'],500);
  assert.equal(stock['Hiper Poção'],1000);
  assert.equal(ops.filter(x=>x==='COMPRAR ×500').length,1);
  assert.ok(ops.indexOf('curar')<ops.indexOf('retomar'));
  assert.ok(ops.indexOf('COMPRAR ×500')<ops.indexOf('retomar'));
 }finally{dom.window.close()}
});
