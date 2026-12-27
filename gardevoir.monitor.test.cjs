// Testes sem navegador, conta ou rede. Execute node --test gardevoir.monitor.test.cjs
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const file=n=>fs.readFileSync(path.join(__dirname,'gardevoir',n),'utf8').replace(/^\uFEFF/,'');
const url='https://pokelegacyonline.com.br/jogar';
const sender={id:'teste',frameId:0,url,tab:{id:24}};
const dashboard=`ANALISADOR
▾ ✓ ⟳ SESSÃO
00:09:53
PRÓXIMO NÍVEL
01:48:27
XP TOTAL 1,2M XP/H 7,8M
Por hora Total
Loot recolhido $311k/h
Cura e revive -$71k/h
Loot líquido i $239k/h
Investido em captura i -$39k/h
Saldo da caçada $199k/h
Ver extrato completo ›
⚔ 75
◓ 0
⚡ 24%`;
const expanded=`ANALISADOR
SESSÃO 00:05:00
PRÓXIMO NÍVEL 00:04:55
XP TOTAL 623k XP/H 7,4M
⚔ 36 ◓ 0 ⚡ 24%
Por hora 7,4M XP/h ▾
XP/h 7.475.615 Loot/h $412.134
Cura e revive/h -$69.557
Loot líquido/h $342.577
Captura/h -$37.776
Saldo da caçada/h $304.800
Sessão $28.565 ▾
Pokémon derrotados 36 Pokémon capturados 0
XP ganha 623.348
Loot recolhido $34.365
Cura e revive -$5.800
Loot líquido i $28.565
Investido em captura i -$3.150
Saldo da caçada $25.415
Capturas 0 ▸
Cura e revive -$5.800 ▾
Hiper Poção x60 -$3.300
Revive x10 -$2.500
Captura -$3.150 ▾
Ultra Ball x35 -$3.150 Legacy Ball x1 $0
Loot recolhido $34.365 ▾
Mind Crystal x105 $26.250
Heart Stone x2 $5.000
Histórico da rota ▸`;
function fakeNode(innerText='',aria='',title='',show=true){
  return Object.freeze({innerText,title,getAttribute:key=>key==='aria-label'?aria:null,getClientRects:()=>show?[{}]:[]});
}
function reader(extra={},href=url){
  const nodes={
    '.gba-plate':[fakeNode('treinador_1\nNV.\n145','treinador_1. Seu perfil. Nível 145 · qualquer outro texto')],
    '.hunt-area-chip':[fakeNode('📍\nSantuário Feérico')],
    '.mt-slot.active':[fakeNode('','Gengar','Gengar · em campo')],
    '.mt-leave':[fakeNode('🏠')],
    '.hunt-dock':[fakeNode(dashboard)],
    '#boostStrip':[fakeNode('EXP 1,25x · 25d 20h Shiny 2,00x · 25d 20h Loot 1,20x · 25d 20h 2,00x EXP GLOBAL 17:45:23 2,00x Shiny GLOBAL 18:12:43 Loot 80%')],
    'button[aria-label^="Tem bônus ligado"]':[fakeNode('','Tem bônus ligado, e não é um só!. Loot em dobro: 2h 26m · Captura de shiny em dobro: 20h 32m')],
    ...extra,
  };
  const seen=[];
  let tick,mutation,now=0,active=false;
  const events=new Map();
  const addEventListener=(name,handler)=>events.set(name,handler);
  const window={addEventListener};window.top=window;
  const targets=[];
  class MutationObserver {
    constructor(cb){mutation=cb}
    observe(el){targets.push(el)}
    disconnect(){targets.length=0}
  }
  const chrome={runtime:{id:'teste',sendMessage:async m=>{seen.push(structuredClone(m.sample))},onMessage:{addListener(){}}}};
  const document={addEventListener,hidden:true,querySelectorAll(s){return nodes[s]||[]},get cookie(){throw Error('Acesso a cookies')},get body(){throw Error('Acesso amplo ao DOM')}};
  vm.runInNewContext(file('leitor.js'),{
    window,document,chrome,location:new URL(href),getComputedStyle:()=>({visibility:'visible'}),MutationObserver,Date:{now:()=>now},
    setInterval(fn,ms){assert.equal(ms,10000);assert.ok(!active);tick=fn;active=true;return 1},clearInterval(){active=false}
  });
  return {seen,last:seen[0],nodes,targets,mutation,advance(ms){now+=ms},event(name){events.get(name)()},tick(){now+=10000;if(active)tick()}};
}
function worker(code='A0C1D2EF',opts={}){
  const calls=[],state=opts.state||{code};
  let handle;
  let now=opts.now||0;
  const chrome={windows:opts.windows,storage:{local:{
    async get(k){return {[k]:state[k]}},async set(data){Object.assign(state,data)},
    async setAccessLevel(o){state.access=o.accessLevel},
  }},action:{onClicked:{addListener(fn){state.open=fn}}},runtime:{openOptionsPage(){state.opened=true},id:'teste',onMessage:{addListener(fn){handle=fn}}}};
  vm.runInNewContext(file('ponte.js'),{chrome,URL,AbortSignal,Date:{now:()=>now},fetch:async (u,q)=>{
    calls.push({u,q});
    if(opts.fail)throw Error('sem app');
    return {ok:!opts.code,status:opts.code||200,json:async()=>opts.response||{ok:true}};
  }});
  const receive=(sample,s=sender)=>new Promise(resolve=>{
    if(!handle({type:'sample',sample},s,resolve))resolve(false);
  });
  return {calls,state,receive,exchange:(args,s=sender)=>new Promise(res=>{if(!handle({type:'strategy',...args},s,res))res(false)}),transition:(restore,s=sender)=>new Promise(res=>{if(!handle({type:'transition',restore},s,res))res(false)}),prefs:(key,plan,s=sender)=>new Promise(res=>{if(!handle({type:'huntPrefs',key,plan},s,res))res(false)}),advance(ms){now+=ms}};
}
test('preferências isoladas por treinador sem acesso ao código da ponte',async()=>{
 const w=worker();
 assert.equal(await w.prefs('code'),false);
 assert.equal(await w.prefs('hunt:A',{}, {...sender,frameId:2}),false);
 assert.equal((await w.prefs('hunt:A',{code:'x'})).ok,false);
 await w.prefs('hunt:A',{enabled:true,route:'Mina de Ferro'});
 assert.equal((await w.prefs('hunt:A')).plan.enabled,true);
 assert.equal((await w.prefs('hunt:B')).plan.enabled,undefined);
 assert.equal(w.state.access,'TRUSTED_CONTEXTS');
 assert.equal(w.calls.length,0);
});
test('MV3 com leitor isolado e controle opcional',()=>{
  const manifest=JSON.parse(file('manifest.json'));
  assert.equal(manifest.version,'3.8.1');
  assert.equal(manifest.options_page,'painel.html');
  assert.equal(manifest.action.default_popup,undefined);
  const w=worker();w.state.open();assert.equal(w.state.opened,true);
  assert.deepEqual(manifest.content_scripts[0].js,['leitor.js','mercado.js','gardevoir.user.js']);
  assert.deepEqual(manifest.permissions,['storage']);
  assert.deepEqual(manifest.host_permissions,['http://127.0.0.1/*']);
  assert.match(manifest.content_security_policy.extension_pages,/connect-src http:\/\/127\.0\.0\.1:34761$/);
  assert.doesNotMatch(file('leitor.js'),/\.click\(|\.dispatchEvent\(|localStorage|fetch\(|innerHTML|\.focus\(|defineProperty|visibilityState\s*=|document\.hidden\s*=/);
});
test('HUD compacto transmite taxas mas não inventa totais',()=>{
  const {last}=reader();
  assert.deepEqual(last,{
    account:'treinador_1',route:'Santuário Feérico',pokemon:'Gengar',level:145,
    active:true,seconds:593,kills:75,caught:0,xp:null,goldRate:199000,xpRate:7800000,
    balance:null,loot:null,care:null,capture:null,ultra:null,hyper:null,revive:null,legacy:null,
    bonuses:'2,00x EXP GLOBAL · 2,00x Shiny GLOBAL · EXP 1,25x · Loot 1,20x · Loot evento 2x · Shiny 2,00x · Shiny evento 2x'
  });
});
test('extrato expandido prefere totais exatos, sem juntar histórico',()=>{
  const {last}=reader({'.hunt-dock':[fakeNode(expanded)]});
  assert.deepEqual(last,{...reader().last,seconds:300,kills:36,caught:0,xp:623348,goldRate:304800,xpRate:7475615,balance:25415,loot:34365,care:5800,capture:3150,ultra:35,hyper:60,revive:10,legacy:1});
});
test('Mina, agrupamento de milhares e taxa negativa',()=>{
  const {last}=reader({'.hunt-dock':[fakeNode(dashboard.replace('⚔ 75','⚔ 9.390').replace('$199k/h','−$12,4k/h'))],
   '.hunt-area-chip':[fakeNode('📍 Mina de Ferro')],'.mt-slot.active':[fakeNode('','','Blaziken · em campo')]});
  assert.equal(last.kills,9390);assert.equal(last.goldRate,-12400);assert.equal(last.balance,null);
  assert.equal(last.route,'Mina de Ferro');assert.equal(last.pokemon,'Blaziken');
});
test('a pausa não inventa tempo por minutos da cidade',()=>{
  const {nodes,seen,tick}=reader();
  nodes['.anz-pausa']=[fakeNode('⏸ SESSÃO PAUSADA\nSantuário Feérico\n23 min\n1 níveis\n5 capturas\n100 abates')];
  tick();assert.equal(seen[1].active,false);assert.equal(seen[1].route,'Santuário Feérico');assert.equal(seen[1].seconds,0);
});
test('não confunde Revive com Super Revive nem usa temporizador errado',()=>{
  const read=text=>reader({'.hunt-dock':[fakeNode(text)]}).last;
  assert.equal(read(expanded.replace('Revive x10','Super Revive x18')).revive,18);
  assert.equal(read(expanded.replace('Revive x10','Super Revive x18 Revive x10')).revive,null);
  assert.equal(read(dashboard.replace('00:09:53','00:71:53')),null);
  assert.equal(read(dashboard.replace('⚔ 75','')),null);
  assert.equal(read(dashboard.replace('◓ 0','◓ 91')),null);
});
test('sem amostra válida fora do jogo ou com controles duplicados/ocultos',()=>{
  assert.equal(reader({},url+'-clone').last,null);
  assert.equal(reader({},'https://exemplo.org/jogar').last,null);
  assert.equal(reader({'.hunt-dock':[fakeNode(dashboard),fakeNode(dashboard)]}).last,null);
  assert.equal(reader({'.hunt-dock':[fakeNode(dashboard,'','',false)]}).last,null);
});
test('pareamento, restrição a localhost e filtro de campos',async()=>{
  const w=worker(),sample=reader().last;
  await w.receive({...sample,chat:'não enviar este texto'});
  assert.equal(w.state.access,'TRUSTED_CONTEXTS');
  const [{u,q}]=w.calls;
  assert.equal(u,'http://127.0.0.1:34761/v1/amostra');
  assert.equal(q.method,'POST');assert.equal(q.credentials,'omit');assert.equal(q.redirect,'error');
  assert.equal(q.headers['X-Diario-Code'],'A0C1D2EF');
  assert.deepEqual(JSON.parse(q.body),sample);assert.equal(w.state.status.ok,true);
});
test('sem conexão externa para código ausente, origem indevida ou amostra inválida',async()=>{
  const w=worker(),unpaired=worker(''),sample=reader().last;
  await unpaired.receive(sample);
  for(const s of [{...sender,frameId:1},{...sender,id:'outra'},{...sender,url:'https://exemplo.org/jogar'}])await w.receive(sample,s);
  await w.receive({...sample,seconds:-1});await w.receive(null);
  assert.equal(unpaired.calls.length,0);assert.equal(w.calls.length,0);
});
test('erro do aplicativo e código recusado não geram confirmação',async()=>{
  for(const opts of [{fail:true},{code:403}]){
    const w=worker(undefined,opts);
    await w.receive(reader().last);assert.equal(w.state.status.ok,false);
  }
});
test('aba inativa reporta abate novo sem depender do relógio do navegador',()=>{
  const r=reader();
  assert.ok(r.targets.includes(r.nodes['.hunt-dock'][0]));
  r.advance(4500);
  r.nodes['.hunt-dock']=[fakeNode(dashboard.replace('⚔ 75','⚔ 76').replace('00:09:53','00:09:57'))];
  r.mutation();
  assert.equal(r.seen.length,2);
  assert.equal(r.seen[1].kills,76);
  assert.equal(r.seen[1].seconds,597);
  for(let i=0;i<200;i++)r.mutation();
  r.advance(4000);r.mutation();
  assert.equal(r.seen.length,2,'mudanças cosméticas não geram novos envios');
  r.tick();assert.equal(r.seen.length,3,'continua o pulso de confirmação');
});
test('relógio atualiza o pulso por mutação mesmo sem callbacks do intervalo',()=>{
  const r=reader();
  for(let i=1;i<=12;i++){
    r.advance(1000);
    r.nodes['.hunt-dock']=[fakeNode(dashboard.replace('00:09:53','00:10:'+String(i).padStart(2,'0')))];
    r.mutation();
  }
  assert.equal(r.seen.length,2);
  assert.equal(r.seen[1].seconds,610);
});
test('suspensão e retorno consultam o HUD sem gerar tempo artificial ou duplicar intervalos',()=>{
  for(const [suspend,resume] of [['freeze','resume'],['pagehide','pageshow']]){
    const r=reader();
    r.event(suspend);
    assert.equal(r.targets.length,0);
    r.advance(95_000);r.tick();assert.equal(r.seen.length,1);
    r.event(resume);r.event('visibilitychange');r.event('pageshow');
    assert.equal(r.seen.length,2);assert.deepEqual(r.seen[0],r.seen[1]);
    r.nodes['.hunt-dock']=[fakeNode(dashboard.replace('⚔ 75','⚔ 76'))];
    r.advance(4000);
    r.event('visibilitychange');assert.equal(r.seen[2].kills,76);
  }
});
function warning(status,now){
  const elements=new Map(['state','connect','disconnect','pair','status'].map(k=>[k,{append(){}}]));
  const context={chrome:{storage:{local:{get:async()=>({})},onChanged:{addListener(){}}}},
    document:{getElementById:k=>elements.get(k)},setInterval(){},status,now};
  return vm.runInNewContext(file('painel.js')+'\nwarning(status,now)',context);
}
test('o popup distingue HUD congelado com pulsos, abates estagnados e falta de comunicação',async()=>{
  const w=worker(),sample=reader().last;
  await w.receive(sample);
  for(let i=0;i<8;i++){
    w.advance(10_000);await w.receive(sample);
    assert.equal(warning(w.state.status,(i+1)*10_000),'');
  }
  const again=worker(undefined,{state:w.state,now:90_000});
  await again.receive(sample);
  assert.match(warning(w.state.status,90_000),/Relógio da caça sem avanço/);
  assert.match(warning(w.state.status,180_000),/Sem comunicação/);
  again.advance(10_000);await again.receive({...sample,seconds:598});
  assert.match(warning(w.state.status,100_000),/Nenhum novo abate/);
  again.advance(10_000);await again.receive({...sample,seconds:609,kills:76});
  assert.equal(warning(w.state.status,110_000),'');
  assert.equal(again.calls.length,3);
  for(const {q} of again.calls)assert.deepEqual(Object.keys(JSON.parse(q.body)).sort(),Object.keys(sample).sort());
});
test('pausa voluntária e reinício de sessão limpam o aviso de estagnação',async()=>{
  const w=worker(),s=reader().last;
  await w.receive(s);w.advance(99_000);await w.receive(s);
  assert.match(warning(w.state.status,99_000),/sem avanço/);
  await w.receive({...s,active:false,seconds:0,kills:0});
  assert.equal(warning(w.state.status,99_000),'');
  w.advance(100_000);await w.receive(s);
  assert.equal(warning(w.state.status,199_000),'');
  w.advance(100_000);await w.receive({...s,seconds:10,kills:1,caught:0});
  assert.equal(warning(w.state.status,299_000),'');
});

test('transições respeitam opção, foco e janela exclusiva do jogo',async()=>{
 const writes=[];
 const win={state:'minimized',tabs:[{id:24}],focused:false};
 const w=worker(undefined,{windows:{get:async()=>win,update:async(id,opt)=>{writes.push(opt.state);win.state=opt.state}}});
 assert.equal((await w.transition(true)).changed,false);
 w.state.transitionTab=24;
 win.tabs.push({id:42});
 assert.equal((await w.transition(true)).changed,false);
 win.tabs.pop();
 assert.equal((await w.transition(true)).changed,true);
 win.focused=true;
 assert.equal((await w.transition(false)).changed,false);
 win.focused=false;
 assert.equal((await w.transition(false)).changed,true);
 assert.deepEqual(writes,['normal','minimized']);
});

test('estratégia usa a ponte pareada e limita o conteúdo da vitrine',async()=>{
 const ranking={at:1000,account:'Ana',route:0,scores:[10,55,40,null],bonus:15};
 const w=worker(undefined,{response:{ok:true,ranking}});
 const query={account:'Ana',route:0,goals:5};
 assert.equal(await w.exchange(query,{...sender,frameId:1}),false);
 assert.equal(await w.exchange({...query,route:8}),null);
 assert.equal(await w.exchange({...query,goals:256}),null);
 assert.equal(w.calls.length,0);
 assert.deepEqual((await w.exchange(query)).ranking,ranking);
 assert.deepEqual(JSON.parse(w.calls[0].q.body),query);
 assert.equal(w.calls[0].u,'http://127.0.0.1:34761/v1/estrategia');
 await w.exchange({account:'Ana',offers:[{species:'Tauros',price:2500,currency:'GOLD',seller:'remover'}]});
 assert.deepEqual(JSON.parse(w.calls[1].q.body),{account:'Ana',offers:[{species:'Tauros',price:2500,currency:'GOLD'}]});
 assert.equal(await worker('').exchange(query),null);
 assert.equal(await worker(undefined,{fail:true}).exchange(query),null);
});

test('atualização local exige clique real e bloqueia operação pendente',async()=>{
 const elements=new Map(['version','reload','reload-status','connect','disconnect','pair','status'].map(k=>[k,{append(){}}]));
 let count=0;
 const state={sales:{account:'Ana'},'hunt:Ana':{pending:'compra'}};
 const chrome={runtime:{getManifest:()=>({version:'3.8.1'}),reload(){count++}},storage:{local:{get:async k=>({[k]:state[k]})},onChanged:{addListener(){}}}};
 vm.runInNewContext(file('painel.js'),{chrome,document:{getElementById:k=>elements.get(k)},setInterval(){}});
 const click=elements.get('reload').onclick;
 await click({isTrusted:true});assert.equal(count,0);
 state['hunt:Ana'].pending=null;
 await click({isTrusted:false});assert.equal(count,0);
 await click({isTrusted:true});assert.equal(count,1);
});
