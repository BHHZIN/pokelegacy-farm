import type {Profile} from './model'
import type {Sample} from './liveEngine'
import type {Continuous} from './continuous'
import {destinations} from './routePlanner'

export const duration=600
const period=7200000
export type Observation={seconds:number;net:number;kills:number;rate:number|null;completedAt:number}
export type GoldTests={account:string;profile:string;start:number;last:number;bonuses:string;band:number;rows:Observation[]}
const band=(level:number)=>level<=150?1:level<=250?2:3
const blank=():Observation=>({seconds:0,net:0,kills:0,rate:null,completedAt:0})

export function validTests(t:GoldTests,p:Profile){
 return !!t&&t.account===p.name&&t.profile===p.id&&Number.isSafeInteger(t.start)&&t.start>0&&
  Number.isSafeInteger(t.last)&&t.last>=t.start&&[1,2,3].includes(t.band)&&typeof t.bonuses==='string'&&
  Array.isArray(t.rows)&&t.rows.length===destinations.length&&t.rows.every(r=>r&&
   [r.seconds,r.kills,r.completedAt].every(n=>Number.isSafeInteger(n)&&n>=0)&&Number.isSafeInteger(r.net)&&
   (r.rate===null?r.seconds<duration&&r.completedAt===0:r.seconds>=duration&&r.kills>0&&r.completedAt>=t.start&&r.completedAt<=t.last&&r.rate===Math.round(r.net*3600/r.seconds)))
}
function delta(a:Sample,b:Sample){
 if(a.balance!=null&&b.balance!=null)return b.balance-a.balance
 if(a.loot==null||b.loot==null||a.care==null||b.care==null||a.capture==null||b.capture==null)return null
 return (b.loot-a.loot)-(b.care-a.care)-(b.capture-a.capture)
}

// Acompanhar somente diferenças que follow já aceitou. Nunca cria sessões ou crédito no caixa.
export function recordTest(p:Profile,run:GoldTests|undefined,previous:Continuous|undefined,next:Continuous,s:Sample){
 if(p.strategy.mode!=='economy'||p.autoRoutes===false||!(p.freeOnly||p.pilot?.index===6))return undefined
 if(!s.active||s.account!==p.name||next.baseline!==s||s.at<=(run?.last??0))return run
 const i=destinations.findIndex(d=>s.route===d.name&&s.pokemon===d.lead)
 if(i<0||!s.bonuses.trim())return run
 const bonuses=s.bonuses.trim()
 if(!run||run.account!==p.name||run.profile!==p.id||run.band!==band(s.level)||run.bonuses!==bonuses||s.at-run.start>=period){
  return {profile:p.id,account:p.name,start:s.at,last:s.at,band:band(s.level),bonuses,rows:destinations.map(blank)}
 }
 const a=previous?.baseline
 const state={...run,last:s.at}
 if(!a||previous.first!==next.first||a.at<run.last||previous.account!==p.name||previous.profileId!==p.id||
  a.route!==s.route||a.pokemon!==s.pokemon||!a.active||a.account!==s.account||next.elapsed<=previous.elapsed)return state
 const seconds=next.elapsed-previous.elapsed,kills=next.kills-previous.kills
 const net=delta(a,s)
 if(net==null||!Number.isSafeInteger(net)||kills<=0||seconds!==s.seconds-a.seconds||kills!==s.kills-a.kills)return state
 const old=run.rows[i]
 const row={...old,seconds:old.seconds+seconds,kills:old.kills+kills,net:old.net+net}
 if(row.seconds>=duration){
  row.rate=Math.round(row.net*3600/row.seconds)
  if(!row.completedAt)row.completedAt=s.at
 }
 const rows=run.rows.slice()
 rows[i]=row
 return {...state,rows}
}
