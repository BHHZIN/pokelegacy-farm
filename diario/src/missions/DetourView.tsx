import { useState } from 'react'
import { ArrowLeftRight, X } from 'lucide-react'
import type { Mission, MissionContext } from './types'
import { count, detour, state } from './engine'

interface Props{
 m:Mission
 ctx:MissionContext
 weights:number[]
 hourlyGoal:number
 start:(n:number)=>void
 close:()=>void
}

export function DetourView({m,ctx,weights,hourlyGoal,start,close}:Props){
 const [values,setValues]=useState({stay:'',away:'',duration:'10',travel:'0',cost:'0',reward:String(m.reward.gold),chance:'',shiny:'0',progress:'0',goal:hourlyGoal?String(hourlyGoal):''})
 const [weighted,setWeighted]=useState(false)
 const now=ctx.now??Date.now()
 const validNumber=(s:string)=>s.trim()!==''&&Number.isFinite(+s)
 const input=(k:keyof typeof values,label:string,max?:number,allowNegative=false)=>(
  <label>{label}<input type="number" min={allowNegative?undefined:0} max={max} step="any" value={values[k]} placeholder={k==='chance'?'Desconhecida':'Informe o valor'} onChange={e=>setValues({...values,[k]:e.target.value})}/></label>
 )
 const ok=[values.stay,values.away,values.duration,values.travel,values.cost,values.reward].every(validNumber)
   &&(!weighted||(+values.goal>0&&validNumber(values.shiny)&&validNumber(values.progress)))
 const timeLeft=m.deadline===null?null:(m.deadline-now)/60000
 // Convert a point differential over the same horizon to an equivalent gold delta.
 // The conversion is used only in the score. It never changes the actual budget.
 const equivalent=weighted&&weights[0]>0?
  (+values.shiny*weights[1]+ +values.progress*weights[2])*(+values.goal/100)*(+values.duration/60)/weights[0]:0
 const result=detour({
  currentPerHour:+values.stay,alternatePerHour:+values.away,minutes:+values.duration,travel:+values.travel,cost:+values.cost,
  incrementalReward:+values.reward,chance:validNumber(values.chance)?+values.chance:null,availableGold:ctx.gold-ctx.reserve,
  minutesLeft:timeLeft, scoreAdjustment:equivalent,
 })
 return <section className="card stack ms-editor">
  <div className="between"><h2>Desvio temporário</h2><button aria-label="Fechar simulador" onClick={close}><X size={16}/></button></div>
  <p><b>{ctx.route}</b> → {m.route||m.title} → {ctx.route}. Inclua ida e volta no tempo total. O prêmio adicional é apenas o que você deixaria de receber ficando na rota atual.</p>
  <div className="fields">
   {input('stay','Rota atual · gold líquido/h',undefined,true)}
   {input('away','Outra rota · gold líquido/h',undefined,true)}
   {input('duration','Tempo total (min)')}
   {input('travel','Ida + volta (min)')}
   {input('cost','Gastos extras (gold)')}
   {input('reward','Prêmio adicional (gold)')}
   {input('chance','Chance de concluir (%)',100)}
  </div>
  <label className="ms-check"><input type="checkbox" checked={weighted} onChange={e=>setWeighted(e.target.checked)}/> Shiny ou progressão também mudam no desvio</label>
  {weighted?<><p>Use as diferenças esperadas entre as notas das duas rotas, já considerando a viagem e a chance de conclusão. Pesos atuais de economia, shiny e progressão em {weights.join(' / ')}.</p>
  <div className="fields">{input('goal','Meta de gold por hora')}{input('shiny','Variação da nota shiny',undefined,true)}{input('progress','Variação de progressão',undefined,true)}</div></>:<small>O cálculo considera o avanço de shiny e progressão equivalente nas duas rotas.</small>}
  {ok?<div className={'ms-hint '+(!result.go?'ms-caution':'')} role="status">
   <b>{result.reason}</b>
   {result.valid&&<><p>Ficar rende {count(result.stay)} gold. Sair rende {count(result.away)} antes do prêmio.</p>
    {result.breakEven!==null&&<p>Chance para superar a rota atual{result.breakEven<0?' já atendida sem prêmio.':result.breakEven>=100?' inviável neste cenário.':' acima de '+count(result.breakEven)+'%.'}</p>}
    {result.gain!==null&&<p>Diferença esperada de {count(result.gain)} {weighted?'gold equivalentes na comparação':'gold'}.</p>}
    <small>Saldo livre de {count(Math.max(0,ctx.gold-ctx.reserve))} gold. Um empate mantém a rota atual.</small>
   </>}
  </div>:<p className="ms-hint">Preencha os rendimentos das duas rotas e os custos. Sem evidência da chance, mantenha a rota atual.</p>}
  <div className="between"><small>O desvio fica fora das comparações permanentes de alvo.</small>
   <button className="primary" disabled={!ok||!result.go||state(m,now)!=='active'||!!m.detour} onClick={()=>start(+values.duration)}><ArrowLeftRight size={16}/> Registrar início</button>
  </div>
 </section>
}
