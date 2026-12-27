import {destinations} from './routePlanner'
import {routineConfig,syncState} from './routines'
import {useEffect,useState} from 'react'
import {SlidersHorizontal} from 'lucide-react'
import {names,recommendation} from './policy'
import type {Profile,StrategyMode,ViewProps} from './model'
export function StrategyPicker({p,update,settings}:{p:Profile;update:ViewProps['update'];settings:()=>void}){
 const [now,clock]=useState(Date.now)
 useEffect(()=>{const id=setInterval(()=>clock(Date.now()),15000);return()=>clearInterval(id)},[])
 const selected=recommendation(p,now)
 const base=routineConfig(p,now).shinyBase
 return <section className="card policy">
  <div className="between">
   <h2><SlidersHorizontal/>Estratégia do perfil</h2>
   <span className="pill">{selected.mode==='auto'?'Auto · ':''}{selected.label}</span>
  </div>
  <div className="choices" role="group" aria-label="Prioridade da estratégia">
   {(Object.keys(names) as StrategyMode[]).filter(x=>x!=='custom').map(x=>
    <button type="button" key={x} aria-pressed={x===selected.mode} onClick={()=>{if(x!==selected.mode)update({strategy:{...p.strategy,mode:x,weights:[60,25,15],until:'',reason:''}})}}>{names[x]}</button>)}
   <button type="button" aria-pressed={selected.mode==='custom'} onClick={settings}>Personalizar</button>
  </div>
  <div className="policyBar" aria-hidden="true">{selected.weights.map((w,i)=><i key={i} style={{width:w+'%'}}/>)}</div>
  <div className="row">{selected.weights.map((n,i)=><strong key={i}><i/>{['Economia','Shiny','Progressão'][i]} {n}%</strong>)}</div>
  {selected.mode==='economy'&&<small>O Gardevoir testa rotas por 10 minutos de caça efetiva e prioriza o melhor saldo líquido por hora. Veja a rodada em Rotas.</small>}
  {base!=null&&<small>Base shiny · {destinations[base].species} em {destinations[base].name}. As missões de hoje podem fazer desvios temporários.</small>}
  <small>{selected.why} O Gardevoir aplica a mudança no próximo ciclo seguro.</small>
  <small aria-live="polite">{syncState(p,now)}</small>
 </section>
}
