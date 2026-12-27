import {Study} from './ShinyLab'
import {shinyWindow} from './shinyWindow'
import {useState,useEffect} from 'react'
import {activeHunt,stamp,targetReading} from './observations'
import {Sparkles, ShieldCheck, Target, Plus} from 'lucide-react'
import type {Shiny,ViewProps} from './model'
import {gen,fmt,humanDate} from './data'
import {localDate} from './economy/types'
import {coverage} from './economy/core'
import {records} from './strategy'
const tiers=[400,600,700,1600,2400,9100,20930,58600]
const names=['T7 a T5','T4','T3','T2','T1','Super raro','Ultra raro','Lendário']
export const norm=(s:string)=>s.trim().toLocaleLowerCase('pt-BR')
export function readLog(t:string,species:string):Shiny{
 const digits=(v?:string)=>v?Number(v.replaceAll('.','')):null
 const points=t.match(/(?:brokes|quebras)\s*:?\s*([\d.]+)\s*\/\s*([\d.]+)/i)
 const reverse=t.match(/([\d.]+)\s*\/\s*([\d.]+)\s*(?:brokes|quebras)\b/i)
 const detected=t.match(/(?:^|\n)\s*Shiny\s+([\p{L} .’'♀♂-]+?)\s+[\d.]+\s*\/\s*[\d.]+\s*brokes/iu)?.[1]
 const match=points??reverse
 const name=detected??(/#282\b|\bGardevoir\b/i.test(t)?'Gardevoir':reverse?'':species)
 return {id:gen(),date:localDate(),species:name,limit:digits(match?.[2])??(norm(name)==='gardevoir'?9100:0),points:digits(match?.[1]),encounters:digits(t.match(/encontros shiny\s*:?\s*([\d.]+)/i)?.[1]),missed:null,catches:digits(t.match(/capturas shiny\s*:?\s*([\d.]+)/i)?.[1])??0,attempts:null,note:''}
}
export function shinySlice(s:Shiny,history:Shiny[]){
 const other=history.filter(x=>norm(x.species)===norm(s.species)&&x.id!==s.id&&x.date<=s.date).sort((a,b)=>b.date.localeCompare(a.date))[0]
 if(s.points==null||other?.points==null||s.catches!==other.catches||other.limit!==s.limit||other.points>s.points)return null
 return s.points-other.points
}
export default function ShinyView({profile:p,update,incoming,clearIncoming,notify}:ViewProps){
 const [entry,set]=useState<Shiny|null>(incoming?readLog(incoming,p.species):null)
 const [error,warn]=useState('')
 const [del,ask]=useState('')
 const list=p.shiny.slice().sort((a,b)=>b.date.localeCompare(a.date))
 const s=list.find(x=>norm(x.species)===norm(p.species))
 const [now,tick]=useState(Date.now)
 useEffect(()=>{const id=setInterval(()=>tick(Date.now()),15000);return()=>clearInterval(id)},[])
 const sample=activeHunt(p,now)
 const reading=targetReading(p)
 const cycle=sample&&!sample.stale?shinyWindow(sample.bonuses):null
 const need=s&&s.limit>=2400?2:1
 const {rows}=coverage(p.economy,p.level,records(p)[0])
 const reference=p.economy.ledger.every(m=>m.id==='initial-gengar')
 const legacy=reference?null:rows[3].qty,ultra=p.bag?.ultra??(reference?null:rows[0].qty)
 const finish=()=>{set(null);clearIncoming();warn('')}
 function submit(){
  if(!entry)return
  const x={...entry,species:entry.species.trim()}
  if(!x.species||!x.limit||!x.date||x.points!=null&&x.points>x.limit||x.encounters!=null&&(x.catches>x.encounters||(x.attempts??0)+(x.missed??0)>x.encounters))return warn('Confira espécie, limite, avistamentos e tentativas.')
  if(p.shiny.some(z=>z.id!==x.id&&norm(z.species)===norm(x.species)&&x.date===z.date&&x.points===z.points&&x.catches===z.catches&&x.encounters===z.encounters&&x.stones===z.stones))return warn('Esta leitura já está salva.')
  const changed=shinySlice(x,p.shiny)
  if(x.sessionId&&p.shiny.some(z=>z.id!==x.id&&z.sessionId===x.sessionId))return warn('Já existe uma leitura vinculada a essa sessão.')
  update({shiny:[x,...p.shiny.filter(z=>z.id!==x.id)],sessions:p.sessions.map(r=>r.id===x.sessionId?{...r,brokeDelta:changed,goalMax:x.limit,verified:false}:r)})
  notify('Leitura registrada'+(x.sessionId&&changed==null?' · confirme os pontos do trecho em Rotas.':'.'))
  finish()
 }
 return <div className="stack">
 <div className="card stack">
  <div className="between"><h2><Sparkles/> {p.species} shiny</h2><button className="primary" onClick={()=>set({...readLog('',p.species),limit:s?.limit??(norm(p.species)==='gardevoir'?9100:0),catches:s?.catches??0})}><Plus/>Nova leitura</button></div>
  <div className="fields">
   <div className="inset stack"><b>Próximo shiny · qualquer espécie</b>
    <strong>{cycle?('Até '+cycle+' abates elegíveis por ciclo'):'Sem leitura dos bônus'}</strong>
    {cycle&&sample&&<small>{sample.route} · {new Date(sample.at).toLocaleString('pt-BR')} · {sample.bonuses.split(' · ').filter(t=>/shiny/i.test(t)).join(' · ')}</small>}
    <small>Estimativa desde o último encontro, com bônus constantes. Cada shiny visto reinicia o ciclo. O jogo oculta quantos abates faltam.</small>
   </div>
   <div className="inset stack"><b>Pedra Shiny · {p.species}</b>
    {s&&<strong>{s.stones==null?'Estoque desconhecido':s.stones>=need?'Meta atingida':('Faltam '+(need-s.stones)+' de '+need)} · meta de evolução {need}</strong>}
    {s?.stones!=null&&<progress aria-label="Pedras para evolução" max={need} value={Math.min(need,s.stones)}/>}
    <small>Para evoluções disponíveis, derrote a espécie de destino em versão shiny. O drop é raro e sem prazo conhecido. Registre o estoque em Nova leitura.</small>
   </div>
  </div>
  <b>Garantia de captura · {p.species}</b>
  <div className="fields">{[['Encontros',s?.encounters],['Tentativas',s?.attempts],['Sem bola',s?.missed],['Capturas',s?.catches]].map(([k,v])=><div className="inset" key={k}><small>{k}</small><strong className="metric">{fmt(v as number)}</strong></div>)}</div>
  {reading?.points!=null?<><progress max={reading.limit} value={reading.points}/><p>{fmt(reading.points)} de {fmt(reading.limit)} pontos · {reading.points===reading.limit?'Próxima bola forte com captura garantida.':'Faltam '+fmt(reading.limit-reading.points)+' pontos para a garantia.'} · {stamp(reading.at)}</p></>:<p>A garantia depende das bolas quebradas. Informe os pontos exibidos na ficha da espécie no Legacy Log quando ela estiver liberada.</p>}
  <small>Avistamentos não equivalem a bolas quebradas. Cada falha com Ultra soma 1 e com Legacy soma 2. Uma captura reinicia a contagem da espécie.</small>
 </div>
 <Study p={p} update={update}/>
 {entry&&<section className="card stack"><div className="between"><h2>Leitura do Legacy Log</h2><button onClick={finish}>Cancelar</button></div>
 {incoming&&<details><summary>Conferir dados lidos</summary><pre>{incoming.slice(0,4000)}</pre></details>}
 <p>Informe os totais da espécie, não o total de toda a conta. Deixe em branco o que o jogo ainda não informou.</p>
 <form className="stack" onSubmit={e=>{e.preventDefault();submit()}}><div className="fields">
 <label>Espécie<input required value={entry.species} onChange={e=>set({...entry,species:e.target.value})}/></label>
 <label>Data<input type="date" required value={entry.date} onChange={e=>set({...entry,date:e.target.value})}/></label>
 <label>Limite de brokes<select required value={entry.limit||''} onChange={e=>set({...entry,limit:Number(e.target.value)})}><option value="">Escolha a categoria</option>{tiers.map((t,i)=><option value={t} key={t}>{names[i]} · {fmt(t)}</option>)}</select></label>
 {(['points','encounters','attempts','missed','catches'] as const).map((k,i)=><label key={k}>{['Brokes atuais','Encontros','Tentativas','Sem bola','Capturas'][i]}<input type="number" min={0} required={k==='catches'} value={entry[k]??''} onChange={e=>set({...entry,[k]:e.target.value===''?null:+e.target.value})}/></label>)}
 <label>Pedras Shiny em estoque para esta espécie<input type="number" min={0} value={entry.stones??''} onChange={e=>set({...entry,stones:e.target.value===''?undefined:+e.target.value})}/></label>
 <label>Sessão correspondente<select value={entry.sessionId??''} onChange={e=>set({...entry,sessionId:e.target.value||undefined})}><option value="">Sem vínculo</option>{records(p).map(r=><option value={r.id} key={r.id}>{r.route} · {humanDate(r.date)} · {r.end} abates</option>)}</select></label>
 </div><label>Nota<input value={entry.note} onChange={e=>set({...entry,note:e.target.value})}/></label>
 {entry.sessionId&&<p>O vínculo leva a diferença desde a última leitura para o teste em Rotas. Se houve captura ou faltar uma leitura, revise os pontos manualmente.</p>}
 {error&&<p role="alert">{error}</p>}<div><button className="primary">Salvar leitura</button></div></form></section>}
 <section className="card stack"><h2><ShieldCheck/>Reserva para shiny</h2><p><b>Legacy Balls · {legacy==null?"sem leitura":fmt(legacy)+" (manual)"}</b> · <b>Ultra Balls · {fmt(ultra)}</b> {p.bag?stamp(p.bag.at):" (manual)"}. As Ultra também atendem capturas comuns.</p>
 <small>Confira “Capturar TODO shiny” e “Troca automática de Ball” com Ultra na primeira posição do Helper. O diário não altera essas regras.</small></section>
 <section className="card stack"><h2><Target/>Histórico por espécie</h2>
 {list.length===0?<p>Registre a primeira leitura para começar.</p>:list.map(x=><div className="between itemRow" key={x.id}><div><b>{x.species} · {humanDate(x.date)}</b><p>{fmt(x.encounters)} encontros · {fmt(x.points)} / {fmt(x.limit)} pontos · {x.catches} capturas · {x.stones??"—"} pedras</p><small>{x.note}</small></div>
 <div className="row">{p.species!==x.species&&<button onClick={()=>update({species:x.species})}>Definir alvo</button>}<button onClick={()=>set(x)}>Revisar</button><button className="danger" onClick={()=>{if(del!==x.id)return ask(x.id);update({shiny:p.shiny.filter(y=>x.id!==y.id)});ask('');finish()}}>{del===x.id?'Confirmar remoção':'Remover'}</button></div></div>)}</section></div>
}
