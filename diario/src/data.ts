import {validTests} from './goldTests'
import {validRoutines,routeId} from './routines'
import {invoke,isTauri} from '@tauri-apps/api/core'
import {newSession,type Session,type Profile} from './model'
import {createEconomy,kinds} from './economy/types'
import {balance} from './economy/core'
import {sources,objectives} from './missions/types'
export type Diary={version:2;profiles:Profile[];active:string}
export type Snapshot={data:Diary|null;revision:number;saved?:string;diagnostic?:boolean;pilot?:boolean;free?:boolean}
export const desktop=isTauri()
export const gen=()=>crypto.randomUUID()
export const fmt=(x:number|undefined|null,n=0)=>x==null||!Number.isFinite(x)?'—':x.toLocaleString('pt-BR',{maximumFractionDigits:n})
export const humanDate=(s:string)=>{let d=new Date(s.length===10?s+'T12:00':s);return Number.isFinite(+d)?d.toLocaleDateString('pt-BR'):s}
export const localTime=(d=new Date())=>new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)
export function createProfile(name:string,seed=false):Profile{
 const p:Profile={id:gen(),name,level:seed?145:1,route:'Santuário Feérico',species:'Gardevoir',economy:createEconomy(seed),missions:[],shiny:[],sessions:[],strategy:{weights:[60,25,15],goal:'Próximo despertar',reason:'',until:'',goals:[0,0,0,0],baseRoute:'Santuário Feérico',candidate:'Mina de Ferro'}}
 if(seed){
  const common={level:144,source:'exemplo' as const,mode:'online' as const,date:'2025-01-01'}
  p.sessions=[
   newSession(p,{...common,id:'historico-gengar',pokemon:'Gengar · Despertar 2/5',minutes:5,end:36,gold:304800,xp:623348,xpRate:7475615,loot:34365,care:5800,capture:3150,balance:25415,hyper:60,revive:10,ultra:35,legacy:1,caught:0,bonuses:'VIP · EXP e shiny globais · evento de loot',note:'Sessão fictícia para demonstração.'}),
   newSession(p,{...common,id:'historico-mina',route:'Mina de Ferro',pokemon:'Blaziken',minutes:60,end:600,caught:4,gold:100000,xpRate:2300000,mode:'misto',note:'Histórico parcial com intervalos sem suprimentos.'})]
  p.shiny=[{id:gen(),date:'2025-01-01',species:'Gardevoir',encounters:3,limit:9100,attempts:null,catches:0,missed:null,points:null,note:'Legacy Log · avistamento 3/50. Pontos não revelados.'}]
  p.strategy.goal='Gengar 3/5'
 }
 return p
}
export function initial():Diary{
 const p=createProfile('TreinadorDemo',!desktop)
 return {version:2,profiles:[p],active:p.id}
}
const str=(x:unknown)=>typeof x==='string'
const num=(x:unknown)=>Number.isFinite(x)
const unique=(a:{id:string}[])=>Array.isArray(a)&&a.every(x=>str(x.id)&&x.id.length>0)&&new Set(a.map(x=>x.id)).size===a.length
export function validate(d:Diary):Diary{
 const guard=(v:unknown)=>{if(!v)throw Error('Cópia inválida ou incompatível. O histórico atual foi mantido.')}
 guard(d?.version===2&&unique(d.profiles)&&d.profiles.length>0&&d.profiles.length<=4&&d.profiles.some(p=>p.id===d.active))
 for(const p of d.profiles){
  if(p.pilot)guard(p.pilot.profileId===p.id&&p.pilot.account===p.name&&Number.isInteger(p.pilot.index)&&p.pilot.index>=0&&p.pilot.index<=6&&p.pilot.index===p.pilot.sessions?.length&&num(p.pilot.elapsed)&&p.pilot.elapsed>=0&&p.pilot.elapsed<3600&&num(p.pilot.startedAt)&&typeof p.pilot.enabled==='boolean'&&num(p.pilot.accumulated?.kills))
  const recovered=p.pilot?.recoveries
  if(recovered!==undefined)guard(unique(recovered)&&recovered.length<=96&&recovered.every(x=>[x.from,x.to,x.seconds,x.kills].every(num)&&x.from<x.to&&x.seconds>0&&x.kills>0&&str(x.route)&&str(x.pokemon)&&[x.xp,x.balance].every(v=>v===null||num(v))))
  guard(str(p.name)&&str(p.route)&&str(p.species)&&Number.isInteger(p.level)&&p.level>0&&unique(p.sessions)&&unique(p.shiny)&&unique(p.missions))
  if(p.votes!==undefined)guard(unique(p.votes)&&p.votes.every(v=>num(Date.parse(v.time))&&['TopIdle','IdleRank'].includes(v.site)&&['primeiro','segundo','extra'].includes(v.kind)&&Number.isInteger(v.cycle)&&v.cycle>=1&&v.cycle<=7))
  const a=p.strategy
  if(a.mode!==undefined)guard(['auto','balanced','economy','shiny','progress','custom'].includes(a.mode))
  if(p.followRoutes!==undefined)guard(typeof p.followRoutes==='boolean')
  if(p.nativeReader!==undefined)guard(typeof p.nativeReader==='boolean')
  if(p.stoppedAt!==undefined)guard(num(p.stoppedAt))
  if(p.materials!==undefined)guard(p.materials.account===p.name&&[p.materials.at,p.materials.darkness,p.materials.venom,p.materials.gold].every(n=>Number.isSafeInteger(n)&&n>=0))
  if(p.preparedAt!==undefined)guard(Number.isSafeInteger(p.preparedAt)&&p.preparedAt>0)
  if(p.goldTests!==undefined)guard(validTests(p.goldTests,p))
  if(p.routines!==undefined)guard(validRoutines(p.routines))
  if(p.report!==undefined){
   const {daily,huntDaily,supplies,receipt}=p.report
   if(huntDaily)guard(num(huntDaily.at)&&Array.isArray(huntDaily.rows)&&huntDaily.rows.length<=2&&huntDaily.rows.every(x=>(x.kind==="kill"||x.kind==="capture")&&str(x.title)&&str(x.progress)&&typeof x.done==="boolean"&&Number.isInteger(x.mask)&&x.mask>=0&&x.mask<256&&(x.locations===undefined||Array.isArray(x.locations)&&x.locations.every(str))&&(x.difficulty===undefined||str(x.difficulty))&&(x.options===undefined||x.options!==null&&typeof x.options==="object"&&Object.values(x.options).every(o=>o&&Number.isSafeInteger(o.amount)&&o.amount>0&&typeof o.locked==="boolean"))))
   if(daily)guard(num(daily.at)&&Array.isArray(daily.rows)&&daily.rows.length<=24&&daily.rows.every(x=>str(x.title)&&str(x.progress)&&typeof x.done==='boolean'&&Number.isInteger(x.mask)&&x.mask>=0&&x.mask<256))
   if(supplies)guard(str(supplies.goal)&&[supplies.first,supplies.second,supplies.gold,supplies.at].every(n=>Number.isSafeInteger(n)&&n>=0))
   if(receipt)guard(str(receipt.id)&&num(receipt.at)&&typeof receipt.travel==='boolean'&&typeof receipt.tasks==='boolean')
  }
  if(p.history!==undefined)guard(Array.isArray(p.history)&&p.history.length<=40&&p.history.every(x=>num(x.at)&&routeId(x.destination)&&['profit','least','sample','materials','mission','score','return','shiny','daily','benchmark','yield'].includes(x.reason)))
  if(p.decision!==undefined)guard(num(p.decision.at)&&Number.isInteger(p.decision.destination)&&p.decision.destination>=0&&p.decision.destination<8&&['profit','least','sample','materials','mission','score','return','shiny','daily','benchmark','yield'].includes(p.decision.reason))
  for(const pref of [p.emergencyEnabled,p.prepareGengar])guard(pref===undefined||typeof pref==='boolean')
  if(p.autoRoutes!==undefined)guard(typeof p.autoRoutes==='boolean')
  if(p.contracts!==undefined)guard(num(p.contracts.at)&&Number.isInteger(p.contracts.goals)&&p.contracts.goals>=0&&p.contracts.goals<256&&Number.isInteger(p.contracts.route)&&p.contracts.route>=0&&p.contracts.route<8)
  if(p.marketScan!==undefined){
   const {start,at,total,count,complete}=p.marketScan
   guard([start,at,total,count].every(x=>Number.isSafeInteger(x)&&x>=0)&&at>=start&&typeof complete==='boolean'&&(!complete||count>0&&count===total))
  }
  if(p.lastFullScan!==undefined)guard(num(p.lastFullScan)&&p.lastFullScan>0)
  if(p.listings!==undefined)guard(Array.isArray(p.listings)&&p.listings.every(x=>str(x.species)&&(x.automatic===undefined||typeof x.automatic==="boolean")&&num(x.at)&&Number.isSafeInteger(x.price)&&x.price>0&&['LC','GOLD'].includes(x.currency)))
  if(p.activity!==undefined)guard(Array.isArray(p.activity)&&p.activity.length<=512&&p.activity.every(x=>[x.day,x.level,x.seconds,x.attempts].every(n=>Number.isSafeInteger(n)&&n>=0)&&x.seconds>0&&[x.species,x.lead,x.route,x.bonuses].every(str)))
  if(p.trials!==undefined)guard(Array.isArray(p.trials)&&p.trials.every(x=>str(x.account)&&str(x.species)&&num(x.at)&&num(x.before)&&num(x.after)&&num(x.limit)&&x.limit>0&&(x.balls===null||num(x.balls))&&['falha','captura','lacuna','zeragem'].includes(x.result)))
  if(p.hud!==undefined)guard(p.hud.account===p.name&&num(p.hud.at)&&Array.isArray(p.hud.trackers)&&p.hud.trackers.every(t=>str(t.species)&&num(t.limit)&&num(t.points)&&t.points>=0&&t.limit>0&&t.points<=t.limit)&&(p.hud.gold==null||num(p.hud.gold)&&p.hud.gold>=0))
  if(p.bag!==undefined)guard(num(p.bag.at)&&str(p.bag.clock)&&str(p.bag.reviveName)&&[p.bag.hyper,p.bag.ultra,p.bag.revive].every(n=>Number.isSafeInteger(n)&&n>=0))
  if(p.bagPrevious!==undefined)guard(num(p.bagPrevious.at)&&str(p.bagPrevious.clock)&&str(p.bagPrevious.reviveName)&&[p.bagPrevious.hyper,p.bagPrevious.ultra,p.bagPrevious.revive].every(n=>Number.isSafeInteger(n)&&n>=0))
  if(p.npcWallet!==undefined)guard(p.npcWallet.account===p.name&&Number.isSafeInteger(p.npcWallet.at)&&p.npcWallet.at>0&&Number.isSafeInteger(p.npcWallet.amount)&&p.npcWallet.amount>=0)
  if(p.freeOnly!==undefined)guard(typeof p.freeOnly==='boolean')
  if(p.continuous!==undefined){
   const c=p.continuous
   guard(c.profileId===p.id&&c.account===p.name&&str(c.status)&&num(c.elapsed)&&c.elapsed>=0&&c.elapsed<3600&&num(c.kills)&&c.kills>=0)
   for(const v of [c.first,c.baseline,c.last])if(v)guard(num(v.at)&&str(v.route)&&str(v.pokemon)&&str(v.account)&&str(v.bonuses)&&num(v.seconds)&&num(v.kills))
  }
  guard(a.weights.length===3&&a.weights.every((v,i)=>num(v)&&Math.abs(v-[60,25,15][i])<=10)&&a.weights.reduce((s,v)=>s+v,0)===100&&a.goals.length===4&&a.goals.every(x=>num(x)&&x>=0)&&[a.baseRoute,a.candidate,a.reason,a.until,a.goal].every(str))
  for(const s of p.sessions){
   guard([s.date,s.note,s.route,s.pokemon,s.mode,s.bonuses].every(str)&&num(Date.parse(s.date))&&[s.minutes,s.pause,s.end,s.start].every(num)&&s.minutes>0&&s.end>=s.start&&s.pause>=0&&Array.isArray(s.items))
   guard([s.level,s.seen,s.target,s.gold,s.lc,s.spent,s.xp,s.loot,s.care,s.capture,s.ultra,s.hyper,s.revive,s.legacy,s.gain,s.jackpot,s.progress,s.brokeDelta,s.goalMax,s.balance,s.xpRate,s.caught].every(v=>v==null||num(v)))
   guard(s.items.every(x=>str(x.name)&&num(x.qty)))
  }
  for(const s of p.shiny)guard((s.stones===undefined||Number.isSafeInteger(s.stones)&&s.stones>=0)&&str(s.species)&&s.limit>0&&num(s.limit)&&str(s.date)&&str(s.note)&&[s.points,s.catches,s.encounters,s.attempts,s.missed].every(v=>v==null||num(v)))
  for(const m of p.missions)guard(m.profileId===p.id&&Object.hasOwn(sources,m.source)&&Object.hasOwn(objectives,m.objective)&&[m.title,m.stage,m.route,m.species,m.region,m.cycle,m.element,m.ball].every(str)&&num(m.target)&&num(m.progress)&&Array.isArray(m.reward.items))
  const e=p.economy
  guard(unique(e.ledger)&&Array.isArray(e.assets)&&Array.isArray(e.quotes)&&e.assets.every(x=>str(x.name))&&e.quotes.every(x=>str(x.name)&&num(x.price)&&str(x.date)))
  for(const x of e.ledger)guard(Object.hasOwn(kinds,x.kind)&&str(x.note)&&num(x.gold)&&num(x.lc)&&Array.isArray(x.changes)&&x.changes.every(y=>str(y.name)&&num(y.qty)))
  balance(e)
 }
 return d
}
const previewKey='diario-preview-v2'
export async function load(offset=0):Promise<Snapshot>{
 const s:Snapshot=desktop?await invoke('load_diary',{offset}):JSON.parse(localStorage.getItem(previewKey+(offset?'-old':''))||'{"data":null,"revision":0}')
 if(s.data)validate(s.data)
 return s
}
export async function save(data:Diary,expected:number){
 validate(data)
 if(desktop)return invoke<number>('save_diary',{data,expected})
 const old=localStorage.getItem(previewKey)
 if((old?JSON.parse(old).revision:0)!==expected)throw Error('Histórico alterado em outra aba. Reabra o diário.')
 if(old)localStorage.setItem(previewKey+'-old',old)
 localStorage.setItem(previewKey,JSON.stringify({data,revision:expected+1}))
 return expected+1
}
export async function backup(data:Diary){
 const clean=JSON.parse(JSON.stringify(data))
 if(desktop)return invoke<string>('export_diary',{data:clean})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(clean)],{type:'application/json'}))
 a.download='diario-'+Date.now()+'.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1500)
 return a.download
}
export function isSimilar(a:Session,b:Session){
 return a.route===b.route&&a.minutes===b.minutes&&a.start===b.start&&a.end===b.end&&a.gold===b.gold&&a.xp===b.xp&&a.date.slice(0,10)===b.date.slice(0,10)
}
export function diffSession(b:Session,a:Session):Session{
 if(a.route!==b.route||a.pokemon!==b.pokemon||a.mode!==b.mode||a.bonuses!==b.bonuses||a.start!==b.start||a.minutes>=b.minutes||a.end>b.end||a.level!==b.level||a.reviveKind!==b.reviveKind)throw Error('As leituras devem ter a mesma rota, nível, equipe, bônus, modo e Revive, com tempo e abates crescentes.')
 const minutes=b.minutes-a.minutes, s:Session={...b,start:a.end,minutes,cumulative:false,verified:false,pair:null,goalMax:null,brokeDelta:null,gain:null,jackpot:null,progress:null,note:'Trecho após '+fmt(a.minutes,2)+' min. '+b.note}
 for(const k of ['seen','target','caught','balance','care','capture','xp','loot','ultra','hyper','legacy','revive','lc','spent'] as const){
  const x=b[k],y=a[k]
  s[k]=x==null||y==null?null:x-y
  if(k!=='balance' && (s[k]??0)<0)throw Error('Contador reiniciado. Registre como uma nova sessão.')
 }
 s.gold=s.balance==null?null:s.balance*60/minutes;s.xpRate=s.xp==null?null:s.xp*60/minutes
 if(b.pause<a.pause||a.items.some(i=>(b.items.find(j=>j.name===i.name)?.qty??0)<i.qty))throw Error('Queda no contador de itens ou de pausas. Confira as leituras.')
 s.pause=b.pause-a.pause
 if(a.date.includes('T'))s.date=new Date(Date.parse(a.date)+(a.minutes+a.pause)*60000).toISOString()
 s.items=b.items.map(i=>({...i,qty:i.qty-(a.items.find(j=>j.name===i.name)?.qty??0)})).filter(i=>i.qty>0)
 s.drops=undefined
 return s
}
