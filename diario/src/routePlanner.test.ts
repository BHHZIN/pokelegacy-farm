import {withHud} from './observations'
import {expect,it} from 'vitest'
import {createProfile,validate} from './data'
import {newSession} from './model'
import {applyBatch,changeCollection} from './Live'
import {startPilot,type Sample} from './liveEngine'
import {marketPrices,routeTable,routingSignal,withExchange} from './routePlanner'
const time=Date.now()
const sample:Sample={account:'Ana',at:time-65000,active:true,source:'brave',route:'Mina de Ferro',pokemon:'Blaziken',bonuses:'Loot 1,2x',level:151,xp:0,kills:20,seconds:50,balance:300,xpRate:null,goldRate:null,caught:null,care:null,capture:null,loot:null,ultra:null,hyper:null,revive:null,legacy:null}
function profile(){
 const p=createProfile('Ana')
 p.pilot=startPilot(p,time-100000)
 p.strategy.mode='balanced'
 p.sessions=[newSession(p,{date:new Date(time-3600000).toISOString(),route:'Santuário Feérico',level:151,pokemon:'Gengar',mode:'online',bonuses:sample.bonuses,minutes:20,end:100,balance:1000,source:'extrato',sourceKey:'free-test'})]
 return applyBatch(changeCollection(p,'free',time-90000),[sample,{...sample,at:time,seconds:115,kills:37,xp:3000,balance:365}])
}
it('divide o saldo pela duração e não inclui duas vezes o extrato ou a volta',()=>{
 const p=profile(),s=p.sessions[0]
 p.sessions.push(s,{...s,minutes:40,balance:500,sourceKey:'free-2'},{...s,sourceKey:'demo',source:'exemplo'},{...s,mode:'offline',sourceKey:'recovery-x'},{...s,bonuses:'evento',sourceKey:'x'},{...s,pokemon:'Outro',sourceKey:'y'},{...s,balance:null,gold:1e9,sourceKey:'z'})
 const rows=routeTable(p,time)
 expect(rows[0]).toMatchObject({rate:1500,minutes:60,ready:true})
 expect(rows[3].rate).toBeCloseTo(3600)
 expect(rows[3].points).toBeNull()
})
it('só habilita a troca na conta em coleta livre com avanço recente',()=>{
 const p=profile()
 expect(routingSignal(p,time)).toMatchObject({route:3,account:'Ana',bonus:15})
 expect(routingSignal(p,time+90001)).toBeNull()
 expect(routingSignal({...p,autoRoutes:false},time)).toBeNull()
 expect(routingSignal({...p,stoppedAt:time},time)).toBeNull()
 expect(routingSignal({...p,name:'Bia'},time)).toBeNull()
})
it('isola moedas, descarta anúncios antigos e preserva a entrada manual',()=>{
 const p=profile()
 const x={species:'Gardevoir',price:900,currency:'GOLD',at:time-1000}
 p.listings=[{...x,price:300,at:time-90000000}]
 const offers=[x,{...x,currency:'LC',price:2}]
 const next=withExchange(p,offers,{at:time,route:3,goals:1})
 expect(withExchange(next,offers)).toBe(next)
 expect(marketPrices(next)).toHaveLength(3)
 expect(routeTable(next,time)[0]).toMatchObject({goal:true,price:900})
 const end=withExchange(next,[{...x,at:time,price:950}])
 expect(end.listings).toHaveLength(3)
 expect(routeTable(end,time)[0].price).toBe(950)
 expect(routeTable(end,time+90000000)[0].price).toBeUndefined()
 validate({version:2,active:end.id,profiles:[end]})
})
it('a nota responde a preço, progresso e missão sem alterar o saldo',()=>{
 const p=profile(), s=p.sessions[0]
 p.sessions.push({...s,id:'segundo',route:'Fazenda de Kanto',pokemon:'Blaziken',sourceKey:'free-2'})
 p.listings=[{species:'Gardevoir',price:1000,currency:'GOLD',at:time},{species:'Tauros',price:2000,currency:'GOLD',at:time}]
 p.hud={account:'Ana',at:time,trackers:[{species:'Tauros',points:350,limit:400},{species:'Gardevoir',points:2,limit:9100}]}
 const [a,b]=routeTable(p,time)
 expect(a.rate).toBe(b.rate)
 expect(b.points!).toBeGreaterThan(a.points!)
 p.contracts={at:time,route:3,goals:1}
 expect(routeTable(p,time)[0].score).toBeCloseTo(a.points!+15)
})

it('a frequência avança apenas com a mesma referência e rastreador visível',()=>{
 const hud={account:'Ana',at:time,trackers:[{species:'Mawile',points:60,balls:38,limit:400}]}
 const current=withHud(profile(),hud)
 const read=applyBatch(current,[{...sample,seconds:130,at:time+15000,kills:40,xp:3300,balance:390}])
 const next=withHud(read,{...hud,at:time+15000,trackers:[{...hud.trackers[0],balls:39,points:61}]})
 expect(next.activity?.[0]).toMatchObject({attempts:1,seconds:15,species:'Mawile',route:'Mina de Ferro'})
 expect(withHud(next,{...next.hud!,at:time+16000}).activity).toEqual(next.activity)
 expect(routeTable(next,time+16000)[3].frequency).toBeNull()
 validate({version:2,profiles:[next],active:next.id})
})

it('uma varredura parcial preserva preços, a completa invalida os ausentes e separa LC',()=>{
 const p=profile()
 const old=withExchange(p,[{species:'Tauros',price:1667,at:time-5000,currency:'LC'}])
 const scan={start:time-1000,at:time,count:1,total:2,complete:false}
 const batch=[{species:'Rapidash',currency:'GOLD',price:100,at:time-500}]
 const partial=withExchange(old,batch,null,scan)
 expect(marketPrices(partial)).toHaveLength(2)
 const full=withExchange(partial,batch,null,{...scan,at:time+1,total:1,complete:true})
 expect(marketPrices(full).map(x=>x.species)).toEqual(['Rapidash'])
 expect(withExchange(full,batch,null,scan)).toBe(full)
 validate({version:2,profiles:[full],active:full.id})
})
it('antecipa o teste após 5 min de prejuízo e 10 abates, sem usar a nota shiny',()=>{
 const p=profile(),r=p.sessions[0]
 p.sessions=[{...r,sourceKey:'free-'+p.id+'-local',route:'Mina de Ferro',pokemon:'Blaziken',balance:-12000,minutes:4,end:15}]
 expect(routingSignal(p,time)?.emergency?.loss).toBe(true)
 expect(routeTable(p,time)[3].points).toBeNull()
 p.sessions[0].minutes=3
 expect(routingSignal(p,time)?.emergency?.loss).toBe(false)
 p.sessions[0].minutes=10
 p.sessions[0].bonuses='Outro evento'
 expect(routingSignal(p,time)?.emergency?.loss).toBe(false)
 p.emergencyEnabled=false
 expect(routingSignal(p,time)?.emergency).toBeNull()
})
import {gengarPlan} from './routePlanner'
it('só marca Done com mochila atual e reserva coberta, sem debitar a conta ou mudar o Pokémon',()=>{
 const p=createProfile('Ana',true)
 p.level=152
 const inventory={at:Date.now()-5000,account:p.name,darkness:34,venom:34,gold:2845000}
 const snapshot=JSON.stringify(p.economy)
 const receive=(patch:Partial<typeof inventory>)=>withExchange(p,[],null,null,{...inventory,...patch})
 expect(gengarPlan(p).mode).toBe('inspect')
 expect(gengarPlan(receive({venom:33})).mode).toBe('stones')
 expect(gengarPlan(receive({gold:2844999})).mode).toBe('cash')
 expect(receive({account:'Bia'}).materials).toBeUndefined()
 expect(receive({at:time-720000}).preparedAt).toBeUndefined()
 const ready=receive({})
 expect(ready.preparedAt).toBe(inventory.at)
 expect(gengarPlan(ready).mode).toBe('off')
 expect(JSON.stringify(ready.economy)).toBe(snapshot)
 validate({version:2,profiles:[ready],active:ready.id})
})
