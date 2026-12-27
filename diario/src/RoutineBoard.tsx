import {useState} from 'react'
import type {Profile,ViewProps} from './model'
import {destinations,gengarPlan,reasons} from './routePlanner'
import {dailyToday,recipeKey,syncState,validRecipe,type Recipe,type Routines} from './routines'
import {stamp,walletView} from './observations'
import {reserve} from './economy/core'
import {fmt} from './data'
import './routines.css'

const empty:Recipe={name:'',item:'',qty:1,item2:'',qty2:0,fee:0,route:0,route2:0}
export function RoutineBoard({p,update,now}:{p:Profile;update:ViewProps['update'];now:number}){
 const r=p.routines??{},g=gengarPlan(p,now),cash=walletView(p)
 const [draft,setDraft]=useState(r.recipe??empty),[edit,setEdit]=useState(false)
 const save=(patch:Partial<Routines>)=>update({routines:{...r,...patch}})
 const daily=dailyToday(p,now)
 const target=r.target??Math.max(0,destinations.findIndex(d=>d.species===p.species))
 const stock=p.report?.supplies
 const card=(label:string,detail:string,on:boolean,change:()=>void,done=false,disabled=false)=>
  <div className="routine-row"><div><b>{label}</b><small>{detail}</small></div>
  {done?<span className="pill">Done</span>:<button disabled={disabled} aria-label={(on?'Pausar ':'Ativar ')+label} aria-pressed={on} onClick={change}>{on?'Pausar':'Ativar'}</button>}</div>
 const options=destinations.map((d,i)=><option key={d.name} value={i}>{d.name} · {d.lead}</option>)
 return <section className="card stack routines">
  <div className="between"><h2>Rotinas automáticas</h2><span className="pill">{syncState(p,now)}</span></div>
  <small>As alterações valem para este perfil. Reposição e viagem em andamento terminam antes de mudar de tarefa. As opções locais de contratos e viagens do Gardevoir têm prioridade.</small>
  <small>Configure abate e captura por dificuldade em Missões → Scripts de missões.</small>
  {card('Contratos de caça','Entregar os concluídos e aceitar etapas gratuitas compatíveis.',r.contracts!==false,()=>save({contracts:r.contracts===false}))}
  {card('Diárias do Passe',daily?daily.rows.filter(x=>x.done).length+' de '+daily.rows.length+' concluídas · '+stamp(daily.at):'Consultar o Passe e priorizar objetivos de caça reconhecidos. Renova à meia-noite de Brasília.',!!r.daily,()=>save({daily:!r.daily}))}
  {daily&&<details><summary>Ver diárias de hoje</summary>{daily.rows.map((x,i)=><p key={i}>{x.title} · {x.done?'Done':x.progress||'Pendente'}{!x.done&&!x.mask?' · sem rota específica':''}</p>)}</details>}
  {g.selected&&card('Preparar Gengar 3/5',g.bag?'Darkness '+g.bag.darkness+'/34 · Venom '+g.bag.venom+'/34 · '+stamp(g.bag.at):'Ler a mochila e buscar pedras na Torre Assombrada.',p.prepareGengar!==false,()=>update({prepareGengar:p.prepareGengar===false}),!!p.preparedAt)}
  {card('Recuperar reserva',fmt(cash.amount)+' / '+fmt(reserve(p.level))+' gold · priorizar rendimento líquido.',!!r.cash,()=>save({cash:!r.cash,cashDone:undefined}),!!r.cashDone&&cash.amount>=reserve(p.level))}
  {card('Caçar shiny',destinations[target].name+' · conclui após confirmar a captura em Shinies.',!!r.shiny,()=>save({target,shiny:!r.shiny,since:Date.now(),shinyDone:undefined}),!!r.shinyDone)}
  <div className="row"><label>Alvo da rotina<select disabled={r.shiny} value={target} onChange={e=>save({target:Number(e.target.value),shinyDone:undefined})}>{destinations.map((x,i)=><option value={i} key={i}>{x.species}</option>)}</select></label>
  {r.shinyDone&&<button onClick={()=>save({shinyDone:undefined})}>Novo ciclo shiny</button>}</div>
  {card('Preparar outro Pokémon',r.recipe?r.recipe.name+' · '+r.recipe.item+(r.recipe.item2?' + '+r.recipe.item2:''):'Informe a receita e as rotas verificadas no jogo.',!!r.other,()=>save({other:!r.other,otherDone:undefined}),!!r.otherDone,!r.recipe)}
  {r.recipe&&stock?.goal===recipeKey(r.recipe)&&<small>{r.recipe.item} {stock.first}/{r.recipe.qty}{r.recipe.item2?' · '+r.recipe.item2+' '+stock.second+'/'+r.recipe.qty2:''} · {fmt(stock.gold)} / {fmt(reserve(p.level)+r.recipe.fee)} gold · {stamp(stock.at)}</small>}
  {!r.other&&<button type="button" onClick={()=>setEdit(!edit)}>{edit?'Cancelar edição':'Configurar receita'}</button>}
  {edit&&!r.other&&<form className="stack" onSubmit={e=>{e.preventDefault();if(validRecipe(draft)){save({recipe:draft,otherDone:undefined,other:false});setEdit(false)}}}>
   <label>Pokémon e estágio desejado<input required maxLength={45} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
   {(['','2'] as const).map(k=><div className="fields" key={k}>
    <label>{k?'Segundo item (opcional)':'Primeiro item'}<input maxLength={45} value={draft[`item${k}`]} onChange={e=>setDraft({...draft,[`item${k}`]:e.target.value,...(k&&!e.target.value?{qty2:0}:{})})}/></label>
    <label>Quantidade<input type="number" min={k?0:1} disabled={!!k&&!draft.item2} value={draft[`qty${k}`]} onChange={e=>setDraft({...draft,[`qty${k}`]:Number(e.target.value)})}/></label>
    <label>Rota do item<select value={draft[`route${k}`]} onChange={e=>setDraft({...draft,[`route${k}`]:Number(e.target.value)})}>{options}</select></label>
   </div>)}
   <label>Taxa em gold além da reserva<input type="number" min="0" value={draft.fee} onChange={e=>setDraft({...draft,fee:Number(e.target.value)})}/></label>
   <small>Use nomes exatos da mochila. Confirme os drops da rota no jogo. Salvar deixa a rotina pausada.</small>
   <button disabled={!validRecipe(draft)}>Salvar receita</button>
  </form>}
  <small>O preparo termina com os materiais e a taxa disponíveis, sem consumo ou compra. Tarefas do Passe fora da caça e resgates ficam manuais.</small>
  {p.history?.length?<details><summary>Últimas trocas de rota</summary>{p.history.slice(0,10).map(x=><p key={x.at}>{stamp(x.at)} · {destinations[x.destination].name} · {reasons[x.reason]}</p>)}</details>:null}
 </section>
}
