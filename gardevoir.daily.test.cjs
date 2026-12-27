const test=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const source=require('node:fs').readFileSync('gardevoir/gardevoir.user.js','utf8');
function setup(t,opts={}){
 const w=new JSDOM('<body><button class="gba-plate" aria-label="Ana. Nível 152"></button><div class="hunt-area-chip">Santuário Feérico</div><button class="mt-leave"></button><button class="mt-slot active" title="Gengar · em campo"></button><button class="hudbar-group-btn" id="you"><span>2</span><span class="hudbar-group-label">Você</span></button></body>',{url:'https://pokelegacyonline.com.br/jogar',runScripts:'outside-only'}).window;
 t.after(()=>w.close());
 const d=w.document,actions=[],posted=[];
 let now=Date.UTC(2026,11,27,16,0);
 w.Date.now=()=>now;
 w.setInterval=()=>1;
 w.setTimeout=(fn,ms)=>{now+=ms;queueMicrotask(fn)};
 w.HTMLElement.prototype.getClientRects=function(){return this.isConnected&&!this.closest('[hidden]')?[1]:[]};
 const config={kill:'watch',capture:'watch',day:'27/12/2026',...opts.config};
 w.settings={profile:'p',id:'1',mode:'shiny',weights:[50,35,15],shiny:null,contracts:false,daily:false,cash:false,emergency:true,routes:true,dailyMask:0,gengar:'off',huntDaily:config};
 let pending=opts.attempts||{};
 w.chrome={runtime:{id:'test',onMessage:{addListener(){}},sendMessage:async m=>{
  if(m.sync)return {ok:true,control:w.settings};
  if(m.huntDaily||m.daily){posted.push(structuredClone(m));return {ok:true}}
  if(m.type==='huntPrefs'&&m.plan){
   if(opts.storageFailure)throw Error('ocupado');
   pending=structuredClone(m.plan.dailyAttempts);
   actions.push('persistir');
   return {ok:true,plan:m.plan};
  }
  return {ok:true};
 }}};
 w.eval(source.replace('if(storage)arm();',`
  running=true;
  account='Ana';
  plan={enabled:true,dailyAttempts:window.attempts};
  window.api={dailyMask,readPass,readHuntDaily,syncControl,choose:(i,minutes,last='',onTrip=false)=>{
   const now=Date.now();route=routes[i];plan={home:routes[0].name,dailyTrip:onTrip,lastHunt:last,dailyTripAt:now-minutes*60000};
   const choice=huntChoice({mode:'shiny',routes:true,huntMask:192,shinyBase:0},routes,now,minutes*60000,routes[0]);
   return [choice.target.name,choice.home.name].join('|');
  },setAttempts:x=>plan.dailyAttempts=x};
 `));
 w.api.setAttempts(pending);
 const add=html=>d.body.insertAdjacentHTML('beforeend',html);
 function objective(id){
  const kill=id==='abate',place=kill?'Encosta Vulcânica':'Santuário Feérico';
  if(opts.hoje){
   const location=kill?'Dojo de Hoenn':'Núcleo Metálico';
   const region=kill?'Hoenn':'Johto';
   return '<b class="mdia__goal-name">'+(kill?'Derrote 800 Meditite':'Capture 1 Scizor')+'</b><span class="mdia__goal-state">EM ANDAMENTO</span><span class="mdia__tag--dif">Difícil</span><b class="mdia__goal-num">'+(kill?'0/800':'0/1')+'</b><li class="mdia__route"><span class="mdia__route-name"><b>'+location+'</b><small>'+region+'</small></span></li>';
  }
  const region=kill?'Kanto':opts.region||'Hoenn';
  return '<b class="mdia__goal-name">'+(kill?'Derrotar 10 Magmar':'Capturar 1 Gardevoir')+'</b><span class="mdia__goal-state">'+(opts.done?'Concluída!':'Em andamento')+'</span><b class="mdia__goal-num">'+(kill?'3/10':'0/1')+'</b><div class="mdia__swap"><button data-missao-trocar-pedir>Trocar · $1.000</button></div><li class="mdia__route"><span class="mdia__route-name"><b>'+place+'</b><small>'+region+'</small></span></li><button id="claim">Resgatar prêmio</button>';
 }
 function picks(id){
  return '<div class="mdia__pick is-active" data-missao-opcao="'+id+':facil"><b class="mdia__pick-name">Fácil</b><p class="mdia__card-goal"><b>100</b></p><div class="mdia__pick-action"><button id="choose" data-missao-confirmar="'+id+':facil" aria-label="Escolher Fácil na Missão de Abate">Escolher</button></div></div>';
 }
 function render(){
  add('<section class="mdia" aria-labelledby="missaoDiariaTitle"><header class="mdia__head"><h2 id="missaoDiariaTitle">Missão Diária</h2><button id="close" class="mdia__close" aria-label="Fechar"></button></header>'+
   (opts.stale?'<p class="mdia__note" data-morph-key="stale">Sem conexão</p>':'')+
   ['abate','captura'].map(id=>'<button id="'+id+'" data-missao-aba="'+id+'" aria-selected="'+(id==='abate')+'">'+id+'</button><section data-missao-painel="'+id+'" class="mdia__panel '+(opts.unselected?'':'is-chosen')+'" '+(id==='captura'?'hidden':'')+'>'+(opts.unselected?picks(id):objective(id))+'</section>').join('')+'</section>');
 }
 d.addEventListener('click',e=>{
  const b=e.target;actions.push(b.id);
  if(b.id==='you')add('<button id="open" aria-label="Missão Diária. Desafio"></button>');
  if(b.id==='open'){b.remove();render()}
  if(b.dataset.missaoAba){
   d.querySelectorAll('[data-missao-aba]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));
   d.querySelectorAll('.mdia__panel').forEach(p=>p.hidden=p.dataset.missaoPainel!==b.dataset.missaoAba);
  }
  if(b.id==='choose'){
   const card=b.closest('.mdia__pick');
   card.classList.add('is-confirming');
   card.querySelector('.mdia__pick-action').innerHTML='<div class="mdia__confirm"><p class="mdia__confirm-text">Não dá pra trocar até a meia-noite.</p>'+(opts.paid?'Custo $150':'')+'<button id="confirm" data-missao-escolher="abate:facil">Confirmar</button></div>';
   if(opts.paused)w.settings={...w.settings,id:'2',huntDaily:{kill:'off',capture:'off'}};
  }
  if(b.id==='confirm'&&!opts.lost){
   const p=b.closest('.mdia__panel');
   p.classList.add('is-chosen');p.innerHTML=objective('abate');
  }
  if(b.id==='close')b.closest('section').remove();
 });
 return {w,d,actions,posted,api:w.api,advance:ms=>now+=ms,attempts:()=>pending};
}
test('Passe combina tipo, região e espécie de suporte sem interpretar pagamentos',t=>{
 const {api:{dailyMask}}=setup(t);
 assert.equal(dailyMask('Derrote 200 Pokémon do tipo Aço'),8);
 assert.equal(dailyMask('Derrote 200 Pokémon do tipo Fogo em Hoenn'),0);
 assert.equal(dailyMask('Capture 1 Magmar'),4);
 assert.equal(dailyMask('Derrotar 1 Gastly'),16);
 assert.equal(dailyMask('Derrotar 300 Pokémon do tipo Fantasma em Kanto'),16);
 assert.equal(dailyMask('Capturar Gardevoir em Johto'),0);
 assert.equal(dailyMask('Comprar bola para capturar Tauros'),0);
 assert.equal(dailyMask('Derrote 200 Pokémon do tipo Lutador.'),32);
 assert.equal(dailyMask('Use 75 Super Ball.'),0);
 assert.equal(dailyMask('Use 50 Ultra Balls'),0);
 assert.equal(dailyMask('Derrote 600 Pokémon'),0);
});
test('Missão Diária lê objetivos já escolhidos e ignora trocas, resgates e rota homônima',async t=>{
 const {api,actions,posted}=setup(t,{region:'Johto'});
 await api.syncControl();
 assert.equal(await api.readHuntDaily(),true);
 assert.deepEqual(actions,['you','open','captura','close']);
 assert.deepEqual(posted[0].huntDaily.map(x=>[x.kind,x.mask,x.progress]),[['kill',4,'3/10'],['capture',0,'0/1']]);
});
test('sem autorização, com dificuldade do dia anterior ou modo acompanhar não escolhe',async t=>{
 for(const config of [{kill:'off',capture:'off'},{kill:'watch',capture:'off'},{kill:'easy',capture:'off',day:'26/12/2026'}]){
  const {api,actions}=setup(t,{config,unselected:true});await api.syncControl();await api.readHuntDaily();
  assert.ok(!actions.includes('choose')&&!actions.includes('confirm'));
  if(config.kill==='off')assert.deepEqual(actions,[]);
 }
});
test('só confirma opção configurada e gratuita depois da gravação por objetivo',async t=>{
 const {api,actions,posted,attempts}=setup(t,{unselected:true,config:{kill:'easy',capture:'off'}});
 await api.syncControl();await api.readHuntDaily();
 assert.deepEqual(actions,['you','open','choose','persistir','confirm','close']);
 assert.equal(attempts().abate,'27/12/2026');
 assert.equal(posted[0].huntDaily[0].mask,4);
});
test('se o preço muda, pausa, perde conexão ou não grava, não confirma',async t=>{
 for(const flag of ['paid','paused','stale','storageFailure']){
  const {api,actions}=setup(t,{[flag]:true,unselected:true,config:{kill:'easy',capture:'off'}});
  await api.syncControl();await api.readHuntDaily();
  assert.ok(!actions.includes('confirm'),flag);
  assert.equal(actions.at(-1),'close');
 }
});
test('sem resposta à confirmação a extensão nunca envia uma segunda vez',async t=>{
 const {api,actions,advance}=setup(t,{unselected:true,lost:true,config:{kill:'easy',capture:'off'}});
 await api.syncControl();await api.readHuntDaily();
 advance(350000);await api.syncControl();await api.readHuntDaily();
 assert.equal(actions.filter(x=>x==='confirm').length,1);
});
test('objetivos concluídos ficam sem destino e sem resgate',async t=>{
 const {api,posted,actions}=setup(t,{done:true});await api.syncControl();await api.readHuntDaily();
 assert.ok(posted[0].huntDaily.every(x=>x.done&&!x.mask));
 assert.ok(!actions.includes('claim'));
});
test('Passe usa a barra oficial e não mistura dicas, data do título e missões concluídas',async t=>{
 const {w,d,api,posted}=setup(t);
 w.settings={...w.settings,daily:true};
 d.body.insertAdjacentHTML('beforeend','<button aria-label="Passe. Teste" id="pass"></button>');
 d.getElementById('pass').onclick=()=>d.body.insertAdjacentHTML('beforeend',`
  <section class="legacy-pass-window">
   <header class="lp-header"><button aria-label="Fechar" id="close"></button></header>
   <button data-pass-action="tab" data-value="missions" aria-pressed="true">MISSÕES</button>
   <button data-pass-action="group" data-value="daily" aria-pressed="true">DIÁRIAS</button>
   <div class="lp-mission-grid">
    <article class="lp-mission is-active"><div class="lp-mission-copy"><h4>24/12</h4>
     <p>Derrote 200 Pokémon do tipo Fogo</p><p class="lp-mission-hint">Esta dica não inclui um objetivo.</p></div>
     <div class="lp-bar lp-bar--mission" role="progressbar" aria-label="16 / 200"><span>16 / 200</span></div></article>
    <article class="lp-mission is-complete"><div class="lp-mission-copy"><h4>Normal</h4><p>Capture 1 Tauros</p></div>
     <div class="lp-bar lp-bar--mission" role="progressbar" aria-label="1 / 1"></div></article>
   </div>
   <article class="lp-mission is-active"><div class="lp-mission-copy"><h4>Semanal</h4><p>Capture 100 Gengar</p></div></article>
  </section>`);
 assert.equal(await api.syncControl(),undefined);
 assert.equal(await api.readPass(),true);
 assert.deepEqual(posted[0].daily.map(r=>[r.mask,r.progress,r.done]),[[4,'16 / 200',false],[0,'1 / 1',true]]);
});

test('as duas vagas livres informam quantidades sem enviar escolha',async t=>{
 const {api,posted,actions}=setup(t,{unselected:true})
 await api.syncControl()
 assert.equal(await api.readHuntDaily(),true)
 assert.deepEqual(posted[0].huntDaily.map(x=>x.options.easy.amount),[100,100])
 assert.deepEqual(actions,['you','open','captura','close'])
})

test('lê EM ANDAMENTO em maiúsculas e alterna as duas diárias com a base Gardevoir',async t=>{
 const {api,posted}=setup(t,{hoje:true});
 await api.syncControl();
 assert.equal(await api.readHuntDaily(),true);
 assert.deepEqual(posted[0].huntDaily.map(x=>[x.mask,x.progress,x.done]),[[64,'0/800',false],[128,'0/1',false]]);
 assert.equal(api.choose(3,7),'Dojo de Hoenn|Santuário Feérico');
 assert.equal(api.choose(6,15,'Dojo de Hoenn',true),'Santuário Feérico|Santuário Feérico');
 assert.equal(api.choose(0,30,'Dojo de Hoenn'),'Núcleo Metálico|Santuário Feérico');
});
