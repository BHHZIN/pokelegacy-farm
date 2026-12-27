const test=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const source=require('node:fs').readFileSync('gardevoir/gardevoir.user.js','utf8');
function sim(t){
 const w=new JSDOM('<body><button class="gba-plate" aria-label="Ana. Nível 152"></button></body>',{url:'https://pokelegacyonline.com.br/jogar',runScripts:'outside-only'}).window;
 t.after(()=>w.close());
 w.setInterval=()=>1;w.HTMLElement.prototype.getClientRects=function(){return [1]};
 w.eval(source.replace('if(storage)arm();',`
 window.choose=({here=1,elapsed=601,rates=[],history=[],available=[0,1,2,3,4,5,6,7],goals=0,mask=0,overrides={},flags={}}={})=>{
  const now=100000000;
  account='Ana';route=routes[here];plan={since:now-600000,home:route.name,...flags};
  const vector=a=>routes.map((r,i)=>a[i]??null);
  control={id:'a',mode:'economy',routes:true,daily:false,contracts:true,huntMask:mask,weights:[70,20,10]};
  lastSync=Date.now();changed=false;
  const rank={account,route:here,at:now,scores:vector([]),bonus:10,emergency:{loss:true,rates:vector(rates),minutes:routes.map(()=>6)},economy:{start:now-1000000,gold:-2000,level:152,elapsed,rates:vector(rates),history:vector(history)},...overrides};
  const d=strategyChoice(rank,goals,now,available.map(n=>routes[n]));
  return d&&{target:indexOf(d.target),kind:d.kind};
 };`));
 return w.choose;
}
test('Economia espera 600 segundos mesmo com prejuízo e missões',t=>{
 const choose=sim(t);
 assert.equal(choose({rates:[null,null,30000],elapsed:599,mask:64}).target,1);
 assert.equal(choose({overrides:{economy:null}}).target,1);
 assert.equal(choose({overrides:{account:'Outro'}}),null);
});
test('começa com a melhor perspectiva e exclui rota sem equipe, bloqueada ou acima do nível sem resultado',t=>{
 const choose=sim(t),rates=[null,-5000],history=[null,null,19000,51000,22000];
 assert.equal(choose({rates,history}).target,3);
 assert.equal(choose({rates,history,available:[1,2,4]}).target,4);
 assert.equal(choose({rates,history,flags:{skipUntil:{3:101000000}}}).target,4);
 assert.equal(choose({rates,available:[0,1]}).target,1);
});
test('compara o resultado de três testes, continua se todos perderem e evita trocar por empate',t=>{
 const choose=sim(t);
 assert.equal(choose({rates:[null,-5000,70000,12000]}).target,2);
 assert.equal(choose({rates:[null,-5000,-30000,-4000]}).kind,'benchmark');
 assert.equal(choose({rates:[null,-5000,-30000,-4000],available:[1,2,3]}).target,3);
 assert.equal(choose({rates:[null,9000,9000,1200]}).target,1);
});
test('mantém janelas para diárias e depois retorna à melhor rota',t=>{
 const choose=sim(t),rates=[null,12000,50000,20000];
 assert.equal(choose({rates,mask:128}).target,7);
 assert.equal(choose({rates,mask:130}).target,7);
 assert.equal(choose({rates,mask:128,flags:{dailyTripAt:99999999}}).target,2);
});
