import { useState, type FormEvent } from 'react'
import type { Profile, ViewProps } from '../model'
import { brasilia, fromBrasilia, localDate, nextDay, shortDate } from './engine'

type Votes = Profile['votes']
type Vote = NonNullable<Votes>[number]
const names = { primeiro:'1º pacote', segundo:'2º pacote', extra:'Extra' } as const
const hour = 3_600_000
const gameGap = 11.5 * hour
const siteGap = 12 * hour
const ms = (v:Vote) => Date.parse(v.time)
const sorted = (votes:Votes) => (votes ?? []).filter(v=>Number.isFinite(ms(v))).sort((a,b)=>ms(b)-ms(a))
const when = (at:number,now:number) => at<=now?'agora':shortDate(at)

export function votePlan(votes:Votes, now=Date.now()){
 const rows=sorted(votes).filter(v=>ms(v)<=now)
 const paid=rows.filter(v=>v.kind!=='extra')
 const today=localDate(now)
 const midnight=nextDay(today)
 const last=paid[0]
 const first=paid.find(v=>v.kind==='primeiro')
 const top=rows.find(v=>v.site==='TopIdle')
 const nextTop=top?ms(top)+siteGap:0
 const afterLast=last?ms(last)+gameGap:0
 const paidToday=paid.filter(v=>localDate(ms(v))===today)
 const waitingSecond=paidToday.length===1&&last?.kind==='primeiro'
 const second=waitingSecond&&afterLast<midnight
 const nextFirst=Math.max(paidToday.length?midnight:0,first?ms(first)+siteGap:0,afterLast)
 const game=second?afterLast:nextFirst
 const topMissed=waitingSecond&&Math.max(afterLast,nextTop)>=midnight
 const topAt=topMissed?Math.max(nextTop,nextFirst):Math.max(nextTop,game)
 const cycle=last?(second?last.cycle:last.cycle%7+1):null
 return {game,topAt,nextTop,cycle,second,topMissed,paidToday:paidToday.length,
  blessingUntil:last?ms(last)+hour:0, latest:rows[0],day:last?.cycle}
}

export function voteSummary(votes:Votes, now=Date.now()):string{
 const p=votePlan(votes,now)
 if(!p.day)return 'Confira a Central de Votos · Brasília'
 const kind=p.second?'2º':'1º'
 return (p.game<=now?'Confira o '+kind+' pacote na Central':kind+' pacote · '+shortDate(p.game))+' (Brasília)'
}

export function checkVote(votes:Votes,v:Vote,now=Date.now()):string{
 const at=ms(v)
 if(!Number.isFinite(at)||at>now)return 'Informe um horário já ocorrido, em Brasília.'
 if(!Number.isInteger(v.cycle)||v.cycle<1||v.cycle>7)return 'Confira o dia do ciclo na Central.'
 const history=sorted(votes)
 if(history.some(x=>x.id===v.id||(x.site===v.site&&ms(x)===at)))return 'Este voto já está no histórico.'
 if(history.length&&ms(history[0])>at)return 'Use a ordem cronológica dos votos. Para corrigir, desfaça o último registro.'
 const p=votePlan(votes,at)
 if(v.site==='TopIdle'&&p.nextTop>at)return 'Confira a espera de 12 horas do TopIdle.'
 if(v.kind==='extra')return ''
 if(v.kind==='segundo'&&p.paidToday===0)return 'Registre primeiro o 1º pacote deste dia.'
 if((v.kind==='primeiro'&&p.paidToday>0)||p.paidToday>=2)return 'Pacote já anotado neste dia. Confira se foi voto extra.'
 if(p.game>at || (v.kind==='segundo'&&!p.second))return 'Confira o intervalo dos pacotes na Central de Votos.'
 if(p.cycle!==null&&v.cycle!==p.cycle)return 'O histórico indica o dia '+p.cycle+' do ciclo. Confira o registro anterior.'
 return ''
}

type Props=Pick<ViewProps,'profile'|'update'|'notify'>&{now:number}
export default function ManualVotes({profile,update,notify,now}:Props){
 const rows=sorted(profile.votes)
 const plan=votePlan(rows,now)
 const [time,setTime]=useState('')
 const [site,setSite]=useState<Vote['site']>('TopIdle')
 const [kind,setKind]=useState<Vote['kind']|''>('')
 const [day,setDay]=useState('')
 const [error,setError]=useState('')
 const [removing,setRemoving]=useState(false)
 const at=time?fromBrasilia(time):now
 const observed=votePlan(rows,Number.isFinite(at)?at:now)
 const selected=kind||(observed.paidToday>=2?'extra':observed.paidToday===1?'segundo':'primeiro')
 const cycle=day?Number(day):(selected==='extra'?observed.day:observed.cycle)??1
 const reset=()=>{setTime('');setDay('');setKind('');setError('');setRemoving(false)}
 function save(e:FormEvent){
  e.preventDefault()
  const instant=fromBrasilia(time||brasilia(now))
  if(!Number.isFinite(instant))return setError('Confira o horário informado.')
  const vote:Vote={id:crypto.randomUUID(),site,kind:selected,time:new Date(instant).toISOString(),cycle}
  const why=checkVote(rows,vote,Date.now())
  if(why)return setError(why)
  update({votes:[vote,...rows]});reset();notify('Anotação salva apenas neste perfil.')
 }
 return <details className="card">
  <summary>Votos manuais · <span aria-live="polite">{voteSummary(rows,now)}</span></summary>
  <div className="stack" style={{marginTop:14}}>
   <div className="ms-hint">
    <div className="between"><b>{plan.paidToday}/2 pacotes anotados hoje</b>
     <small>Próximo dia do ciclo · {plan.cycle?plan.cycle+' de 7':'confira na Central'}</small>
    </div>
    <p>TopIdle · {plan.nextTop?'confira '+when(plan.topAt,now):'sem histórico, confira a Central'}.
     {plan.topMissed?' O 2º pacote não cabe mais hoje pelo TopIdle.':''} IdleRank · confira a espera no próprio site.</p>
    {plan.blessingUntil>now&&<small>Bênção estimada até {shortDate(plan.blessingUntil)}. Não vale para shiny nem lendário.</small>}
   </div>
   <small>Horários estimados pelo histórico local em Brasília. A Central de Votos do jogo confirma a disponibilidade. Os dois sites compartilham até dois pacotes por dia. A espera entre pacotes é de pelo menos 11h30. O TopIdle e o primeiro pacote têm intervalo de 12h. O dia vira à meia-noite.</small>
   <p>Na regra consultada, os 14 pacotes do ciclo completo dão um Bilhete Shiny adicional. As 1.000 LC são o prêmio do primeiro colocado no ranking de 30 dias. O diário não contabiliza esse prêmio como receita prevista.</p>
   <form className="stack" onSubmit={save}>
    <div className="fields">
     <label>Site<select value={site} onChange={e=>setSite(e.target.value as Vote['site'])}><option>TopIdle</option><option>IdleRank</option></select></label>
     <label>Recebido no jogo<select value={selected} onChange={e=>{setKind(e.target.value as Vote['kind']);setDay('')}}>{(Object.keys(names) as Vote['kind'][]).map(k=><option key={k} value={k}>{names[k]}</option>)}</select></label>
     <label>Dia do ciclo<select value={cycle} onChange={e=>setDay(e.target.value)}>{[1,2,3,4,5,6,7].map(x=><option key={x} value={x}>{x} de 7</option>)}</select></label>
     <label>Horário de Brasília<input type="datetime-local" required value={time||brasilia(now)} max={brasilia(now)} onChange={e=>setTime(e.target.value)}/></label>
    </div>
    <small>Registre apenas votos já confirmados no jogo. O 1º pacote avança o ciclo. O 2º mantém o dia. Extras não geram pacote nem Bênção. O registro não vota nem credita prêmios.</small>
    {error&&<p className="ms-warning" role="alert">{error}</p>}
    <div className="between"><button className="primary">Registrar voto já feito</button>
     {rows.length>0&&!removing&&<button type="button" onClick={()=>setRemoving(true)}>Desfazer último registro</button>}
    </div>
   </form>
   {removing&&<div className="row"><b>Apagar a última anotação local?</b><button onClick={()=>{update({votes:rows.slice(1)});reset()}}>Sim, apagar</button><button onClick={reset}>Cancelar</button></div>}
   {rows.length>0&&<div className="scroll"><table><thead><tr><th>Últimos 14 registros</th><th>Site</th><th>Tipo</th><th>Dia</th></tr></thead>
    <tbody>{rows.slice(0,14).map(v=><tr key={v.id}><td>{shortDate(ms(v))}</td><td>{v.site}</td><td>{names[v.kind]}</td><td>{v.cycle}/7</td></tr>)}</tbody>
   </table></div>}
  </div>
 </details>
}
