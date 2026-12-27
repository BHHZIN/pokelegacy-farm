import {RoutineBoard} from './RoutineBoard'
import {gengarPlan,reasons,destinations,routingSignal} from './routePlanner'
import { ArrowRight,ArrowUpRight,ChartNoAxesColumnIncreasing,Clock3,Coins,ClipboardCheck,Scale,ShieldCheck,Sparkles,Swords,Target,TrendingUp,ChevronRight, ChevronDown} from 'lucide-react'
import type {Profile,ViewProps} from './model'
import {StrategyPicker} from './StrategyPicker'
import {fmt,humanDate} from './data'
import {summarize,prices,reviveFor} from './economy/core'
import {missionSummary} from './missions'
import {byRoute,records} from './strategy'
import {activeHunt,routeContext,stamp,targetReading,walletView} from './observations'
import {currentRoute} from './missions/engine'
import {useEffect,useState} from 'react'
import {voteSummary} from './missions/ManualVotes'
import {Vote} from 'lucide-react'
export type Page='today'|'live'|'import'|'routes'|'shiny'|'missions'|'wealth'|'stock'|'profiles'|'help'
export function Home({p,go,update,customize,openMarket}:{openMarket:()=>void;p:Profile;go:(page:Page)=>void;update:ViewProps['update'];customize:()=>void}){
 const [showXP,set]=useState(false)
 const [now,clock]=useState(Date.now)
 useEffect(()=>{const id=setInterval(()=>clock(Date.now()),30000);return()=>clearInterval(id)},[])
 const list=records(p).filter(s=>s.source!=='exemplo'),last=list[0],rates=byRoute(p)
 const live=activeHunt(p,now),cash=walletView(p),route=routeContext(p,now)
 const wallet=summarize(p.economy,p.level,last)
 const shiny=targetReading(p)
 const tasks=missionSummary(p.missions,currentRoute({profileId:p.id,level:p.level,gold:cash.amount,reserve:wallet.reserve,...route,now}))
 const rows=rates.map(r=>({name:r.route,minutes:showXP?r.timeXP:r.min,v:showXP?r.xpRate:r.rate})).filter(x=>x.v!==null).sort((a,b)=>b.v!-a.v!).slice(0,4)
 const top=Math.max(1,...rows.map(x=>Math.abs(x.v!)))
 const unit=Math.pow(10,Math.floor(Math.log10(top))-1)
 const maximum=Math.ceil(top/unit/5)*5*unit
 const short=(v:number)=>Math.abs(v)>=1e6?fmt(v/1e6,2)+'M':Math.abs(v)>=1000?fmt(v/1000,1)+'k':fmt(v)
 const plan=gengarPlan(p,now),alert=routingSignal(p,now)?.emergency?.loss
 const goal=p.decision
 const revive=reviveFor(p.level)
 const tier=p.level<151?'Preparar nível 151':p.level<251?'Preparar nível 251':'Conferir suprimentos'
 return <div className="stack home">
  <article className="hero">
   <div className="overline">{live?(live.stale?'Sem avanço recente':'Analisador · sessão em andamento')+' · '+stamp(live.at):last?'Último trecho salvo':'Diário de caça'}</div>
   <h2>{live?.route||last?.route||p.route}</h2><div className="poke">{live?.pokemon||last?.pokemon||'Equipe a registrar'}</div>
   {live?<div className="hstats"><span><Clock3/>{fmt(live.seconds/60,1)} min</span><span><Swords/>{fmt(live.kills)} abates</span><span><Sparkles/>{live.xp!=null?fmt(live.xp)+' XP':live.xpRate!=null?short(live.xpRate)+' XP/h':'Abra o extrato completo'}</span></div>:last?<div className="hstats"><span><Clock3/>{fmt(last.minutes,1)} min</span><span><Swords/>{fmt(last.end-last.start)} abates</span><span><Sparkles/>{last.xp!=null?fmt(last.xp)+' XP':last.xpRate!=null?short(last.xpRate)+' XP/h estimada':'XP não informada'}</span></div>:<button onClick={()=>go('import')}>Registrar primeira sessão <ArrowRight/></button>}
  </article>
  {(alert||goal)&&<section className="card between"><div><h3>{alert?'Prejuízo confirmado · procurando uma rota melhor':'Última troca automática'}</h3>
  <small>{goal?reasons[goal.reason]+' · '+destinations[goal.destination].name+' · '+stamp(goal.at):'Aguardando a conferência dos contratos.'}</small></div>
  <button onClick={()=>go('routes')}>Ver testes</button></section>}
  <div className="overview">
   <button className="card amount" onClick={()=>go('wealth')}><span className="iconBox gold"><Coins/></span><span>{cash.label}<strong>{fmt(cash.amount)}</strong><small>{cash.at?stamp(cash.at):'Sem leitura do NPC'}</small></span></button>
   <button className="card amount" onClick={()=>go('stock')}><span className="iconBox blue"><ShieldCheck/></span><span>Reserva mínima<strong>{fmt(wallet.reserve)} gold</strong><small>{cash.amount<wallet.reserve?'Faltam '+fmt(wallet.reserve-cash.amount):'Reserva coberta'}</small></span></button>
   <button className="card amount" onClick={()=>go('shiny')}><span className="iconBox purple"><Sparkles/></span><span>{p.species} shiny<strong>{shiny?.points!=null?fmt(shiny.points)+' / '+fmt(shiny.limit):shiny?.encounters!=null?fmt(shiny.encounters)+' encontros':'Sem leitura'}</strong><small>{shiny?.points!=null?'Faltam '+fmt(shiny.limit-shiny.points)+' brokes':'Abrir rastreador'}</small></span></button>
  </div>
  <div className="homegrid">
   <section className="card chartBox"><div className="between"><h2><ChartNoAxesColumnIncreasing/>Rendimento por rota</h2><button className="switchBtn" onClick={()=>set(!showXP)}>{showXP?'XP/h':'Gold/h'}<ChevronDown size={14}/></button></div>
    {rows.length?<><div className="chart">{rows.map((r,i)=><div key={r.name} className="barRow"><span title={r.name}>{r.name}<small>{fmt(r.minutes,1)} min</small></span><div><i style={{width:Math.abs(r.v!)*100/maximum+'%',background:r.v!<0?'#c6504b':i===0?'#00966f':'#9baebe'}}/><b>{short(r.v!)}</b></div></div>)}
     <div className="ticks">{Array.from({length:6},(_,i)=><small key={i}>{short(maximum*i/5)}</small>)}</div></div>
     <small>Trechos salvos e retornos, sem exemplos. {rows.some(r=>r.minutes<30)?'Amostra curta em pelo menos uma rota.':''} {showXP?'Inclui taxas estimadas.':'Inclui pausas. Sem valor de revenda das capturas.'}</small></>:<p className="inset">Registre uma sessão com {showXP?'XP':'gold'} para visualizar o gráfico.</p>}
   </section>
   <section className="card actions"><h2><Target/>Objetivos de agora</h2>
   <button onClick={()=>go('shiny')}><Sparkles color="#8650c9"/><span>Capturar {p.species} shiny<small>{shiny?.points!=null?fmt(shiny.points)+' / '+fmt(shiny.limit)+' brokes':'Aguardando rastreador'} · acompanhar tentativas</small></span><ChevronRight/></button>
   <button onClick={()=>go('missions')}><ClipboardCheck color="#078962"/><span>Missões e contratos{tasks.ready?' · '+tasks.ready+' para resgatar na agenda':''}<small>{p.contracts&&now-p.contracts.at<150000?['Fada de Hoenn','Normal de Kanto','Fogo de Kanto','Metálico de Hoenn','Fantasma de Kanto','Lutador de Kanto','Lutador de Hoenn','Metálico de Johto'].filter((_,i)=>p.contracts!.goals&(1<<i)).join(' · ')||'Sem alvo nas rotas conhecidas':'Aguardando conferência do Gardevoir'}</small></span><ChevronRight/></button>
   <button onClick={openMarket}><Coins color="#ad6900"/><span>Atualizar preços shiny<small>{p.marketScan?(p.marketScan.complete?'Completa':'Parcial')+' · '+p.marketScan.count+' cotações em '+stamp(p.marketScan.at):'Na próxima reposição na cidade'}</small></span><ChevronRight/></button>
   <button onClick={()=>go('stock')}><TrendingUp color="#dd8000"/><span>{plan.selected&&p.preparedAt?'Done · recursos para Gengar 3/5':p.strategy.goal||'Evoluir a equipe'}<small>{cash.amount<wallet.reserve?'Recompor reserva · faltam '+fmt(wallet.reserve-cash.amount)+' gold':'Manter reserva de '+fmt(wallet.reserve)+' gold'}</small></span><ChevronRight/></button>
   <button onClick={()=>go('stock')}><TrendingUp color="#dd8000"/><span>{p.bag?fmt(p.bag.hyper)+' Hiper Poções':tier}<small>{p.bag?fmt(p.bag.ultra)+' Ultra Balls · '+(p.bag.reviveName===revive?fmt(p.bag.revive)+' ':'Conferir ')+revive+' · '+stamp(p.bag.at):'Conferir estoque por nível'}</small></span><ChevronRight/></button>
   <button onClick={()=>go('routes')}><Scale color="#8650c9"/><span>Medir lucro líquido por rota<small>{list.length} trechos salvos · {rates.length} rotas</small></span><ChevronRight/></button>
   </section>
  </div>
  {plan.selected&&<section className="card stack">
   <div className="between"><h2><Target/> Preparar Gengar 3/5</h2>
   {p.preparedAt?<b className="pill">Done · {stamp(p.preparedAt)}</b>:<button onClick={()=>update({prepareGengar:p.prepareGengar===false})}>{p.prepareGengar===false?'Ativar coleta de materiais':'Pausar coleta de materiais'}</button>}</div>
   <div className="row"><strong>Darkness Stone · {plan.bag?.darkness??'—'}/34</strong><strong>Venom Stone · {plan.bag?.venom??'—'}/34</strong>
   <strong>Caixa · {fmt(plan.bag?.gold??cash.amount)} / {fmt(plan.need)} gold</strong></div>
   <small>Nível {p.level} · {revive} por {fmt(prices[revive])} gold cada. Um lote custa {fmt(prices[revive]*1000)} gold. {cash.at&&cash.amount<prices[revive]*1000?'Faltam '+fmt(prices[revive]*1000-cash.amount)+' gold para esse lote antes de novas vendas.':''}</small>
   <small>{plan.bag?'Mochila de '+stamp(plan.bag.at)+' · ':'Sem contagem confirmada. '}{p.preparedAt?'Meta de coleta registrada.':p.prepareGengar===false?'Coleta de materiais pausada.':!plan.fresh?'Aguardando conferência da mochila.':plan.mode==='stones'?'Coletar pedras na Torre Assombrada e buscar uma rota rentável.':'Recuperar caixa em uma rota rentável.'} O valor inclui 1.200.000 gold e a reserva de suprimentos. Nenhuma pedra ou taxa é consumida.</small>
  </section>}
  <div className="card between"><div><h3>Votação manual</h3><p aria-live="polite">{voteSummary(p.votes,now)}</p></div><button onClick={()=>go('missions')}><Vote/>Ver lembretes</button></div>
  <StrategyPicker p={p} update={update} settings={customize}/>
  <RoutineBoard key={p.id} p={p} update={update} now={now}/>
  <div className="between"><small>{last?'Último trecho salvo em '+humanDate(last.date)+' · ':''}O saldo da caça não é somado ao caixa do jogo.</small><button className="textLink" onClick={()=>go('help')}>Como usar <ChevronRight/></button></div>
 </div>
}
