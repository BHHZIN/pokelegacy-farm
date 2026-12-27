import type {Profile} from './model'
import {collecting,lastObservation} from './policy'
import {balance} from './economy/core'

export type Bag={hyper:number;ultra:number;revive:number;reviveName:string;clock:string}
export type Trial={at:number;account:string;species:string;before:number;after:number;limit:number;balls:number|null;result:"falha"|"zeragem"|"lacuna"|"captura"}
export type Tracker={balls?:number|null;species:string;points:number;limit:number}
export type Activity={day:number;species:string;route:string;lead:string;bonuses:string;level:number;seconds:number;attempts:number}
export type Hud={run?:number;elapsed?:number;at:number;account:string;gold?:number;stock?:Bag;trackers:Tracker[]}
const valid=(x:unknown):x is number=>Number.isSafeInteger(x)&&Number(x)>=0
export const stamp=(at:number)=>new Date(at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
export function withHud(p:Profile,h?:Hud|null):Profile{
 if(!h||h.account!==p.name||!valid(h.at)||!h.at||h.at<=(p.hud?.at??0))return p
 const updates:Hud={at:h.at,account:h.account,trackers:[]}
 if(valid(h.gold))updates.gold=h.gold
 if(Array.isArray(h.trackers))updates.trackers=h.trackers.filter(x=>x&&typeof x.species==='string'&&x.species.length<=45&&valid(x.points)&&valid(x.limit)&&x.limit>0&&x.points<=x.limit)
 const s=h.stock
 if(s&&/^\d\d:\d\d:\d\d$/.test(s.clock)&&[s.hyper,s.ultra,s.revive].every(valid)&&['Revive','Super Revive','Hyper Revive'].includes(s.reviveName))updates.stock=s
 if(!updates.stock&&!updates.trackers.length&&updates.gold==null)return p
 const stock=updates.stock
 let bag=p.bag
 if(stock&&stock.clock!==bag?.clock){
  const d=new Date(h.at),[hh,mm,ss]=stock.clock.split(':').map(Number)
  d.setHours(hh,mm,ss,0)
  if(+d>h.at+1000)d.setDate(d.getDate()-1)
  if(+d>(bag?.at??0)&&+d<=h.at+1000)bag={...stock,at:+d}
 }
 const bagPrevious=bag!==p.bag?p.bag:p.bagPrevious
 const fresh:Trial[]=[]
 const old=p.hud
 const c=p.continuous
 let activity=p.activity
 // Tempo e bolas pertencem ao mesmo trecho livre. Um painel oculto não produz horas observadas.
 if(c?.first&&c.baseline&&c.account===p.name&&c.profileId===p.id&&c.baseline.active&&
    Math.abs(h.at-c.baseline.at)<20000&&c.kills>0){
  updates.run=c.first.at
  updates.elapsed=c.elapsed
 }
 if(old?.account===p.name)for(const t of updates.trackers){
  const previous=old.trackers.filter(x=>x.species===t.species)
  if(previous.length!==1||updates.trackers.filter(x=>x.species===t.species).length!==1)continue
  const a=previous[0],delta=t.points-a.points
  const balls=valid(t.balls)&&valid(a.balls)?t.balls-a.balls:null
  if(old.run!=null&&old.run===updates.run&&old.elapsed!=null&&updates.elapsed!=null&&c?.baseline&&
    updates.at-old.at<=60000&&balls!=null&&balls>=0&&balls<=1&&a.limit===t.limit){
   const seconds=updates.elapsed-old.elapsed
   if(seconds>0&&seconds<=60){
    const {route,pokemon:lead,bonuses,level}=c.baseline,day=Math.floor(h.at/86400000)
    const match=activity?.find(x=>x.day===day&&x.species===t.species&&x.route===route&&x.lead===lead&&x.bonuses===bonuses&&x.level===level)
    const row={day,species:t.species,route,lead,bonuses,level,seconds:(match?.seconds??0)+seconds,attempts:(match?.attempts??0)+balls}
    activity=[row,...(activity??[]).filter(x=>x!==match&&x.day>day-7)].slice(0,512)
   }
  }
  if(!delta&&!balls)continue
  const single=balls===1&&a.limit===t.limit&&updates.at-old.at<=60000
  const result=single&&delta>0&&delta<=2?'falha':single&&delta<0&&t.points===0?'zeragem':'lacuna'
  fresh.push({account:p.name,at:updates.at,species:t.species,before:a.points,after:t.points,limit:a.limit,balls,result})
 }
 return {...p,hud:updates,bag,bagPrevious,activity,...(fresh.length?{trials:[...fresh,...p.trials??[]]}:{})}
}
export function walletView(p:Profile){
 const w=p.npcWallet
 if(p.hud?.gold!=null&&p.hud.account===p.name&&p.hud.at>=(w?.at??0))return {amount:p.hud.gold,at:p.hud.at,label:'Saldo no jogo'}
 if(w&&w.account===p.name)return {...w,label:'Último saldo no NPC'}
 return {amount:balance(p.economy).gold,at:null,label:p.economy.ledger.some(m=>m.id!=='initial-gengar')?'Saldo manual':'Saldo de referência'}
}
export function activeHunt(p:Profile,now:number){
 const s=lastObservation(p)
 if(!collecting(p)||!s?.active||s.account!==p.name)return null
 const base=p.continuous?.baseline??p.pilot?.baseline
 return {...s,stale:now<s.at||now-s.at>95000||!base||now-base.at>95000}
}
export function routeContext(p:Profile,now:number){
 const obs=activeHunt(p,now)
 const route=obs&&!obs.stale?obs.route:p.route
 return {route,species:route===p.route?p.species:route==='Mina de Ferro'?'Mawile':route==='Santuário Feérico'?'Gardevoir':''}
}
export function targetReading(p:Profile){
 const match=(name:string)=>name.trim().toLowerCase()===p.species.trim().toLowerCase()
 const manual=p.shiny.filter(s=>match(s.species)&&s.note!=='Legacy Log · avistamento 3/50. Pontos não revelados.').sort((a,b)=>b.date.localeCompare(a.date))[0]
 const seen=p.hud?.trackers.find(x=>match(x.species))
 if(seen&&p.hud&&(!manual||p.hud.at>=Date.parse(manual.date+'T00:00:00')))return {...seen,at:p.hud.at,encounters:manual?.encounters}
 return manual?{species:manual.species,points:manual.points,encounters:manual.encounters,limit:manual.limit,at:Date.parse(manual.date+'T12:00:00')}:null
}
export function consumptionFromBag(p:Profile,now=Date.now()){
 const a=p.bagPrevious,b=p.bag
 if(!a||!b||b.at-a.at<10000||b.at-a.at>900000||now-b.at>900000||now<b.at)return
 const used=(k:'hyper'|'ultra'|'revive')=>b[k]<=a[k]?a[k]-b[k]:null
 const reviveName=p.level<151?'Revive':p.level<251?'Super Revive':'Hyper Revive'
 return {minutes:(b.at-a.at)/60000,level:p.level,ultra:used('ultra'),hyper:used('hyper'),
  legacy:null,revive:a.reviveName===b.reviveName&&b.reviveName===reviveName?used('revive'):null}
}
