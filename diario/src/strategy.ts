import {sessionGain} from './economy/core'
import {balance,reserve} from './economy/core'
import {recommendation} from './policy'
import {fmt} from './data'
import type {Profile,Session} from './model'
export {base,activeWeights} from './policy'
export const elapsed=(s:Session)=>s.minutes+s.pause
export function records(p:Profile){
 return p.sessions.filter(s=>!s.cumulative).sort((a,b)=>b.date.localeCompare(a.date))
}
export function byRoute(p:Profile){
 const routes=new Map<string,{min:number;net:number;xp:number;timeXP:number;count:number;seed:boolean}>()
 for(const s of records(p)){
  if(s.source==='exemplo')continue
  const a=routes.get(s.route)??{min:0,net:0,xp:0,timeXP:0,count:0,seed:false}
  if(s.balance!=null){a.min+=elapsed(s);a.net+=s.balance}
  else if(s.gold!=null&&s.source!=='extrato'){a.min+=elapsed(s);a.net+=s.gold*s.minutes/60}
  if(s.xp!=null||s.xpRate!=null){a.xp+=s.xp??(s.xpRate!*s.minutes/60);a.timeXP+=elapsed(s)}
  a.count++
  routes.set(s.route,a)
 }
 return Array.from(routes,([route,a])=>({route,...a,rate:a.min?a.net*60/a.min:null,xpRate:a.timeXP?a.xp*60/a.timeXP:null})).sort((a,b)=>(b.rate??-Infinity)-(a.rate??-Infinity))
}
export function rates(p:Profile,s:Session){
 const l=sessionGain(p.economy,s.id)
 const k=60/elapsed(s)
 const hi=l?.complete?l.high:l?null:s.gain
 const lo=l?.complete?l.low:l?null:s.gain
 const big=l?.jackpot??s.jackpot,bigLow=l?.jackpotLow??s.jackpot
 const pct=s.brokeDelta!=null && s.goalMax && s.goalMax>0?100*s.brokeDelta/s.goalMax*k:null
 const xp=s.xp==null?null:s.xp*k
 const percent=s.progress==null?null:s.progress*k
 return {low:lo==null||bigLow==null?null:(lo-bigLow)*k,high:hi==null||big==null?null:(hi-big)*k,full:lo==null?null:lo*k,pct,xp,percent,ledger:!!l}
}
export function scores(p:Profile,s:Session,goals:number[],w:number[]){
 const r=rates(p,s)
 if([r.low,r.high,r.full,r.pct,r.xp,r.percent].some(n=>n==null||!Number.isFinite(n))||goals.some(n=>n<=0))return null
 const shiny=r.pct!/goals[1]*w[1],power=(r.xp!/goals[2]+r.percent!/goals[3])/2*w[2]
 const total=(n:number)=>n/goals[0]*w[0]+shiny+power
 return {low:total(r.low!),high:total(r.high!),full:total(r.full!),eco:r.low!/goals[0]*w[0],shiny,power}
}
function grade(s:Session){return !s.level?0:s.level<=150?1:s.level<=250?2:3}
function invalidPair(a:Session,b:Session){
 if(!a.verified||!b.verified)return 'Confirme os dados das duas sessões.'
 if([a,b].some(x=>x.cumulative||x.source==='exemplo'||x.mode==='misto'||x.mode==='desconhecido'||x.reviveKind==='misto'||!x.bonuses.trim()||!x.pokemon.trim()||!grade(x)||!x.date.includes('T')||!Number.isFinite(Date.parse(x.date))))return 'Informe início com hora, bônus, nível, equipe e modo de cada sessão. Exclua trechos mistos.'
 if(a.mode!==b.mode||a.bonuses.trim()!==b.bonuses.trim()||grade(a)!==grade(b))return 'Bônus, faixa de Revive ou modo incompatíveis.'
 if([a,b].some(x=>x.sourceKey?.startsWith('live-') ? x.minutes<60||x.minutes>62.5 : Math.abs(x.minutes-60)>1/60))return 'Use trechos de uma hora por rota.'
 return ''
}
function overlaps(a:Session,b:Session){
 return Date.parse(a.date)<Date.parse(b.date)+60000*elapsed(b)&&Date.parse(b.date)<Date.parse(a.date)+60000*elapsed(a)
}
export function evaluate(p:Profile){
 const c=p.strategy,w=recommendation(p).weights
 const pairs=[1,2,3].map(n=>{
  const choices=p.sessions.filter(s=>s.pair===n)
  const left=choices.filter(s=>s.route===c.baseRoute),right=choices.filter(s=>s.route===c.candidate)
  const a=left[0],b=right[0]
  let problem=c.baseRoute===c.candidate?'Selecione rotas diferentes.':!a||!b?'Falta um registro de cada rota.':left.length>1||right.length>1?'Use um registro por rota em cada par.':invalidPair(a,b)
  if(!problem && (overlaps(a,b)||[a,b].some(s=>p.sessions.some(t=>t.pair&&t.pair!==n&&[c.baseRoute,c.candidate].includes(t.route)&&overlaps(s,t)))))problem='Os horários dos testes se sobrepõem.'
  return {n,a,b,problem}
 })
 const first=pairs[0]
 const goals=c.goals.slice()
 if(!first.problem){
  const pair=[rates(p,first.a),rates(p,first.b)]
  const keys=['low','pct','xp','percent'] as const
  keys.forEach((key,i)=>{
   const x=pair[0][key],y=pair[1][key]
   if(!goals[i]&&x!==null&&y!==null)goals[i]=Math.max(0,(x+y)/2)
  })
 }
 const results=pairs.map(({a,b,problem,n})=>{
  const left=a?scores(p,a,goals,w):null,right=b?scores(p,b,goals,w):null
  if(!problem && (!left||!right))problem=goals.some(n=>n<=0)?'Faltam metas positivas. Calibre ou preencha os valores.':'Complete patrimônio, achado raro, pontos shiny, XP e avanço da meta.'
  if(!problem&&left&&right&&left.low<=0)problem='Referência nula ou negativa.'
  if(n>1&&!problem&&!first.problem && [a,b].some((s,i)=>{const old=i?first.b:first.a;return grade(s)!==grade(old)||s.bonuses.trim()!==old.bonuses.trim()||s.mode!==old.mode||s.pokemon!==old.pokemon||s.goalMax!==old.goalMax})) problem='Mudou a equipe, o alvo ou a condição do piloto.'
  const advantage=!problem&&left&&right?(right.low/left.high-1)*100:null
  return {a,b,n,problem,left,right,advantage,win:advantage!==null&&advantage>=20-1e-8}
 })
 const ok=results.every(x=>!x.problem)
 const yes=ok&&results[1].win&&results[2].win
 const message=!ok?'Comparação incompleta':yes?'Recomendar '+c.candidate:'Manter '+c.baseRoute
 const why=!ok?'Associe três pares independentes de uma hora. A primeira dupla calibra as metas.':yes?'Vantagem de pelo menos 20% nos dois testes, sem o maior achado de cada rota.':'Os dois testes precisam superar a referência em pelo menos 20% cada.'
 return {results,goals,w,ok,yes,message,why}
}
export function simulationLabel(s:Session){return s.sourceKey?.startsWith('recovery-')?'Retorno':s.source==='exemplo'?'Histórico inicial':s.cumulative?'Acumulado':s.pair?'Par '+s.pair:s.sourceKey?.startsWith('free-')?'Livre':fmt(s.minutes,1)+' min'}

export function readiness(p:Profile,v=evaluate(p)){
 if(!v.ok)return 'Faltam medições válidas. Registre a calibração e os dois testes antes de avaliar a expansão.'
 if(balance(p.economy).gold<reserve(p.level))return 'Recomponha a reserva do perfil antes de avaliar a expansão.'
 const first=v.results.map(r=>Date.parse(r.a.date)<Date.parse(r.b.date))
 if(first[0]===first[1]||first[1]===first[2])return 'Repita alternando a ordem de saída. A sequência atual pode favorecer uma das rotas.'
 const chosen=v.results.map(r=>v.yes?r.b:r.a)
 if(chosen.some(s=>!s.supplied))return 'Confirme a reserva e a continuidade de estoque nas três sessões da rota escolhida.'
 const gains=chosen.map(s=>rates(p,s).low!*elapsed(s)/60)
 if(gains.filter(x=>x>0).length<2 || gains.reduce((s,n)=>s+n,0)<=0)return 'O ganho conservador precisa ser positivo em dois testes e na soma dos três, sem os maiores achados.'
 return 'Critérios atingidos na rota escolhida. Avalie o próximo perfil separadamente, com equipe e metas próprias.'
}
