import MissionScripts from './MissionScripts'
import { useEffect, useState } from 'react'
import { ArrowLeftRight, Check, CheckCheck, ClipboardPaste, Flag, Gift, MapPin, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { ViewProps } from '../model'
import { creditReward, summarize } from '../economy/core'
import { agenda, categories, claimMission, count, countsFor, currentRoute, isRegionalActive, localDate, lockedReason, missionKey, newMission, shortDate, state, xpFraction } from './engine'
import { objectives, sources, type Mission, type MissionContext } from './types'
import { reviewCard } from './parse'
import { MissionEditor } from './MissionEditor'
import {routeContext,walletView} from '../observations'
import { recommendation } from '../policy'
import { DetourView } from './DetourView'
import ManualVotes from './ManualVotes'
import './missions.css'

const presets=[
 ['daily','defeat','Diária de abate'],['daily','capture','Diária de captura'],
 ['contract','defeat','Fada de Hoenn'],['contract','defeat','Psíquico de Hoenn'],
 ['contract','capture','Pesquisa de Fada'],['contract','capture','Pesquisa de Psíquico'],
 ['calendar','claim','Recompensa diária'],['pass','defeat','Missão do Passe'],
] as const
function suggestion(id:string, now:number, i:number):Mission {
 const [source,objective,title]=presets[i]
 const m=newMission(id,source,now)
 return {...m,objective,title,element:source==='contract'?(i%2?'Psíquico':'Fada'):'',
  target:objective==='capture'?(source==='contract'?3:1):m.target}
}
const outcome=(m:Mission)=>{
 const r=m.reward
 const items=[r.gold&&count(r.gold)+' gold',r.lc&&count(r.lc)+' LC',r.xp&&count(r.xp)+' XP',r.passXp&&count(r.passXp)+' XP de Passe',
 ...r.items.map(i=>count(i.qty)+'× '+i.name+(i.bound?' (conta)':''))]
 return items.filter(Boolean).join(' · ')
}
function guidance(m:Mission,ctx:MissionContext){
 if(m.source==='contract')return m.objective==='capture'?'Avança com capturas do tipo e da região.':'Avança com abates sem captura.'
 if(m.source==='daily'){
  const pct=m.difficulty==='Difícil'||m.difficulty==='Outland'
  return (m.objective==='defeat'?'Capturas do alvo também contam. ':'')+(pct?'XP pelo nível no resgate ('+count(100*xpFraction(ctx.level))+'%, salvo nível máximo).':'XP pelo nível no resgate.')
 }
 if(m.source==='calendar')return 'Retire hoje antes da virada em Brasília.'
 if(m.source==='special')return 'Só com o jogo aberto. Não ocupa vaga regional.'
 if(m.source==='log')return 'Avistamentos são encontros, não pontos por bolas quebradas.'
 if(m.objective==='ball')return 'Uma tentativa elegível conta, mesmo sem captura. Reserve Legacy para shiny.'
 return ''
}
function deadline(m:Mission,ctx:MissionContext){
 const now=ctx.now??Date.now()
 if(m.claim)return 'Resgatada em '+shortDate(m.claim.at)
 if(m.source==='daily'&&state(m,now)==='completed')return 'Resgate pendente · bloqueia a próxima deste tipo'
 if(!m.deadline)return 'Sem prazo informado'
 return (m.deadline<=now?'Venceu em ':'Até ')+shortDate(m.deadline)
}
const jump=()=>requestAnimationFrame(()=>document.getElementById('ms-main')?.scrollIntoView({block:'start'}))

type Panel={kind:'edit';value:Mission;imported:boolean}|{kind:'confirm'|'delete'|'sim';value:Mission}|null
export default function MissionsView(props:ViewProps){
 return <MissionBoard key={props.profile.id} {...props}/>
}
function MissionBoard({profile,update,incoming,clearIncoming,notify}: ViewProps){
 const [now,setNow]=useState(()=>Date.now())
 const [panel,setPanel]=useState<Panel>(null)
 const [text,setText]=useState('')
 const [showPaste,setShowPaste]=useState(false)
 const [post,setPost]=useState(false)
 const [offline,setOffline]=useState(false)
 const [history,setHistory]=useState(false)
 const [message,setMessage]=useState('')
 useEffect(()=>{
  const tick=()=>setNow(Date.now())
  const id=window.setInterval(tick,15000)
  document.addEventListener('visibilitychange',tick)
  return ()=>{window.clearInterval(id);document.removeEventListener('visibilitychange',tick)}
 },[])
 const list=profile.missions
 const balance=summarize(profile.economy,profile.level)
 const ctx=currentRoute({profileId:profile.id,level:profile.level,gold:walletView(profile).amount,reserve:balance.reserve,...routeContext(profile,now),now,offline})
 const tasks=agenda(list,ctx)
 const active=tasks.filter(t=>!['Resgatada','Expirada'].includes(t.category))
 const here=active.filter(t=>t.category==='Avança aqui').length
 const ready=active.filter(t=>t.category==='Resgatar').length
 const slots=list.filter(x=>x.profileId===ctx.profileId&&isRegionalActive(x,now)).length
 const historyCount=tasks.length-active.length
 const weights=recommendation(profile,now).weights
 useEffect(()=>{
  if(incoming?.trim()){
   setPanel({kind:'edit',value:reviewCard(incoming,profile.id,list),imported:true})
   setShowPaste(false);setText('')
   clearIncoming()
  }
 },[incoming,profile.id,clearIncoming])
 const close=()=>{setPanel(null);setMessage('');setPost(false);setShowPaste(false);setText('')}
 const open=(p:Panel)=>{close();setPanel(p);jump()}
 const store=(m:Mission)=>{
  const missions=[m,...list.filter(x=>x.id!==m.id)]
  update({missions});setNow(Date.now());close();notify('Agenda atualizada.')
 }
 const parse=()=>{
  if(text.trim())open({kind:'edit',value:reviewCard(text,ctx.profileId,list),imported:true})
 }
 const remove=(m:Mission)=>{
  if(m.claim)return
  update({missions:list.filter(x=>x.id!==m.id)})
  close();notify('Registro local removido.')
 }
 const claim=(m:Mission)=>{
  const missions=claimMission(list,m.id,{...ctx,now:Date.now()},post)
  if(list===missions){setMessage('O crédito já foi registrado ou a missão está indisponível.');return}
  try{
   const economy=post?creditReward(profile.economy,{id:missionKey(m),name:m.title,...m.reward}):profile.economy
   update({missions,economy})
   close();notify(post?'Resgate registrado no patrimônio.':'Resgate registrado na agenda.')
  }catch(error){setMessage(error instanceof Error?error.message:'Confira os dados do prêmio.')}
 }
 const preview=panel?.value
 const begin=(m:Mission,minutes:number)=>{
  if(list.some(x=>x.detour)){setMessage('Finalize o desvio anterior antes de registrar outro.');return}
  if(state(m)!=='active'||(m.deadline&&m.deadline<Date.now()+minutes*60000)){setMessage('Prazo insuficiente. Atualize a leitura.');return}
  const at=Date.now()
  store({...m,detour:{originalRoute:ctx.route,startedAt:at,returnAt:at+minutes*60000}})
 }
 const presetOptions=presets.map((_,i)=>suggestion(ctx.profileId,now,i)).filter(m=>
   (m.source!=='contract'||ctx.region==='Hoenn')&&
   !list.some(x=>missionKey(x)===missionKey(m))&&!lockedReason(m,list,ctx))
 const needed=active.filter(t=>t.category==='Exige outra rota').length
 const events=[
  {type:'defeat',label:'Abate sem captura'},
  {type:'capture',label:'Captura'},
  {type:'throw',label:'Arremesso de Ultra Ball'},
 ] as const
 const stackable=events.map(({type,label})=>({
  label,tasks:active.filter(({m,category})=>category==='Avança aqui'&&countsFor(m,{
   type,region:ctx.region,species:ctx.species,types:ctx.types,route:ctx.route,offline,ball:'Ultra Ball'
  },now)).map(({m})=>m.title),
 })).filter(s=>s.tasks.length>0)
 const counters=[
  {label:'A resgatar',value:ready,icon:Gift},
  {label:'Avançam aqui',value:here,icon:MapPin},
  {label:'Outra rota',value:needed,icon:ArrowLeftRight},
  {label:'Contratos',value:slots+' / 4',icon:Flag},
 ]
 return <div className="stack ms-page" id="ms-main">
  {!panel&&!showPaste&&<MissionScripts p={profile} update={update} now={now}/>}
  <ManualVotes profile={profile} update={update} notify={notify} now={now}/>
  <details className="card ms-manual" open={!!panel||showPaste||list.length>0}>
   <summary>Agenda manual · {list.length?list.length+' registro(s)':'Adicionar ou importar uma missão'}</summary>
   <div className="stack">
   <div className="between"><small>{profile.name} · {ctx.route} · {localDate(now).split('-').reverse().join('/')}</small>
    <div className="row"><button onClick={()=>{close();setShowPaste(true);jump()}}><ClipboardPaste size={16}/> Colar cartão</button>
     <button className="primary" onClick={()=>open({kind:'edit',value:newMission(ctx.profileId,'daily'),imported:false})}><Plus size={16}/> Nova missão</button></div>
   </div>
  {showPaste&&<section className="card stack"><label>Texto de uma missão<textarea rows={4} value={text} placeholder="Cole o texto do cartão. Para imagens, use Importar." onChange={e=>setText(e.target.value)}/></label>
    <div className="row"><button className="primary" disabled={!text.trim()} onClick={parse}>Conferir leitura</button><button onClick={close}>Cancelar</button></div>
  </section>}
  {panel?.kind==='edit'&&<MissionEditor key={panel.value.id} initial={panel.value} imported={panel.imported} ctx={ctx} list={list} close={close} save={store}/>}
  {panel?.kind==='sim'&&<DetourView key={panel.value.id} m={panel.value} ctx={ctx} weights={weights} hourlyGoal={profile.strategy.goals[0]} start={n=>begin(panel.value,n)} close={close}/>}
  {panel?.kind==='delete'&&preview&&<section className="card stack">
   <h3>Remover “{preview.title}” da agenda?</h3>
   <p>Isso apaga apenas o registro local. Abandonar um contrato dentro do jogo pode perder o progresso.</p>
   <div className="row"><button className="primary" onClick={()=>remove(preview)}>Remover registro</button><button onClick={close}>Cancelar</button></div>
  </section>}
  {panel?.kind==='confirm'&&preview&&<section className="card stack">
   <h3>Confirmar resgate de {preview.title}</h3>
   <p>Resgate primeiro no jogo. Registre somente o que foi creditado no nível {profile.level}. {outcome(preview)||'Prêmio sem valor informado.'}</p>
   <label className="ms-check"><input type="checkbox" checked={post} disabled={!(preview.reward.gold||preview.reward.lc||preview.reward.items.length)} onChange={e=>setPost(e.target.checked)}/> Também lançar gold, LC e itens no patrimônio</label>
   <small>Se o saldo ou a mochila já incluírem a recompensa, deixe desmarcado. XP do Passe, XP do treinador e bilhetes não multiplicam o resultado desta rota.</small>
   <div className="row"><button className="primary" onClick={()=>claim(preview)}><CheckCheck size={16}/> Já resgatei no jogo</button>
    <button onClick={()=>open({kind:'edit',value:preview,imported:false})}>Corrigir prêmio</button><button onClick={close}>Cancelar</button></div>
  </section>}
  {message&&<p className="ms-warning" role="alert">{message}</p>}
  {list.length>0&&<div className="ms-grid">
   {counters.map(({label,value,icon:Icon})=><div key={label} className="card ms-counter">
    <span className="ms-icon"><Icon size={18}/></span><div><small>{label}</small><strong>{value}</strong></div>
   </div>)}
  </div>}
  <section className="card">
   <div className="between"><h3>{active.length?'Para esta sessão':'Organize a primeira sessão'}</h3>
    <label className="ms-check"><input type="checkbox" checked={offline} onChange={e=>setOffline(e.target.checked)}/> Caça offline</label>
   </div>
   <p className="muted">Escolha as diárias antes de caçar. {ctx.region==='Hoenn'&&ctx.types.includes('Psíquico')?'Com Gardevoir, um abate sem captura avança os contratos ativos de Fada e Psíquico em Hoenn. ':''}Registre somente cartões disponíveis na conta.</p>
   {!!stackable.length&&<div className="ms-hint ms-group">
    {stackable.map(x=><p key={x.label}><b>{x.label}</b> · {x.tasks.join(' + ')}</p>)}
    <small>Previsão para {ctx.species}. Confirme os contadores no jogo.</small>
   </div>}
   {presetOptions.length>0&&<div className="ms-presets">
    {presetOptions.map(p=><button key={missionKey(p)} onClick={()=>open({kind:'edit',value:p,imported:false})}><Plus size={14}/>{p.title}</button>)}
   </div>}
    <small>Para ler um print, use Importar. A agenda é local e não aceita nem resgata missões no jogo.</small>
  </section>
  {categories.map(category=>{
   const subset=tasks.filter(x=>x.category===category)
   if(!subset.length||(!history&&['Resgatada','Expirada'].includes(category)))return null
   return <section key={category} className="card ms-list">
    <header className="row"><h3>{category}</h3><span className="pill">{subset.length}</span></header>
    {subset.map(({m})=>{
     const reason=state(m,now)==='available'||category==='Conferir no jogo'?lockedReason(m,list,ctx):''
     const canSim=state(m,now)==='active'&&!m.detour
     return <article className="ms-task" key={m.id}>
      <div className="between">
       <div className="row"><strong>{m.title}</strong><span className="pill">{sources[m.source]}</span>{m.onlyOnline&&<small>Jogo aberto</small>}</div>
       <small>{deadline(m,ctx)}</small>
      </div>
      <div className="ms-progress">
       <span>{[objectives[m.objective],m.difficulty,m.region,m.element,m.species,m.route,m.ball,m.stage!=='1'&&m.stage].filter(Boolean).join(' · ')}</span>
       <progress value={m.progress} max={m.target}/><b>{count(m.progress)} / {count(m.target)}</b>
      </div>
      <div className="between">
       <div><p>{outcome(m)||'Sem prêmio informado'}</p>
        <small>{reason||guidance(m,ctx)} {m.claim?(m.claim.posted?'Lançado no patrimônio.':'Somente na agenda.'):'Leitura em '+shortDate(m.updatedAt)+'.'}</small>
       </div>
       <div className="row">
        {category==='Resgatar'&&<button className="primary" onClick={()=>open({kind:'confirm',value:m})}><Check size={15}/> Registrar resgate</button>}
        {canSim&&<button onClick={()=>open({kind:'sim',value:m})}>Simular desvio</button>}
        {!m.claim&&<><button title="Editar missão" aria-label={'Editar '+m.title} onClick={()=>open({kind:'edit',value:m,imported:false})}><Pencil size={15}/></button>
         <button title="Remover registro" aria-label={'Remover '+m.title} onClick={()=>open({kind:'delete',value:m})}><Trash2 size={15}/></button></>}
       </div>
      </div>
      {m.detour&&<div className="ms-hint between">
       <span>Volte para {m.detour.originalRoute} {category==='Voltar à rota'?'agora':'até '+shortDate(m.detour.returnAt)} ou ao perder a vantagem. Registre esse trecho separadamente.</span>
       <button onClick={()=>store({...m,detour:undefined})}><RotateCcw size={15}/> Já voltei</button>
      </div>}
     </article>
    })}
   </section>
  })}
  {historyCount>0&&<button className="ms-history" onClick={()=>setHistory(!history)}>{history?'Ocultar':'Mostrar'} resgatadas e expiradas ({historyCount})</button>}
   </div>
  </details>
 </div>
}
