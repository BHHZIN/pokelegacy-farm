import {useState} from 'react'
import {CircleCheck,Clock3,MapPin,RefreshCw,Swords,Target,Trophy} from 'lucide-react'
import type {Profile,ViewProps} from '../model'
import {dailyToday,huntToday,huntSettings,difficulties,syncState,dateBR,type DailyRow,type HuntKind,type HuntDifficulty} from '../routines'
import {destinations} from '../routePlanner'
import {stamp} from '../observations'
import {collecting} from '../policy'
import {fmt} from '../data'
import './daily.css'

const labels={kill:'Abate',capture:'Captura'}
const levels=['easy','medium','hard'] as const
const routesFor=(mask:number)=>destinations.filter((_,i)=>mask&(1<<i)).map(x=>x.name)
const time=(at:number)=>new Date(at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})
function Meter({row}:{row:DailyRow}){
 const match=row.progress.replaceAll('.','').match(/^(\d+)\s*\/\s*(\d+)$/)
 if(!match||!+match[2])return <small>{row.done?'Concluída':'Sem contagem na última leitura'}</small>
 const current=+match[1],total=+match[2]
 return <div className="day-meter">
  <progress aria-label={row.title} max={total} value={Math.min(current,total)}/>
  <strong>{fmt(current)} / {fmt(total)}</strong>
 </div>
}
export default function MissionScripts({p,update,now}:{p:Profile;update:ViewProps['update'];now:number}){
 const r=p.routines??{},hunt=huntToday(p,now),pass=dailyToday(p,now),settings=huntSettings(p,now)
 const [pending,ask]=useState<{kind:HuntKind;mode:HuntDifficulty;day:string}|null>(null)
 const goals=p.contracts&&now-p.contracts.at<150000?p.contracts.goals:null
 const waiting=!!r.readAt&&now-r.readAt<45000&&(!hunt||hunt.at<r.readAt)
 const connected=collecting(p)&&p.report?.receipt?.tasks===true&&now-p.report.receipt.at<45000
 const fresh=connected&&!!hunt&&now-hunt.at<420000
 function save(kind:HuntKind,mode:HuntDifficulty){
  if(dateBR(Date.now())!==settings.day){ask(null);return}
  update({routines:{...r,huntDaily:{...settings,[kind]:mode},readAt:Date.now()}})
  ask(null)
 }
 return <div className="day-view">
  <div className="between">
   <div><h2>Missões diárias</h2><small>{settings.day} · Renovam à meia-noite de Brasília{hunt?' · Leitura às '+time(hunt.at):''}</small></div>
   <button disabled={!connected||waiting} onClick={()=>update({routines:{...r,readAt:Date.now()}})}><RefreshCw size={15}/>{waiting?'Atualizando…':'Atualizar do jogo'}</button>
  </div>
  {!connected&&<small role="status">{syncState(p,now)} · Confira a coleta e a opção de missões no Gardevoir.</small>}
    {p.strategy.mode==='shiny'&&p.routines?.shiny!==false&&<small>Base shiny · {p.routines?.shiny?destinations[p.routines.target??0].species:p.species}. As diárias aceitas têm prioridade em desvios de até 15 min e alternam com a base.</small>}
  <div className="day-grid">{(['kill','capture'] as const).map(kind=>{
   const row=hunt?.rows.find(x=>x.kind===kind)
   const Icon=kind==='kill'?Swords:Target
   const label=labels[kind],paused=settings[kind]==='off',selected=!!row?.progress||row?.done
   const requested=!paused&&settings[kind]!=='watch'&&!selected
   const pendingHere=pending?.kind===kind&&pending.day===settings.day
   const routes=row?routesFor(row.mask):[]
   const uncertain=!!row?.title.includes('Escolha enviada')
   const prompt=kind==='kill'?'Derrote o Pokémon sorteado.':'Capture o Pokémon sorteado.'
   const state=paused?'Pausada':!row?'Aguardando leitura':row.claimed?'Resgatada':row.done?'Pronta para resgate':selected?'Em andamento':requested||uncertain?'A confirmar':'Escolha a dificuldade'
   return <section key={kind} aria-label={'Missão de '+label} className={'card day-card '+kind}>
    <div className="between"><h3><span className="day-icon"><Icon size={19}/></span>{label}</h3>
     <span className={'day-state '+(selected&&!paused?'active':'')}>{state}</span></div>
    {selected&&row?<div className="day-target">
     <strong>{row.title.replace(/^(Abate|Captura)\s*·\s*/i,'')}</strong>
     <Meter row={row}/>
     {row.difficulty&&<small>Dificuldade · {row.difficulty}</small>}
     {row.done?<small>{row.claimed?'Recompensa recebida no jogo.':'Resgate a recompensa no jogo.'}</small>:
      <small><MapPin size={14}/> {routes.length?routes.join(' · '):row.locations?.join(' / ')||'Consulte Onde encontrar no jogo.'}</small>}
    </div>:paused?<p>O Diário não vai escolher uma missão nem mudar de rota para este objetivo.</p>:
    requested||uncertain?<div><b>{requested?difficulties[settings[kind]]+' · aguardando o jogo':'Confirmação em andamento'}</b><p>O alvo aparece quando o jogo confirmar o sorteio.</p></div>:
    <><p>{prompt} A espécie aparece após a confirmação.</p>
     <div className="day-levels">{levels.map(level=>{
      const option=row?.options?.[level]
      return <button key={level} disabled={!fresh||!row||option?.locked} aria-label={label+' · '+difficulties[level]} aria-pressed={pendingHere&&pending.mode===level} onClick={()=>ask({kind,mode:level,day:settings.day})}>
       <b>{difficulties[level]}</b><small>{option?.locked?'Bloqueada':option?fmt(option.amount)+' '+(kind==='kill'?'abates':option.amount===1?'captura':'capturas'):'Ver no jogo'}</small>
      </button>
     })}</div></>}
    {pendingHere&&!paused&&!selected&&!requested&&!uncertain&&<div className="day-confirm">
     <b>{label} · {difficulties[pending.mode]}</b>
     <p>A opção gratuita vale só para hoje. Após confirmar, você não poderá trocar a dificuldade até meia-noite.</p>
     <div className="row"><button className="primary" disabled={!fresh||dateBR(Date.now())!==pending.day} onClick={()=>save(kind,pending.mode)}>Confirmar {label.toLowerCase()}</button><button onClick={()=>ask(null)}>Cancelar</button></div>
    </div>}
    <div className="day-foot"><small>{paused?'Automação pausada':!fresh?'Aguardando leitura atual':selected?'Progresso do jogo':'Sorteio pelo jogo'}</small>
     <button className="textLink" onClick={()=>save(kind,paused?'watch':'off')}>{paused?'Retomar':'Pausar'} {label.toLowerCase()}</button></div>
   </section>
  })}</div>
  <section className="card day-pass">
   <div className="between"><h3><Trophy size={18}/> Diárias do Passe</h3>
    <div className="row"><small>{pass?pass.rows.filter(x=>x.done).length+' de '+pass.rows.length+' concluídas · '+time(pass.at):r.daily?'Aguardando leitura':'Pausadas'}</small>
    <button onClick={()=>update({routines:{...r,daily:!r.daily}})}>{r.daily?'Pausar Passe':'Ativar Passe'}</button></div></div>
   {r.daily&&pass&&<div className="day-pass-list">{[...pass.rows].sort((a,b)=>Number(a.done)-Number(b.done)).map((row,i)=>{
    const [name,...rest]=row.title.split(' · '),routes=routesFor(row.mask)
    return <div className={'day-entry'+(row.done?' complete':'')} key={i}>
     {row.done?<CircleCheck size={18}/>:<Clock3 size={18}/>}
     <div><b>{name}</b><small>{rest.join(' · ')}{row.done?' · Concluída':routes.length?' · '+routes.join(', '):/\bUse\b/i.test(row.title)?' · Manual':''}</small></div><Meter row={row}/>
    </div>
   })}</div>}
  </section>
  <section className="card between day-contracts"><div><h3>Contratos de caça</h3><small>{r.contracts===false?'Pausados':goals==null?'Sem leitura recente':routesFor(goals).join(' · ')||'Nenhum contrato nas rotas configuradas'}{goals!=null&&p.contracts?' · '+stamp(p.contracts.at):''}</small></div>
   <button onClick={()=>update({routines:{...r,contracts:r.contracts===false}})}>{r.contracts===false?'Ativar contratos':'Pausar contratos'}</button>
  </section>
 </div>
}
