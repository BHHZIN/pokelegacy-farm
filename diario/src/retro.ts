import {newSession,type Session,type Profile} from './model'
import type {Recovery,Pilot} from './liveEngine'

// Uma recuperação tem um único lançamento, mesmo ao alternar Windows e Brave.
export function entry(p:Profile,r:Recovery):Session {
 const start=r.firstKill??0
 return newSession(p,{
  id:r.id,sourceKey:r.id,source:'extrato',date:new Date(r.from).toISOString(),
  mode:'offline',minutes:r.seconds/60,start,end:start+r.kills,level:null,
  pokemon:r.pokemon,route:r.route,xp:r.xp,balance:r.balance,
  xpRate:r.xp===null?null:r.xp*3600/r.seconds,
  gold:r.balance===null?null:r.balance*3600/r.seconds,
  note:'Retorno do segundo plano. Diferença de totais do Analisador até '+new Date(r.to).toLocaleString('pt-BR')+'. Ganhos lançados uma única vez nesta linha.'
 })
}
export function mergeReturns(p:Profile,pilot:Pilot,rows:Recovery[]) {
 const existing=p.sessions.filter(s=>s.sourceKey?.startsWith('recovery-'))
 const added:Session[]=[]
 for(const r of rows){
  if([...existing,...added].some(s=>s.id===r.id||s.sourceKey===r.id||
    (r.firstKill!=null&&r.xp!=null&&s.route===r.route&&s.pokemon===r.pokemon&&s.start===r.firstKill&&s.end===r.firstKill+r.kills&&s.xp===r.xp&&s.minutes===r.seconds/60&&Math.abs(Date.parse(s.date)-r.from)<r.seconds*1000)))continue
  added.push(entry(p,r))
 }
 return {...p,pilot,sessions:added.length?[...added.reverse(),...p.sessions]:p.sessions}
}
export function totals(p:Profile){
 const pilot=p.pilot
 const rows=p.sessions.filter(s=>s.sourceKey?.startsWith('recovery-'+p.id+'-'+pilot?.startedAt+'-'))
 const active=[...(pilot?.sessions??[]).map(s=>p.sessions.find(x=>x.id===s.id)??s)]
 const free=p.sessions.filter(s=>s.sourceKey?.startsWith('free-'+p.id+'-')&&Date.parse(s.date)>=(pilot?.startedAt??0)&&!s.cumulative)
 const freeKills=free.reduce((n,s)=>n+s.end-s.start,0)+(p.continuous?.kills??0)
 const returns=rows.reduce((n,s)=>n+s.end-s.start,0)
 const xp=rows.reduce((n,s)=>n+(s.xp??0),0)
 return {returns,xp,partial:rows.some(s=>s.xp==null),kills:returns+freeKills+(pilot?.accumulated.kills??0)+active.reduce((n,s)=>n+s.end-s.start,0)}
}
