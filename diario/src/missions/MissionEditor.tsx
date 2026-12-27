import { useState, type FormEvent } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { brasilia, count, defaultTarget, difficultyRules, elementOptions, fromBrasilia, localDate, newMission, nextDay, timed, validateMission, xpFraction } from './engine'
import { difficulties, objectives, sources, type Mission, type MissionContext, type Objective, type Source } from './types'

interface Props {
  initial:Mission
  list:Mission[]
  ctx:MissionContext
  imported:boolean
  close:()=>void
  save:(m:Mission)=>void
}
const lockedItems=(m:Mission)=>['calendar','journey'].includes(m.source)
const normalItems=['Bilhete Shiny','Bilhete de EXP','Devoted Token','Ultra Ball','Legacy Ball','Premier Ball','Hiper Poção','Revive','Super Revive','Hyper Revive']
const int=(s:string)=>s===''?NaN:Number(s)

export function MissionEditor({initial,list,ctx,close,save,imported}:Props){
 const [draft,set]=useState(initial)
 const [error,setError]=useState('')
 const [xpGoal,setGoal]=useState('')
 const isDaily=draft.source==='daily',contract=draft.source==='contract',pass=draft.source==='pass'
 const special=draft.source==='special',calendar=draft.source==='calendar'
 const edited=list.find(x=>x.id===draft.id)
 const patch=(v:Partial<Mission>,auto=false)=>{
  const m={...draft,...v}
  if(auto){
   m.target=defaultTarget(m)
   if(m.status==='completed')m.progress=m.target
   else if(m.progress>=m.target)m.progress=0
  }
  set(m)
  setError('')
 }
 const reward=(v:Partial<Mission['reward']>)=>patch({reward:{...draft.reward,...v}})
 const item=(i:number,v:Partial<Mission['reward']['items'][number]>)=>reward({items:draft.reward.items.map((p,j)=>i===j?{...p,...v}:p)})
 const rules=difficultyRules[draft.difficulty??'Fácil']
 const changeSpecies=!!(edited&&isDaily&&edited.species&&draft.species&&edited.species!==draft.species)
 const difficultiesPct=isDaily&&['Difícil','Outland'].includes(draft.difficulty??'')
 const updateSource=(source:Source)=>{
   const m=newMission(ctx.profileId,source)
   set({...m,id:draft.id,title:draft.title})
   setError('')
 }
 const validObjectives=(Object.keys(objectives) as Objective[]).filter(o=>
  isDaily||special||contract?['capture','defeat'].includes(o):calendar?o==='claim':true)
 const submit=(e:FormEvent)=>{
  e.preventDefault()
  const m:Mission={...draft,title:draft.title.trim(),stage:draft.stage.trim(),cycle:draft.cycle.trim(),updatedAt:Date.now()}
  const reason=validateMission(m,list,{...ctx,now:Date.now()})
  if(reason)return setError(reason)
  if(changeSpecies&&m.progress!==0)return setError('Uma troca de espécie zera o progresso. Confira a nova contagem.')
  save(m)
 }
 return <form className="card stack ms-editor" onSubmit={submit}>
   <div className="between"><h2>{edited?'Editar missão':imported?'Conferir leitura':'Nova missão'}</h2><button onClick={close} type="button" aria-label="Cancelar edição"><X size={16}/></button></div>
   {imported&&<p className="ms-hint">Confira cada campo no cartão do jogo, incluindo a data, o objetivo e a recompensa. O texto original não vai para o histórico.</p>}
   <div className="fields">
   <label>Origem<select disabled={!!edited} value={draft.source} onChange={e=>updateSource(e.target.value as Source)}>
    {Object.entries(sources).map(([s,label])=><option key={s} value={s}>{label}</option>)}
   </select></label>
   <label>Nome do cartão<input required maxLength={90} value={draft.title} placeholder="Ex. Fada de Hoenn" onChange={e=>patch({title:e.target.value})}/></label>
   <label>Objetivo<select value={draft.objective} onChange={e=>patch({objective:e.target.value as Objective,ball:''},isDaily||contract)}>
    {validObjectives.map(o=><option key={o} value={o}>{objectives[o]}</option>)}
   </select></label>
   {isDaily&&<label>Dificuldade<select value={draft.difficulty} onChange={e=>patch({difficulty:e.target.value as Mission['difficulty'],onlyOnline:e.target.value==='Outland'},true)}>
    {difficulties.map(x=><option key={x}>{x}</option>)}
   </select></label>}
   {timed(draft.source)?<label>Dia em Brasília<input type="date" required value={draft.cycle} max={localDate(Date.now())} onChange={e=>patch({cycle:e.target.value,deadline:nextDay(e.target.value)})}/></label>:
   <>{!contract&&!special&&<label>Temporada ou ciclo<input required maxLength={55} value={draft.cycle} placeholder="Ex. 3 · semana 1" onChange={e=>patch({cycle:e.target.value})}/></label>}
   {contract?<label>Etapa<select value={draft.stage} onChange={e=>patch({stage:e.target.value},true)}>{['I','II','III'].map(x=><option key={x}>{x}</option>)}</select></label>
   :!special&&<label>Etapa<input required maxLength={55} value={draft.stage} placeholder="Ex. Desafio 1" onChange={e=>patch({stage:e.target.value})}/></label>}
   {!special&&<label>Prazo em Brasília<input type="datetime-local" required={pass||draft.source==='event'} value={draft.deadline?brasilia(draft.deadline):''} onChange={e=>patch({deadline:e.target.value?fromBrasilia(e.target.value):null})}/></label>}</>}
   {(!calendar&&!special)&&<>
    {!contract&&<label>Espécie<input maxLength={64} placeholder="Qualquer" value={draft.species} onChange={e=>patch({species:e.target.value})}/></label>}
    {!contract&&<label>Rota<input maxLength={90} placeholder="Qualquer" value={draft.route} onChange={e=>patch({route:e.target.value})}/></label>}
    {!isDaily&&<>
     <label>Região<select required={contract} value={draft.region} onChange={e=>patch({region:e.target.value})}><option value="">Sem restrição</option>{(contract?['Kanto','Johto','Hoenn']:['Kanto','Johto','Hoenn','Sinnoh','Unova','Outland']).map(x=><option key={x}>{x}</option>)}</select></label>
     <label>Tipo<select required={contract} value={draft.element} onChange={e=>patch({element:e.target.value})}><option value="">Qualquer</option>{elementOptions.map(x=><option key={x}>{x}</option>)}</select></label>
    </>}
   </>}
   {draft.objective==='ball'&&<label>Bola exigida<input list="ms-items" placeholder="Qualquer elegível" value={draft.ball} onChange={e=>patch({ball:e.target.value})}/></label>}
   {!calendar&&<>
    <label>Situação<select value={draft.status} onChange={e=>{
       const status=e.target.value as Mission['status']
       patch({status,progress:status==='completed'?draft.target:status==='available'?0:Math.min(draft.progress,draft.target-1)})
     }}><option value="available">Disponível</option><option value="active">Ativa</option><option value="completed">Concluída no jogo</option></select></label>
    <label>Progresso<input type="number" required min="0" max={draft.target} value={draft.progress} onChange={e=>{
     const progress=+e.target.value
     patch({progress,status:progress===draft.target?'completed':progress||draft.status==='completed'?'active':draft.status})
    }}/></label>
    <label>Meta<input type="number" required min="1" value={draft.target||''} onChange={e=>patch({target:+e.target.value})}/></label>
   </>}
   </div>
   {!calendar&&<div className="row">
    <label className="ms-check"><input type="checkbox" checked={draft.onlyOnline} disabled={special||draft.difficulty==='Outland'} onChange={e=>patch({onlyOnline:e.target.checked})}/> Só com o jogo aberto</label>
    {pass&&<><label className="ms-check"><input type="checkbox" checked={draft.premium} onChange={e=>patch({premium:e.target.checked,premiumUnlocked:false})}/> Trilha Premium</label>
    {draft.premium&&<label className="ms-check"><input type="checkbox" checked={draft.premiumUnlocked} onChange={e=>patch({premiumUnlocked:e.target.checked})}/> Trilha confirmada na conta</label>}</>}
   </div>}
   {isDaily&&<div className="ms-hint">
    <p>Escolha no jogo antes de caçar. O dia vira à meia-noite de Brasília. O resgate usa seu nível atual ({ctx.level}) e rende {rules.tokens} Devoted Token(s).</p>
    <p>Sortear de novo custa {count(rules.reroll)} gold e escolher a espécie custa {count(5*rules.reroll)}. Ambos zeram o progresso. {ctx.gold-rules.reroll<ctx.reserve?'O sorteio compromete a reserva.':ctx.gold-5*rules.reroll<ctx.reserve?'Escolher a espécie compromete a reserva.':'Ambas as opções cabem no saldo livre.'}</p>
    {difficultiesPct&&<label>XP total necessária neste nível ({count(xpFraction(ctx.level)*100)}% no resgate, salvo nível máximo)
    <input type="number" min="1" placeholder="Opcional · confira o cartão" value={xpGoal} onChange={e=>setGoal(e.target.value)}/></label>}
    {difficultiesPct&&+xpGoal>0&&<span>Estimativa de {count(Math.floor(int(xpGoal)*xpFraction(ctx.level)))} XP. Confirme o crédito ao resgatar.</span>}
   </div>}
   {contract&&<p className="ms-hint">Até quatro contratos regionais por vez. A entrega da etapa anterior libera a próxima. Abandonar perde o progresso. Confirme o cartão ativo no jogo.</p>}
   <h3>Prêmio indicado no jogo</h3>
   <div className="fields">
    {(['gold','lc','xp','passXp'] as const).map((k,i)=><label key={k}>{['Gold','Legacy Coins','XP do treinador','XP do Passe'][i]}
      <input type="number" min={0} value={draft.reward[k]||''} placeholder="0" onChange={e=>reward({[k]:+e.target.value})}/>
    </label>)}
   </div>
   <datalist id="ms-items">{normalItems.map(x=><option key={x}>{x}</option>)}</datalist>
   {draft.reward.items.map((p,i)=><div className="row" key={i}>
    <label>Item<input list="ms-items" maxLength={72} required value={p.name} onChange={e=>item(i,{name:e.target.value})}/></label>
    <label>Quantidade<input className="ms-count" type="number" min={1} required value={p.qty||''} onChange={e=>item(i,{qty:+e.target.value})}/></label>
    <label className="ms-check"><input type="checkbox" disabled={lockedItems(draft)} checked={p.bound} onChange={e=>item(i,{bound:e.target.checked})}/> Vinculado</label>
    <button type="button" aria-label="Remover item" onClick={()=>reward({items:draft.reward.items.filter((_,j)=>j!==i)})}><Trash2 size={15}/></button>
   </div>)}
   <div className="between">
    <button type="button" onClick={()=>reward({items:[...draft.reward.items,{name:'',qty:1,bound:true}]})}><Plus size={15}/> Item</button>
    <div className="row"><button type="button" onClick={close}>Cancelar</button><button className="primary">Salvar missão</button></div>
   </div>
   {error&&<p role="alert" className="ms-warning">{error}</p>}
 </form>
}
