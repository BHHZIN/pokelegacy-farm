import {describe,it,expect} from 'vitest'
import {appendEntry,balance,boundName,coverage,creditReward,fee,lcRate,liquid,quantity,reconcile,reserve,reviveFor,saveAsset,saveQuote,sessionGain,summarize,upgrade,valuation,valueOf} from './core'
import {createEconomy,LC,localDate,type Consumption,type Quote} from './types'
import {postInterval,postTrade,readEconomy,type Trade} from './forms'
import {newSession,type Profile} from '../model'
import {craftPlan} from './StockView'

const example:Consumption={level:145,minutes:60,ultra:500,hyper:40,revive:3,legacy:2}
const trade=(p:Partial<Trade>):Trade=>({kind:'drop',name:'Cristal',qty:1,amount:0,currency:'gold',feeMode:'net',note:'',date:localDate(),outgoing:false,rare:false,sessionId:'rota',...p})
const quoted=(p:Partial<Quote>):Quote=>({name:'Cristal',price:100,currency:'gold',source:'Mercado Global',comparable:true,volume:4,date:localDate(),floor:null,...p})

describe('Reserva e reposição',()=>{
 it.each([[1,395000],[145,395000],[146,645000],[148,1145000],[150,1645000],[151,1645000],[245,1645000],[246,1945000],[250,3145000],[251,3145000]])('Nível %d reserva %d gold', (level,value)=>expect(reserve(level)).toBe(value))
 it('mantém desconhecido separado de zero e desconta as 100 Ultra de margem',()=>{
   const x=createEconomy()
   expect(coverage(x,145,example).rows[0].time).toBeNull()
   const y=reconcile(x,{stock:{'Ultra Ball':1100,Revive:0}},'Leitura')
   const p=coverage(y,145,example)
   expect(p.rows[0].time).toBe(2)
   expect(p.rows[0].units).toBe(1000)
   expect(p.rows[0].cost).toBe(90000)
   expect(p.rows[1].units).toBeNull()
   expect(p.rows[3].units).toBeNull()
   expect(p.earliest?.time).toBe(0)
   expect(p.partial).toBe(true)
 })
 it('não aproveita estoque nem ritmo de outra faixa',()=>{
   const e=createEconomy(true)
   for(const [level,previous] of [[151,150],[251,250]]){
     const r=coverage(e,level,{...example,level:previous}).rows[2]
     expect(r.compatible).toBe(false)
     expect(r.qty).toBeNull()
     expect(r.rate).toBeNull()
     expect(r.name).toBe(reviveFor(level))
   }
   expect(coverage(e,145,{...example,reviveKind:'misto'}).rows[2].time).toBeNull()
 })
 it('compara consumo e custo da cesta completa',()=>{
   const e=reconcile(createEconomy(),{stock:{'Ultra Ball':0,'Hiper Poção':0,'Super Revive':0}},'Leitura')
   expect(coverage(e,151,{...example,level:151},1).cost).toBe(1645000)
   expect(coverage(e,151,{...example,level:151},4).rows[0].units).toBe(3000)
 })
 it('faz projeção sem base de consumo, preservando os campos incertos',()=>{
   const p=coverage(createEconomy(true),150,{...example,ultra:null,hyper:0})
   expect(p.rows[0].time).toBeNull()
   expect(p.rows[1].time).toBeNull()
   expect(p.partial).toBe(true)
 })
 it('só registra o que mudou na contagem física',()=>{
    const e=createEconomy(true)
    expect(reconcile(e,{stock:{'Ultra Ball':1800}},'teste')).toBe(e)
    const e2=reconcile(e,{stock:{'Ultra Ball':1774}},'teste')
    expect(e2.ledger.at(-1)?.changes).toEqual([{name:'Ultra Ball',qty:-26}])
    expect(balance(e).inventory.get('Ultra Ball')).toBe(1800)
 })
})
describe('Evolução e produção',()=>{
 it('a próxima meta fica restrita ao saldo livre',()=>{
  const e=createEconomy(true)
  const s=summarize(e,150)
  expect(s.free).toBe(555000)
  expect(s.upgradeCost).toBeNull()
  expect(upgrade(e,150,2).minimum).toBe(1200000)
  const e2=reconcile(e,{stock:{'Darkness Stone':34,'Venom Stone':20}},'Recebido')
  expect(upgrade(e2,150,2,[1000,2000]).cost).toBe(1228000)
  expect(upgrade(e2,150,5).funded).toBe(1)
 })
 it('considera oportunidade dos materiais e disponibilidade na bancada',()=>{
  const plan={level:2,energy:3,cost:10000,materials:4000,energyCost:1,requiredLevel:1,market:11000,needed:10}
  expect(craftPlan(plan).state).toBe('buy')
  expect(craftPlan({...plan,market:15000})).toEqual({state:'craft',total:14000,count:3})
  expect(craftPlan({...plan,energy:0}).state).toBe('wait')
  expect(craftPlan({...plan,requiredLevel:4}).state).toBe('locked')
  expect(craftPlan({...plan,market:null}).state).toBe('unknown')
 })
})
describe('Fluxo patrimonial e comparáveis',()=>{
 it('uma sessão revisada aplica o consumo e o loot uma vez e não credita venda fictícia',()=>{
   const e=createEconomy(true)
   const s=newSession({route:'Teste',level:145} as Profile,{...example,verified:true,items:[{name:'Mind Crystal',qty:29}],loot:7250})
   const result=postInterval(e,s)
   expect(balance(result).inventory.get('Ultra Ball')).toBe(1300)
   expect(balance(result).inventory.get('Mind Crystal')).toBe(29)
   expect(balance(result).gold).toBe(2200000)
   expect(postInterval(result,s)).toBe(result)
   expect(()=>postInterval(e,{...s,legacy:null})).toThrow()
   expect(()=>postInterval(e,{...s,ultra:2000})).toThrow()
   expect(balance(e).inventory.get('Ultra Ball')).toBe(1800)
 })
 it('debita as duas pedras e a taxa de despertar de modo indivisível',()=>{
   const recipe=trade({kind:'upgrade',name:'Gengar',amount:1200000,materials:[{name:'Darkness Stone',qty:34},{name:'Venom Stone',qty:34}]})
   const noStones=createEconomy(true)
   expect(()=>postTrade(noStones,recipe)).toThrow()
   expect(noStones.assets.find(x=>x.name==='Gengar')?.pokemon?.stage).toBe(2)
   const e=reconcile(noStones,{stock:{'Venom Stone':37,'Darkness Stone':34}},'Contagem inicial')
   const updated=postTrade(e,recipe)
   expect(updated.assets.find(x=>x.name==='Gengar')?.pokemon?.stage).toBe(3)
   expect(balance(updated).inventory.get('Venom Stone')).toBe(3)
   expect(balance(updated).gold).toBe(1000000)
 })
 it('reconhece a taxa uma vez por lote',()=>{
  expect(fee(101)).toBe(11)
  let e=postTrade(createEconomy(),trade({qty:10}))
  e=postTrade(e,trade({kind:'sale',qty:10,amount:101,feeMode:'market'}))
  expect(balance(e).gold).toBe(90)
  expect(sessionGain(e,'rota')?.net).toBe(90)
 })
 it('preserva a entrada já líquida e baixa a posição valorizada',()=>{
  let e=postTrade(createEconomy(),trade({sessionId:'ontem'}))
  e=saveQuote(e,quoted({name:LC,price:1000}))
  e=saveQuote(e,quoted({price:89,currency:'lc'}))
  expect(valueOf(e,'Cristal',1).low).toBe(80000)
  const before=valuation(e).low
  e=postTrade(e,trade({kind:'sale',amount:90,currency:'lc'}))
  expect(balance(e).lc).toBe(90)
  expect(valuation(e).low-before).toBe(10000)
  expect(sessionGain(e,'rota')?.net).toBe(10000)
 })
 it('protege a receita de movimentações externas e correções',()=>{
  let e=createEconomy()
  for(const kind of ['deposit','transfer','withdrawal'] as const)e=postTrade(e,trade({kind,name:'',amount:500}))
  expect(balance(e).gold).toBe(500)
  expect(sessionGain(e,'rota')).toBeNull()
  expect(()=>postTrade(e,trade({kind:'withdrawal',name:'',amount:501}))).toThrow()
 })
 it('preserva as moedas se faltar câmbio e exclui referências antigas',()=>{
  let e=postTrade(createEconomy(),trade({kind:'drop',name:'Comb',amount:15,currency:'lc'}))
  expect(valuation(e).uncertain).toBe(true)
  expect(balance(e).lc).toBe(15)
  expect(lcRate(e)).toBeNull()
  e=saveQuote(e,quoted({name:LC,date:'2024-01-01',price:20000}))
  expect(lcRate(e,'2024-01-09')).toBeNull()
  expect(lcRate(e,'2024-01-02')).toBe(20000)
  expect(sessionGain(e,'rota')?.complete).toBe(false)
  expect(liquid(quoted({source:'Oferta'}))).toBe(false)
 })
 it('mantém o intervalo de baixa liquidez ao retirar o jackpot',()=>{
  const e=saveQuote(postTrade(createEconomy(),trade({rare:true})),quoted({volume:1,floor:20}))
  expect(sessionGain(e,'rota')).toMatchObject({low:20,high:90,jackpot:90,jackpotLow:20})
  const sold=postTrade(e,trade({kind:'sale',amount:75}))
  expect(sessionGain(sold,'rota')).toMatchObject({low:75,high:75,jackpot:75,jackpotLow:75})
 })
 it('rejeita operações impossíveis sem alterar a carteira',()=>{
  const e=createEconomy(true)
  expect(()=>postTrade(e,trade({kind:'sale',name:'Ultra Ball',amount:300}))).toThrow(/protegido/)
  expect(()=>postTrade(e,trade({kind:'buy',amount:5000000}))).toThrow(/saldo/)
  expect(()=>postTrade(e,trade({kind:'sale',amount:1}))).toThrow(/saldo/)
  expect(()=>postTrade(e,trade({kind:'buy',amount:100,pokemon:{iv:70,stars:5,stage:1,ceiling:2,shiny:false}}))).toThrow(/80%/)
  expect(()=>saveAsset(e,{name:'Teste',pokemon:{iv:70,stars:5,stage:6,ceiling:2,shiny:false}})).toThrow()
  expect(balance(e).gold).toBe(2200000)
  expect(appendEntry(e,e.ledger[0])).toBe(e)
 })
 it('separa itens vinculados, idempotência e consumo preferencial',()=>{
   const r={id:'daily-1',name:'Missão',gold:50,items:[{name:'Ultra Ball',qty:3,bound:true}]}
   const e=creditReward(createEconomy(true),r)
   expect(creditReward(e,r)).toBe(e)
   expect(balance(e).gold).toBe(2200050)
   expect(quantity(balance(e),'Ultra Ball')).toBe(1803)
   expect(valueOf(e,boundName('Ultra Ball'),3).low).toBe(0)
   const used=postTrade(e,trade({kind:'use',name:'Ultra Ball',qty:4}))
   expect(balance(used).inventory.get('Ultra Ball')).toBe(1799)
   expect(balance(used).inventory.get(boundName('Ultra Ball'))).toBe(0)
   expect(sessionGain(used,'rota')?.net).toBe(-90)
 })
})
describe('Extratos da mochila e mercado',()=>{
 it('interpreta quantidades sem misturar faixas de Revive',()=>{
  const r=readEconomy('Dinheiro\n$ 2.200.000\nLC 31\nHiper Poção — 2.775x na mochila\nSuper Revive ×23\nUltra Ball ×1.800\nVenom Stone 0')
  expect(r.gold).toBe(2200000)
  expect(r.lc).toBe(31)
  expect(r.stock).toEqual({'Hiper Poção':2775,'Super Revive':23,'Ultra Ball':1800,'Venom Stone':0})
 })
 it('não interpreta uma fração truncada nem o preço como estoque',()=>{
  expect(readEconomy('Gold 12,90\nUltra Ball $90\nRevive: 1,5').stock).toEqual({})
  expect(readEconomy('Preço por unidade $30.859\nVolume 95')).toMatchObject({price:30859,volume:95})
 })
})
it('simula a preparação do Gengar com a mochila real sem modificar o livro',()=>{
 const e=createEconomy(true)
 const before=JSON.stringify(e)
 const current=upgrade(e,152,2,undefined,{gold:1250000,darkness:0,venom:34})
 expect(current.list.map(x=>x.missing)).toEqual([34,0])
 expect(current.free).toBe(0)
 expect(current.fee).toBe(1200000)
 expect(JSON.stringify(e)).toBe(before)
})
