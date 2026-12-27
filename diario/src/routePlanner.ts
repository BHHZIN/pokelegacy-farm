import {reserve} from './economy/core'
import {finish} from './continuous'
import type {Profile} from './model'
import {collecting,lastObservation,recommendation} from './policy'

// Ordem também usada no protocolo local do Gardevoir. Nunca aceitar um destino arbitrário.
export const destinations=[
 {name:'Santuário Feérico',lead:'Gengar',species:'Gardevoir'},
 {name:'Fazenda de Kanto',lead:'Blaziken',species:'Tauros'},
 {name:'Encosta Vulcânica',lead:'Gengar',species:'Rapidash'},
 {name:'Mina de Ferro',lead:'Blaziken',species:'Mawile'},
 {name:'Torre Assombrada',lead:'Gengar',species:'Gengar'},
 {name:'Pico dos Lutadores',lead:'Gengar',species:'Machamp'},
 {name:'Dojo de Hoenn',lead:'Gengar',species:'Meditite'},
 {name:'Núcleo Metálico',lead:'Blaziken',species:'Scizor'}
]
export type Materials={at:number;account:string;darkness:number;venom:number;gold:number}
export const reasons={benchmark:'Teste de 10 minutos',yield:'Melhor saldo medido',daily:'Diária do Passe',shiny:'Alvo shiny',profit:'Rota lucrativa',sample:'Teste por prejuízo',least:'Menor prejuízo',materials:'Coleta de pedras',mission:'Missão',score:'Maior nota',return:'Retorno à base'}
export type Decision={at:number;destination:number;reason:keyof typeof reasons}
export type MarketScan={start:number;at:number;total:number;count:number;complete:boolean}
export type Listing={species:string;price:number;currency:string;at:number;automatic?:boolean}
export type Contracts={at:number;route:number;goals:number}
const day=86400000
const recent=(at:number,now:number,ttl:number)=>at<=now&&now-at<=ttl
const key=(s:string)=>s.trim().toLowerCase()
export function gengarPlan(p:Profile,now=Date.now()){
 const target=p.economy.assets.find(a=>a.name==='Gengar')?.pokemon
 const selected=/^Gengar\s*3\s*\/\s*5$/i.test(p.strategy.goal.trim())&&target?.stars===5&&!target.shiny&&target.stage===2
 const need=reserve(p.level)+1200000
 const bag=p.materials?.account===p.name?p.materials:undefined
 const fresh=bag&&recent(bag.at,now,420000)
 const ready=!!(fresh&&bag.darkness>=34&&bag.venom>=34&&bag.gold>=need)
 const mode=!selected||p.prepareGengar===false||p.preparedAt||ready?'off':!fresh?'inspect':
  bag.darkness<34||bag.venom<34?'stones':'cash'
 return {selected,mode,bag,need,fresh,ready}
}
export function marketPrices(p:Profile){
 const quotes=p.economy.quotes.filter(q=>/^shiny /i.test(q.name)&&q.source!=='NPC').map(q=>({
  species:q.name.slice(6),price:q.price,currency:q.currency.toUpperCase(),at:Date.parse(q.date+'T00:00:00')
 }))
 return [...quotes,...(p.listings??[]).filter(x=>!x.automatic||x.at>=(p.lastFullScan??0))].sort((a,b)=>b.at-a.at||a.price-b.price) as Listing[]
}
export function withExchange(p:Profile,offers:Listing[]=[],contracts?:Contracts|null,scan?:MarketScan|null,materials?:Materials|null,decision?:Decision|null){
 let next=p
 if(contracts&&contracts.at>(p.contracts?.at??0))next={...p,contracts}
 if(scan&&scan.at>(p.marketScan?.at??0))next={...next,marketScan:scan,lastFullScan:scan.complete?scan.start:p.lastFullScan}
 if(decision&&decision.at>(p.decision?.at??0))next={...next,decision,history:[decision,...p.history??(p.decision?[p.decision]:[])].slice(0,40)}
 if(materials?.account===p.name&&materials.at>(p.materials?.at??0)){
  next={...next,materials}
  const task=gengarPlan(next)
  if(task.selected&&p.prepareGengar!==false&&!p.preparedAt&&task.ready)next.preparedAt=materials.at
 }
 if(!offers.length)return next
 const original=p.listings??[]
 const id=(x:Listing)=>key(x.species)+'|'+x.currency
 const known=new Map(original.filter(x=>x.automatic).map(x=>[id(x),x]))
 let changed=false
 for(const o of offers){
  if(o.at<(next.lastFullScan??0)||o.at<=(known.get(id(o))?.at??0))continue
  known.set(id(o),{...o,automatic:true})
  changed=true
 }
 return changed?{...next,listings:[...original.filter(x=>!x.automatic),...known.values()]}:next
}
const band=(level:number)=>level<=150?1:level<=250?2:3
export function routeTable(p:Profile,now=Date.now()){
 const latest=lastObservation(p)
 const live=finish(p.continuous,p)
 const rows=(live?[...p.sessions,live]:[...p.sessions]).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
 const prices=marketPrices(p)
 const weights=recommendation(p,now).weights
 const stats=destinations.map((dest,index)=>{
  let minutes=0,net=0,trialMinutes=0,trialNet=0,trialKills=0
  const seen=new Set<string>()
  for(const s of rows){
   if(s.route!==dest.name||s.pokemon!==dest.lead||s.mode!=='online'||s.source!=='extrato'||s.cumulative||
    !s.sourceKey||seen.has(s.sourceKey)||s.balance==null||s.end<=s.start||s.minutes<=0||
    !s.level||band(s.level)!==band(p.level)||!recent(Date.parse(s.date),now,7*day)||
    !s.bonuses.trim()||s.bonuses.trim()!==latest?.bonuses.trim())continue
   seen.add(s.sourceKey)
   minutes+=s.minutes+s.pause
   net+=s.balance
   // Use trechos íntegros e recentes do mesmo perfil, sem projetar um saldo parcial.
   if(trialMinutes<5&&s.sourceKey.startsWith('free-'+p.id+'-')&&recent(Date.parse(s.date),now,2*3600000)){
    trialMinutes+=s.minutes+s.pause
    trialNet+=s.balance
    trialKills+=s.end-s.start
   }
  }
  const price=prices.find(x=>key(x.species)===key(dest.species)&&x.currency==='GOLD'&&recent(x.at,now,day)&&x.price>0)?.price
  const hud=p.hud
  const tracker=hud?.account===p.name&&recent(hud.at,now,95000)?hud.trackers.find(t=>t.species===dest.species):undefined
  const progress=tracker?tracker.points/tracker.limit:null
  const activity=(p.activity??[]).filter(x=>x.species===dest.species&&x.lead===dest.lead&&x.route===dest.name&&
   x.bonuses===latest?.bonuses&&band(x.level)===band(p.level)&&recent(x.day*day,now,7*day))
  const seconds=activity.reduce((n,x)=>n+x.seconds,0)
  const attempts=activity.reduce((n,x)=>n+x.attempts,0)
  const frequency=seconds>=3600?attempts*3600/seconds:null
  const goal=!!(p.contracts&&recent(p.contracts.at,now,150000)&&(p.contracts.goals&(1<<index)))
  const trialRate=trialMinutes>0&&trialKills>0?Math.round(60*trialNet/trialMinutes):null
  return {...dest,trialMinutes,trialRate,trialKills,goal,index,minutes,price,progress,frequency,rate:minutes?60*net/minutes:null,ready:minutes>=15}
 })
 const scale=Math.max(1,...stats.filter(x=>x.ready).map(x=>Math.abs(x.rate??0)))
 const quoted=stats.filter(x=>x.ready&&x.price!=null).map(x=>x.price!)
 const frequencies=stats.filter(x=>x.ready&&x.frequency!=null).map(x=>x.frequency!)
 const maxFrequency=Math.max(1,...frequencies)
 const standardPrice=quoted.reduce((a,b)=>a+b,0)/Math.max(quoted.length,1)
 return stats.map(x=>{
  // Uma nota relativa, sem tratar anúncios ou avanço até o MAX como gold já ganho.
  const value=x.price==null||quoted.length<2 ? 0.5 : x.price/(x.price+standardPrice)
  const base=(value+(x.progress??0))/2
  const shiny=frequencies.length<2||x.frequency==null?base:base*.8+.2*x.frequency/maxFrequency
  const profit=.5+.5*(x.rate??0)/scale
  const points=x.ready?Math.round(100*(profit*weights[0]+shiny*weights[1]))/100:null
  return {...x,points,bonus:weights[2],score:points==null?null:points+(x.goal?weights[2]:0)}
 })
}

export function routingSignal(p:Profile,now=Date.now()){
 const obs=lastObservation(p),anchor=p.continuous?.baseline
 if(p.autoRoutes===false||!collecting(p)||!(p.freeOnly||p.pilot?.index===6)||!obs?.active||!anchor||
  !recent(anchor.at,now,90000)||anchor.account!==p.name||obs.account!==p.name||anchor.route!==obs.route||
  anchor.pokemon!==obs.pokemon||!p.continuous?.kills)return null
 const route=destinations.findIndex(d=>d.name===obs.route&&d.lead===obs.pokemon)
 if(route<0)return null
 const rows=routeTable(p,now)
 const active=rows[route]
 const emergency=p.emergencyEnabled===false?null:{
  loss:active.trialMinutes>=5&&active.trialKills>=10&&active.trialRate!=null&&active.trialRate<0,
  rates:rows.map(x=>x.trialRate),minutes:rows.map(x=>x.trialMinutes)
 }
 const test=p.goldTests
 const economy=p.strategy.mode==='economy'&&test&&test.bonuses===obs.bonuses.trim()&&test.band===band(obs.level)&&recent(test.start,now,2*3600000)?{
  start:test.start,
  elapsed:test.rows[route].seconds,
  gold:test.rows[route].net,
  rates:test.rows.map(t=>t.rate),
  history:rows.map(x=>x.minutes>=5&&x.rate!=null?Math.round(x.rate):null),
  level:obs.level
 }:null
 return {at:anchor.at,account:p.name,route,economy,emergency,objective:gengarPlan(p,now).mode,scores:rows.map(x=>x.points),bonus:rows[0].bonus}
}
