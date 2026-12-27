import {recordTest} from './goldTests'
import {applyReport,routineConfig,type Report} from './routines'
import {routingSignal,withExchange,type Contracts,type Listing,type MarketScan,type Decision,type Materials} from './routePlanner'
import {useEffect,useState, type MutableRefObject} from 'react'
import {invoke} from '@tauri-apps/api/core'
import {Radio,Activity,Database,Monitor,ArrowRight,ChevronRight,CircleCheck,Hourglass,Play,Pause,KeyRound,AlarmClock,RotateCcw,Clock3,ShieldCheck} from 'lucide-react'
import {desktop,fmt,type Diary} from './data'
import {creditTime,ingest, startPilot, stages, MAX_GAP_SECONDS, type Sample,type Pilot} from './liveEngine'
import type {Profile,ViewProps,Session} from './model'
import {collecting,lastObservation} from './policy'
import {shinyWindow} from './shinyWindow'
import {follow,finish} from './continuous'
import {mergeReturns,totals} from './retro'
import {StrategyPicker} from './StrategyPicker'
import {type Hud,withHud,stamp,walletView} from './observations'
import './live.css'

const clock=(seconds:number)=>[Math.floor(seconds/3600),Math.floor(seconds/60)%60,Math.floor(seconds%60)].map(x=>String(x).padStart(2,'0')).join(':')
const instant=(n:number)=>new Date(n).toLocaleTimeString('pt-BR')
type LiveState={listener:boolean;code:string;note:string;pairingError?:string;wallet?:number|null}
type Props={profile:Profile;update:ViewProps['update'];live:LiveState;control:(action:'start'|'stop'|'reset'|'toggle'|'free'|'follow')=>void;rotate:()=>Promise<void>;native:boolean;routes:()=>void;customize:()=>void}
const blank:LiveState={listener:false,code:'',note:''}
export function launch(d:Diary,at=Date.now()){
 const target=d.profiles.find(x=>x.id===d.active)
 if(!target||target.freeOnly||target.pilot?.index===6)return d
 const pilot=target.pilot?.enabled?target.pilot:target.pilot?{...target.pilot,enabled:true,baseline:null,status:'Retomando a coleta'}:startPilot(target,at)
 return {...d,active:target.id,profiles:d.profiles.map(p=>p.id===target.id?{...p,pilot,stoppedAt:undefined}:p)}
}
const same=(a:string,b:string)=>a.trim().normalize('NFC').toLowerCase()===b.trim().normalize('NFC').toLowerCase()
export function withWallet(p:Profile,amount:number|null,at:number|null):Profile{
 if(amount==null||at==null||!Number.isSafeInteger(amount)||amount<0||!Number.isSafeInteger(at)||at<=0)return p
 if(p.npcWallet?.account===p.name&&p.npcWallet.at>=at)return p
 return {...p,npcWallet:{amount,at,account:p.name}}
}
export function applyBatch(p:Profile,batch:Sample[]){
 let next=p.pilot
 if(!next||!collecting(p))return p
 const before=next
 let continuous=p.continuous
 let goldTests=p.goldTests
 let last=lastObservation(p)
 const newRows:Session[]=[]
 for(const x of batch){
  if(!same(x.account,p.name)||x.at<next.startedAt||x.at<=(last?.at??0))continue
  if(!next.enabled&&p.followRoutes===false)break
  const stage=stages[next.index]
  const outside=p.freeOnly===true||!stage||!same(x.route,stage.route)||!same(x.pokemon,stage.pokemon)
  if(p.followRoutes!==false&&(outside||continuous)){
   const prior=continuous?.baseline
   const result=follow(continuous,x,p,outside)
   if(outside&&prior&&x.active&&result.state.baseline===x&&
     (x.at-prior.at)>MAX_GAP_SECONDS*1000&&same(prior.route,x.route)&&same(prior.pokemon,x.pokemon)&&
     x.seconds>prior.seconds&&x.seconds-prior.seconds<=(x.at-prior.at)/1000+3&&
     x.kills>prior.kills&&x.kills-prior.kills<=x.seconds-prior.seconds&&x.level>=prior.level&&
     x.xp!=null&&prior.xp!=null&&x.xp>prior.xp&&result.gap){
    const id='recovery-'+p.id+'-'+next.startedAt+'-'+prior.at+'-'+x.at
    const r={id,credited:0,from:prior.at,to:x.at,firstKill:prior.kills,seconds:x.seconds-prior.seconds,kills:x.kills-prior.kills,route:x.route,pokemon:x.pokemon,xp:x.xp-prior.xp,balance:x.balance!=null&&prior.balance!=null?x.balance-prior.balance:null}
    next={...next,recoveries:[...(next.recoveries??[]),r].slice(-96)}
   }
   if(outside)goldTests=recordTest(p,goldTests,continuous,result.state,x)
   continuous=outside?result.state:undefined
   if(result.session)newRows.push(result.session)
  }
  const n=next.index
  next=creditTime(ingest(next,x,p))
  if(next.index>n)newRows.push(...next.sessions.slice(n).filter(row=>row.minutes>0))
  last=x
 }
 if(next===before&&continuous===p.continuous)return p
 const added=newRows.filter(s=>!p.sessions.some(old=>old.sourceKey===s.sourceKey)).reverse()
 const recovered=next.recoveries?.filter(x=>x.to>(before.last?.at??0))??[]
 return mergeReturns({...p,continuous,goldTests,level:last?.level||p.level,sessions:added.length?[...added,...p.sessions]:p.sessions},next,recovered)
}
export function useLive(store:MutableRefObject<Diary|undefined>,saving:MutableRefObject<boolean>,replace:(d:Diary)=>void,p?:Profile){
 const [live,state]=useState(blank)
 const native=p?.nativeReader!==false
 const active=p&&collecting(p)&&desktop?p.name:''
 const start=p?.pilot?.startedAt
 const id=p?.id
 useEffect(()=>{
  if(!desktop||!id)return
  let disposed=false,waiting=false,configured=false
  async function read(){
   if(waiting||disposed||saving.current)return
   waiting=true
   try{
    if(!configured){
     const status=await invoke<LiveState>('live_config',{account:active,native:!!active&&native})
     if(disposed)return
     state(status);configured=true
    }
    const d=store.current
    const prev=d?.profiles.find(x=>x.id===id)
    if(!active||!d||!prev?.pilot||!collecting(prev)||d.active!==id)return
    const after=lastObservation(prev)?.at??prev.pilot.startedAt-1
    const {batch,note,wallet,walletAt,hud,offers,contracts,scan,materials,decision,receipt,daily,huntDaily,supplies}=await invoke<Report & {materials?:Materials|null;decision?:Decision|null;scan?:MarketScan|null;offers?:Listing[];contracts?:Contracts|null;hud?:Hud;batch:Sample[];note:string;wallet:number|null;walletAt:number|null}>('live_poll',{account:active,after,control:routineConfig(prev),ranking:prev.autoRoutes===false?{classic:true}:routingSignal(prev)})
    if(disposed||d!==store.current||saving.current)return
    state(v=>(v.note===note&&v.wallet===wallet)?v:{...v,note,wallet})
    const updated=applyReport(withExchange(withHud(withWallet(applyBatch(prev,batch),wallet,walletAt),hud),offers,contracts,scan,materials,decision),{receipt,daily,huntDaily,supplies})
    if(updated!==prev){
     replace({...d,profiles:d.profiles.map(x=>x.id===id?updated:x)})
    }
   }catch(error){
    if(!disposed)state(v=>({...v,note:String(error)}))
   }finally{waiting=false}
  }
  void read()
  const timer=setInterval(read,3500)
  window.addEventListener('focus',read)
  document.addEventListener('visibilitychange',read)
  return ()=>{disposed=true;clearInterval(timer);window.removeEventListener('focus',read);document.removeEventListener('visibilitychange',read)}
 },[id,start,active,native,replace,store,saving])
 const index=p?.pilot?.index??0
 const wrong=!p?.freeOnly&&p?.pilot?.last && !p.pilot.baseline && index>0
 useEffect(()=>{
  document.title=index===6?'Piloto concluído · Diário de Caça':wrong&&active?'Próxima rota · '+stages[index].route:'Diário de Caça • PokeLegacy'
 },[index,active,wrong])
 async function rotate(){
  const status=await invoke<LiveState>('live_rotate')
  state(status)
 }
 function control(action:'start'|'stop'|'reset'|'toggle'|'free'|'follow'){
  if(!desktop||!store.current||!p||saving.current)return
  const d=store.current
  const current=d.profiles.find(x=>x.id===p.id)
  if(!current||d.active!==p.id)return
  replace({...d,profiles:d.profiles.map(x=>x.id===p.id?changeCollection(current,action):x)})
 }
 return {live,native,control,rotate}
}
export function changeCollection(p:Profile,action:'start'|'stop'|'reset'|'toggle'|'free'|'follow',at=Date.now()):Profile{
 if(action==='free'){
  if(p.freeOnly&&collecting(p))return p
  if(p.freeOnly)return changeCollection(p,'start',at)
  const old=p.pilot??startPilot(p,at)
  const last=lastObservation(p)??null
  const continuous=p.continuous??(old.enabled&&last?.active?follow(undefined,last,p,true).state:undefined)
  return {...p,freeOnly:true,followRoutes:true,stoppedAt:undefined,continuous,
   pilot:{...old,enabled:false,baseline:null,last,status:'Coleta livre · aguardando a caça.'}}
 }
 if(action==='toggle')return {...p,nativeReader:p.nativeReader===false}
 const segment=finish(p.continuous,p)
 const sessions=segment?[segment,...p.sessions]:p.sessions
 if(action==='follow'){
  const enabled=p.followRoutes===false
  const stoppedAt=p.pilot?.index===6&&!enabled?at:p.stoppedAt
  return {...p,followRoutes:enabled,continuous:undefined,stoppedAt,sessions}
 }
 const pilot:Pilot=action==='reset'||!p.pilot?startPilot(p,at):{...p.pilot,enabled:!p.freeOnly&&action==='start'&&p.pilot.index<6,baseline:null,last:lastObservation(p)??null,status:action==='stop'?'Pausado pelo jogador':'Retomando a coleta'}
 if(action==='start'&&pilot.last)pilot.last={...pilot.last,at,active:false}
 return {...p,freeOnly:action==='reset'?false:p.freeOnly,pilot,continuous:undefined,stoppedAt:action==='stop'?at:undefined,sessions:action==='reset'?sessions.map(s=>s.id.startsWith('live-')?{...s,pair:null}:s):sessions}
}
export function LiveView({profile:p,update,live,control,rotate,native,routes,customize}:Props){
 const [now,tick]=useState(Date.now),[confirm,ask]=useState(false)
 const [reveal,show]=useState(false)
 useEffect(()=>{const t=setInterval(()=>tick(Date.now()),1000);return()=>clearInterval(t)},[])
 const [renew,setRenew]=useState(false),[reasonCode,feedback]=useState('')
 const pilot=p.pilot, running=collecting(p)
 const idx=pilot?.index??0, stage=stages[idx]
 const sample=lastObservation(p)
 const cash=walletView(p)
 const cycle=sample?.active&&now>=sample.at&&now-sample.at<95000?shinyWindow(sample.bonuses):null
 const free=p.continuous?.baseline?p.continuous:undefined
 const anchor=free?.baseline??pilot?.baseline
 const stale=!sample||now-sample.at>95000
 const waiting=anchor && now-anchor.at>90000 && sample?.active
 const frozen=waiting && sample?.seconds===anchor?.seconds
 const valid=running&&sample?.active&&!stale&&!waiting&&anchor
 const msg=!desktop?'Abra o aplicativo para Windows':!running?p.freeOnly?'Coleta pausada':idx===6?'Piloto concluído':pilot?'Teste pausado':'Pronto para começar':stale?'Aguardando sinal':frozen?'Jogo sem atualização':waiting?'Aguardando abates':p.freeOnly&&!sample?.active?'Na cidade':free?'Coleta livre':valid&&pilot!.elapsed>0?'Recebendo dados':pilot?.baseline?'Validando relógio':'Aguardando rota'
 const reason=!desktop?'A prévia do navegador não recebe dados do jogo.':!running?pilot?.status||'O primeiro trecho começa com uma referência do Analisador e um abate confirmado.':stale?'Sem dados recentes. O diário tentará de novo em segundo plano. '+live.note:frozen?'A conexão está ativa, mas o jogo repete o mesmo tempo. Pode continuar usando o PC. O diário confere os contadores quando voltarem a avançar.':((p.continuous?.status||pilot?.status||'')+' '+(!valid?live.note:''))
 const recovered=pilot?.recoveries??[]
 const sum=totals(p)
 const used=pilot?.elapsed??0
 const progress=idx*3600+used
 const openSlots=pilot?.sessions??[]
 const source=sample?.source==='brave'?'Extensão Brave':sample?.source==='windows'?'Windows · acessibilidade':'Sem leitura'
 return <div className="stack live">
  <div className="card stack live-top">
   <div className="between">
    <h2><Radio/>{msg}</h2>
    <div className="row">{(idx<6||p.followRoutes!==false)&&<button disabled={!desktop} className={running?'':'primary'} onClick={()=>control(running?'stop':'start')}>{running?<Pause/>:<Play/>}{running?'Pausar':pilot?'Retomar':'Iniciar piloto'}</button>}
    {!p.freeOnly&&<button disabled={!desktop} onClick={()=>control('free')}>Usar coleta livre</button>}
    {pilot&&<button onClick={()=>ask(true)}><RotateCcw/>Reiniciar</button>}</div>
   </div>
   {confirm&&<div className="inset stack"><b>Iniciar uma nova sequência?</b><p>Os trechos completos anteriores ficam no histórico fora dos pares. O progresso do trecho incompleto será descartado.</p><div className="row"><button onClick={()=>ask(false)}>Cancelar</button><button className="danger" onClick={()=>{control('reset');ask(false)}}>Reiniciar teste</button></div></div>}
   {p.freeOnly?<div className="between"><strong className="timer">{clock(free?.elapsed??0)}</strong><span className="pill">Coleta livre · sem limite de horas</span></div>:<div><div className="between"><strong className="timer">{clock(progress)} <span>/ 06:00:00</span></strong><span className="pill">{idx} de 6 trechos</span></div>
   <small>Tempo recuperado neste trecho · {clock(pilot?.retro??0)}</small><div className="steps">{stages.map((s,i)=><div key={i}><i style={{width:(idx>i?100:idx===i?used/36:0)+'%'}}/></div>)}</div>
   <div className="between"><p>{stage?'Trecho '+(idx+1)+' · '+stage.route+' com '+stage.pokemon:'Revise o piloto na aba Rotas.'}</p><small>Tempo de caça confirmado</small></div></div>}
   <p className={valid?'live-ok':'live-hint'}>{reason}</p>
   <div className="fields">
    <div><small>Última leitura</small><strong>{sample?instant(sample.at):'—'}</strong><small>{source}</small></div>
    <div><small>Abates do trecho</small><strong>{fmt(p.freeOnly?free?.kills:pilot?.accumulated.kills)}</strong><small>{fmt(sample?.kills)} no jogo</small></div>
    <div><small>Gold/h exibido</small><strong>{fmt(sample?.goldRate)}</strong><small>Antes de avaliar o estoque</small></div>
    <div><small>XP/h exibida</small><strong>{fmt(sample?.xpRate)}</strong><small>Nível {p.level}</small></div>
    <div><small>{cash.label}</small><strong>{fmt(cash.amount)}</strong><small>{cash.at?stamp(cash.at):'Sem leitura do jogo'}</small></div>
   </div>
   {p.bag&&<div className="inset"><b>Última leitura da mochila · {stamp(p.bag.at)}</b><p>{fmt(p.bag.hyper)} Hiper Poções · {fmt(p.bag.ultra)} Ultra Balls · {fmt(p.bag.revive)} {p.bag.reviveName}</p></div>}
   {cycle&&<small>Próximo shiny · até {cycle} abates elegíveis por ciclo com os bônus atuais. O jogo oculta o contador de aparição. As bolas quebradas contam para a captura.</small>}
   {sample&&<small>Última rota observada · {sample.route||'Cidade'} · {sample.pokemon||'Pausa'} · {clock(sample.seconds)} no Analisador · {pilot?.lostIntervals} interrupções neste trecho</small>}
   {running&&anchor&&<small>Última referência de avanço às {instant(anchor.at)}. O horário de leitura indica a conexão, mesmo se a caça estiver parada.</small>}
   {!p.freeOnly&&free&&<div className="inset"><b>{sample?.route} · {sample?.pokemon} · {clock(free.elapsed)} · {free.kills} abates livres</b><p>O relógio do piloto aguarda a rota prevista. Você pode permanecer onde está e continuar salvando sessões livres.</p></div>}
   {!p.freeOnly&&<label className="check"><input disabled={!desktop} type="checkbox" checked={p.followRoutes!==false} onChange={()=>control('follow')}/>Continuar registrando outras rotas e após as seis horas</label>}
   <small>A coleta livre salva em Rotas a cada hora ou ao terminar um trecho válido de pelo menos um minuto. Pausar interrompe as duas coletas.</small>
  </div>
  <StrategyPicker p={p} update={update} settings={customize}/>
  <section className="card stack">
   <div className="between"><h2><AlarmClock/>Retornos do segundo plano</h2><span className="pill">{recovered.length} registros</span></div>
   <div className="fields">
    <div><small>Abates registrados · piloto, livres e retornos</small><strong>{fmt(sum.kills)}</strong></div>
    <div><small>Abates recuperados</small><strong>{fmt(sum.returns)}</strong></div>
    <div><small>XP recuperada {sum.partial?'· parcial':''}</small><strong>{fmt(sum.xp)}</strong></div>
   </div>
   {p.freeOnly?<p>Os retornos confirmados entram uma vez em Rotas, separados dos blocos ao vivo.</p>:<p>A duração confirmada pelo Analisador avança o piloto na rota e equipe corretas. XP e abates ficam apenas no retorno. Tempo excedente não passa para outra rota.</p>}
   {recovered.length>0&&<div className="scroll"><table><thead><tr><th>Período</th><th>Rota</th><th>Tempo do jogo</th><th>Nas 6 h</th><th>Abates</th><th>XP</th><th>Saldo</th></tr></thead><tbody>
   {recovered.slice().reverse().map(r=><tr key={r.id}><td>{new Date(r.from).toLocaleString('pt-BR')}<small>até {new Date(r.to).toLocaleString('pt-BR')}</small></td><td>{r.route}<small>{r.pokemon}</small></td><td>{clock(r.seconds)}</td><td>{clock(r.credited??0)}</td><td>{fmt(r.kills)}</td><td>{fmt(r.xp)}</td><td>{fmt(r.balance)}</td></tr>)}
   </tbody></table></div>}
   <small>Se não houver avanço verificável, o Analisador reiniciar ou a rota mudar, o diário espera nova referência. “—” indica que o valor exato não foi informado.</small>
  </section>
  <div className="liveGrid">
   <div className="card stack"><h2><Clock3/>{p.freeOnly?'Histórico de caça':'Sequência do piloto'}</h2>
    {p.freeOnly?<p>O teste ficou pausado em {clock(progress)}. Consulte os blocos livres e os retornos em Rotas.</p>:stages.map((s,i)=><div key={i} className={'slot '+(idx===i?'selected':'')}><span>{i+1}</span><div><b>{s.route}</b><small>Par {s.pair} · {s.pokemon}{openSlots[i]?' · '+openSlots[i].end+' abates':''}</small></div>{idx>i?<CircleCheck/>:idx===i?<Activity/>:<Hourglass/>}</div>)}
    <button onClick={routes}>Revisar sessões <ArrowRight/></button></div>
   <div className="stack">
    <div className="card stack"><h2><Monitor/>Conexão local</h2>
     {running&&<><small>{live.listener?'Código permanente neste computador. O Brave reconecta com o mesmo código após reabrir o Diário.':live.pairingError||'Ponte indisponível. Confira se há outro Diário aberto.'}</small>
      {live.listener&&<div className="between"><b className="pairCode">{reveal?live.code:'••••••••'}</b><button onClick={()=>show(!reveal)}><KeyRound/>{reveal?'Ocultar':'Mostrar código'}</button></div>}
      {live.listener&&<><p>Uma vez por perfil do Brave, digite o código na extensão Gardevoir. Para mudar de estratégia, use os botões do Diário.</p>
      <details onToggle={e=>{if(!e.currentTarget.open)setRenew(false)}}><summary>Revogar pareamentos</summary>
       <p>Isto invalida o código em todos os perfis do Brave. Use somente para remover acessos.</p>
       {renew?<div className="row"><button onClick={()=>setRenew(false)}>Cancelar</button><button className="danger" onClick={async()=>{try{await rotate();show(true);feedback('Novo código gerado. Reconecte as extensões autorizadas.')}catch(e){feedback(String(e))}finally{setRenew(false)}}}>Invalidar código anterior</button></div>:<button onClick={()=>setRenew(true)}>Trocar código</button>}
       <small>{reasonCode}</small></details></>}
      </>}
     <label className="check"><input type="checkbox" checked={native} onChange={()=>control('toggle')}/>Leitor do Windows quando a extensão não enviar dados</label>
     <small>Pode usar outros programas. O leitor do Windows procura a aba selecionada em uma janela do Brave, mesmo coberta ou minimizada. Para outra aba na mesma janela, use a extensão. O jogo pode suspender atualizações nos dois casos.</small>
     </div>
    <div className="card stack"><h2><ShieldCheck/>Sem cliques no jogo</h2>
     <p>O diário só lê os contadores. Faça as trocas de rota e equipe no jogo. Nas etapas 2–3 e 4–5, mantenha a mesma rota. Após uma ausência, o tempo confirmado entra quando o jogo atualizar os contadores.</p>
     <small>Deixe o aplicativo aberto. Amostras locais são mantidas por até 72 horas de histórico de coleta. Só o perfil selecionado recebe novas leituras. A aba Rotas exige revisão antes de usar os resultados.</small>
    </div>
   </div>
  </div>
 </div>
}
export function LiveBadge({p,open}:{p:Profile;open:()=>void}){
 const x=p.pilot
 if(!x||!collecting(p))return null
 return <button className="currentLive" onClick={open}><Database/><span>{p.continuous?.baseline?'Livre · '+clock(p.continuous.elapsed):p.freeOnly||x.index===6?'Coleta livre':'Piloto '+(x.index+1)+'/6 · '+clock(x.elapsed)}</span><ChevronRight/></button>
}
