import {gengarPlan,type Materials} from '../routePlanner'
import {useState, type FormEvent} from 'react'
import { AlertTriangle, Clock3, Coins, Hammer, PackageOpen, ShieldCheck, Sparkles, Wallet, X } from 'lucide-react'
import type {ViewProps} from '../model'
import {localDate, stones, supplies, type Consumption, type Economy} from './types'
import {balance, boundName, coverage, prices, quote, reconcile, reserve, reviveFor, upgrade} from './core'
import {readEconomy} from './forms'
import {asDate,fmt,Hint,integer,Stat,Tabs} from './Shared'

function duration(hours:number|null|undefined){
 if(hours==null)return 'Sem leitura'
 const m=Math.floor(hours*60)
 return m<60?m+' min':Math.floor(m/60)+'h '+(m%60)+'min'
}
const tabs=['Autonomia','Equipe e despertar','Fabricação'] as const
type Tab=typeof tabs[number]
function CountForm({profile,incoming='',update,notify,done}:{done:()=>void}&ViewProps){
 const e=profile.economy, b=balance(e)
 const names=[...supplies,...stones]
 const [data,setData]=useState<Record<string,string>>(()=>{
   const found=readEconomy(incoming).stock
   return Object.fromEntries(names.map(k=>[k,String(found[k]??b.inventory.get(k)??'')]))
 })
 const [error,setError]=useState('')
 const changes=names.filter(k=>data[k]!==''&&integer(data[k])!==b.inventory.get(k))
 function save(ev:FormEvent){
  ev.preventDefault()
  try {
   const next=reconcile(e,{stock:Object.fromEntries(changes.map(k=>[k,integer(data[k])]))},incoming?'Estoque conferido com imagem ou texto':'Estoque conferido manualmente')
   if(next!==e)update({economy:next})
   notify(next===e?'Estoque sem alterações.':'Contagem salva. A diferença não entra como lucro.')
   done()
  }catch(err){setError((err as Error).message)}
 }
 return <form onSubmit={save} className="card econ-card">
  <div className="between"><h2>Conferir mochila</h2><button type="button" onClick={done}><X size={16}/>Cancelar</button></div>
  <p className="econ-meta">Preencha o estoque comum, sem os itens “da conta”. Deixe em branco para manter o registro anterior. Zero confirma que acabou.</p>
  {incoming&&<Hint tone="warn">Verifique as quantidades extraídas. Campos sem reconhecimento mantêm os valores anteriores.</Hint>}
  <div className="fields">{names.map(k=><label key={k}>{k}
    <input type="number" min="0" step="1" value={data[k]} placeholder="Não informado" onChange={ev=>setData({...data,[k]:ev.target.value})}/>
    {!!b.inventory.get(boundName(k))&&<small>+{fmt(b.inventory.get(boundName(k))!)} vinculados</small>}
   </label>)}</div>
  {changes.length>0&&<Hint tone="warn">Divergências a registrar · {changes.map(k=>k+' '+(b.inventory.has(k)?fmt(b.inventory.get(k)!):'?')+' → '+fmt(integer(data[k]))).join(' · ')}</Hint>}
  {error&&<Hint tone="bad">{error}</Hint>}
  <div><button className="primary">Confirmar contagem</button></div>
 </form>
}
function SampleForm({profile,update,notify}:{profile:ViewProps['profile'];update:ViewProps['update'];notify:ViewProps['notify']}){
 const s=profile.economy.sample
 function save(ev:FormEvent<HTMLFormElement>){
  ev.preventDefault()
  const f=new FormData(ev.currentTarget)
  const num=(k:string)=>f.get(k)?Number(f.get(k)):null
  const sample:Consumption={minutes:Number(f.get('minutes')),level:profile.level,ultra:num('ultra'),hyper:num('hyper'),revive:num('revive'),legacy:num('legacy')}
  update({economy:{...profile.economy,sample}})
  notify('Amostra manual atualizada.')
 }
 return <details className="econ-detail">
   <summary>Informar consumo de uma amostra</summary>
   <form className="econ-form" onSubmit={save}>
    <div className="fields">
     <label>Minutos ativos<input name="minutes" type="number" min="0.1" step="any" defaultValue={s?.minutes??5} required/></label>
     {(['ultra','hyper','revive','legacy'] as const).map((k,i)=><label key={k}>{['Ultra Ball','Hiper Poção',reviveFor(profile.level),'Legacy Ball'][i]} usadas
       <input type="number" min="0" step="1" name={k} defaultValue={(k==='revive'&&s?.level!=null&&reviveFor(s.level)!==reviveFor(profile.level))?'':(s?.[k]??'')} placeholder="Sem leitura"/>
     </label>)}
    </div>
    <div><button>Gravar amostra</button></div>
   </form>
 </details>
}
export function craftPlan(opts:{level:number;energy:number;cost:number;materials:number|null;energyCost:number;requiredLevel:number;market:number|null;needed:number}){
 const {level,energy,cost,materials,energyCost,requiredLevel,market,needed}=opts
 const total=materials==null?null:cost+materials
 const count=Math.min(Math.floor(energy/energyCost),needed)
 if(level<requiredLevel)return {state:'locked',total,count:0}
 if(count<=0)return {state:'wait',total,count:0}
 if(total==null||!market)return {state:'unknown',total,count}
 return {state:total<market?'craft':'buy',total,count}
}
function Craft({e,free}:{e:Economy;free:number}){
 const [stone,setStone]=useState<'Venom Stone'|'Darkness Stone'>('Venom Stone')
 const [level,setLevel]=useState(2), [energy,setEnergy]=useState(0), [qty,setQty]=useState(1)
 const venom=stone==='Venom Stone'
 const rule=venom?{level:1,cost:10000,energy:1,recipe:'135 Bottle Of Poison e 45 Small Stone'}:{level:4,cost:75000,energy:2,recipe:'270 Dark Gem, 135 Ghost Essence e 108 Small Stone'}
 const [materials,setMaterials]=useState(''),[market,setMarket]=useState('')
 const input=quote(e,stone)
 const unitPrice=market?Number(market):input?.currency==='gold'&&input.source!=='NPC'?input.price:null
 const r=craftPlan({level,energy,cost:rule.cost,energyCost:rule.energy,requiredLevel:rule.level,market:unitPrice,materials:materials!==''?Number(materials):null,needed:qty})
 const max=Math.min(r.count,Math.floor(free/rule.cost))
 const valid=Number.isInteger(qty)&&qty>0&&Number.isInteger(energy)&&energy>=0&&Number(materials)>=0&&Number(market)>=0
 return <section className="card econ-card">
  <div className="between"><h2><Hammer size={19}/>Fabricar ou comprar</h2><span className="pill">Mestre das Stones</span></div>
  <div className="fields">
   <label>Pedra<select value={stone} onChange={ev=>{setStone(ev.target.value as typeof stone);setMaterials('');setMarket('')}}>{stones.map(k=><option key={k}>{k}</option>)}</select></label>
   <label>Nível do ofício<select value={level} onChange={ev=>setLevel(Number(ev.target.value))}>{[1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>
   <label>Energia disponível<input type="number" min={0} value={energy||''} placeholder="0" onChange={ev=>setEnergy(Number(ev.target.value))}/></label>
   <label>Quantidade desejada<input type="number" min={1} value={qty||''} onChange={ev=>setQty(Number(ev.target.value))}/></label>
  </div>
  <p className="econ-meta">Receita observada no ofício de nível 2, com desconto de 10% · {rule.recipe}. Nível exigido {rule.level}, taxa {fmt(rule.cost)} gold e {rule.energy} de energia por pedra. Confira os materiais da sua faixa na bancada.</p>
  <div className="fields">
   <label>Valor líquido dos materiais por pedra (gold)<input type="number" min="0" value={materials} onChange={ev=>setMaterials(ev.target.value)} placeholder="Quanto renderiam se vendidos"/></label>
   <label>Preço de compra por pedra (gold)<input type="number" min="1" value={market} onChange={ev=>setMarket(ev.target.value)} placeholder={unitPrice?fmt(unitPrice):'Cotação atual'}/></label>
  </div>
  {!valid?<Hint tone="bad">Confira as quantidades e os valores.</Hint>:<>
   <Hint tone={r.state==='craft'&&max>0?'':'warn'}>{r.state==='locked'?'Receita bloqueada até o nível '+rule.level+'. Consulte o mercado ou aguarde.':r.state==='wait'?'Sem energia suficiente. Consulte o mercado ou aguarde a recarga.':r.state==='unknown'?'Informe o custo dos materiais e a cotação para comparar.':r.state==='buy'?'Comprar custa menos ou empata com a fabricação. Preserve a energia.':max===0?'Fabricação mais barata, mas o gold livre não cobre a taxa.':'Fabricar poupa '+fmt(unitPrice!-r.total!)+' gold por unidade. Com energia e saldo atuais, cabem até '+max+' pedra(s), se houver materiais.'}</Hint>
   <div className="econ-pair">
    <div className="econ-pane"><b>Fabricação</b><span className="econ-value">{r.total==null?'—':fmt(r.total*qty)+' gold'}</span><small>Taxas e custo de oportunidade · {qty*rule.energy} de energia</small></div>
    <div className="econ-pane"><b>Mercado</b><span className="econ-value">{!unitPrice?'—':fmt(qty*unitPrice)+' gold'}</span><small>{!unitPrice?'Consulte os lotes antes da compra.':qty*unitPrice>free?'Ultrapassa o saldo livre.':'Preserva a reserva se houver oferta suficiente.'}</small></div>
   </div></>}
  <small>Simulação local. Não consome energia nem altera o inventário.</small>
 </section>
}
function Team({e,level,observed}:{e:Economy;level:number;observed?:Materials}){
 const b=balance(e)
 const team=e.assets.filter(a=>a.pokemon&&b.inventory.get(a.name))
 const initial=team.find(a=>a.name==='Gengar')?.pokemon?.stage??2
 const [stage,setStage]=useState(initial)
 const [inputs,setInputs]=useState(['',''])
 const unit=stones.map((s,i)=>{
   const q=quote(e,s)
   return inputs[i]?Number(inputs[i]):q?.currency==='gold'&&q.source!=='NPC'?q.price:null
 }) as [number|null,number|null]
 const u=upgrade(e,level,stage,unit,observed)
 return <>
  <section className="card econ-card"><div className="between"><h2><Sparkles size={18}/>Despertar do Gengar</h2><span className="pill">Simulação ★5</span></div>
   <div className="fields">
    <label>Estágio de partida<select value={stage} onChange={ev=>setStage(Number(ev.target.value))}>{[0,1,2,3,4,5].map(n=><option key={n} value={n}>{n}/5</option>)}</select></label>
    {u.list.map((r,i)=><label key={r.name}>{r.name} · gold/un.<input type="number" min="1" value={inputs[i]} onChange={ev=>setInputs(inputs.map((v,j)=>i===j?ev.target.value:v))} placeholder={r.price?fmt(r.price):'Preço não informado'}/></label>)}
   </div>
   {stage===5?<Hint>O Gengar já está no último estágio.</Hint>:<>
    <div className="scroll"><table><thead><tr><th>Material</th><th>Necessário</th><th>Registrado</th><th>Faltam</th><th>Comprar (gold)</th></tr></thead>
     <tbody>{u.list.map(r=><tr key={r.name}><td>{r.name}</td><td>{u.need}</td><td>{observed||b.inventory.has(r.name)?r.qty:'—'}</td><td>{r.missing}</td><td>{r.cost==null?'Sem preço':fmt(r.cost)}</td></tr>)}</tbody></table></div>
    <p>Taxa do estágio {stage+1} · <b>{fmt(u.fee)} gold</b> · Total {u.cost==null?'a partir de '+fmt(u.minimum):fmt(u.cost)} gold</p>
    {u.funded!=null&&<div className="econ-bar"><div style={{width:u.funded*100+'%'}}/></div>}
    <Hint tone={u.free<u.minimum||u.cost==null?'warn':''}>{u.free<u.minimum?'Aguardar. Faltam pelo menos '+fmt(u.minimum-u.free)+' gold para manter a reserva.':u.cost==null?'Informe as cotações em gold das pedras que faltam.':'O custo estimado cabe no saldo livre. Após o avanço sobrariam '+fmt(u.free-u.cost)+' gold livres.'}</Hint>
    {observed&&<small>Mochila e caixa observados em {stamp(observed.at)}. Sem débito ou consumo automático.</small>}
    <small>Conta apenas o que falta para uma tentativa. Estoque sem leitura é tratado como zero nesta simulação. A partir do estágio 4 pode haver falhas com perda de pedras. Confirme a oferta e o preço unitário antes de investir.</small>
   </>}
  </section>
  <section className="card econ-card">
   <h2>Exemplares registrados</h2>
   {!team.length?<p className="econ-meta">Cadastre as capturas e compras na aba Patrimônio.</p>:<div className="scroll"><table><thead><tr><th>Pokémon</th><th>IV</th><th>Despertar</th><th>Teto</th><th>Meta de compra</th></tr></thead>
   <tbody>{team.map(a=>{const p=a.pokemon!;return <tr key={a.name}><td><b>{a.name}</b>{p.shiny?' · Shiny':''}</td><td>{p.iv}%</td><td>{p.stage}/{p.stars}</td><td>{p.ceiling?fmt(p.ceiling)+'×':'—'}</td><td>{p.iv>=80&&p.stars===5?'Atende':'Abaixo da meta'}</td></tr>})}</tbody></table></div>}
   <small>Registre novos exemplares e estágios em Patrimônio → Movimento. A meta de compra é IV ≥80% e cinco estrelas.</small>
  </section>
 </>
}
export default function StockView(props:ViewProps){
 return <Stock key={props.profile.id+'-'+props.profile.level+(props.incoming?'ocr':'manual')} {...props}/>
}
import {walletView,stamp,routeContext,consumptionFromBag} from '../observations'
function Stock(props:ViewProps){
 const {profile,notify,update,clearIncoming}=props
 const {economy:e,level}=profile
 const [tab,setTab]=useState<Tab>('Autonomia')
 const [editing,setEditing]=useState(!!props.incoming)
 const [hours,setHours]=useState('4')
 const sessions=profile.sessions.filter(s=>s.minutes>0&&s.source!=='exemplo'&&!s.cumulative)
 const targetPlan=gengarPlan(profile)
 const cash=walletView(profile),bag=profile.bag,seed=e.ledger.every(x=>x.id==='initial-gengar')
 const recent=consumptionFromBag(profile)
 const [sampleId,setSampleId]=useState(recent?'recent':e.sample?'manual':sessions.find(s=>s.route===routeContext(profile,Date.now()).route)?.id??sessions[0]?.id??'manual')
 const sample=sampleId==='recent'?recent??{minutes:0,level,hyper:null,revive:null,ultra:null,legacy:null}:sampleId==='manual'?e.sample:sessions.find(s=>s.id===sampleId)
 const [newLevel,setLevel]=useState(String(level))
 const hold=reserve(level), b={...balance(e),gold:cash.amount}, free=Math.max(0,b.gold-hold)
 const validHours=Number(hours)>0&&Number(hours)<=720
 const plan=coverage(e,level,sample,validHours?Number(hours):0,bag,seed)
 const first=plan.earliest
 const validLevel=Number.isInteger(Number(newLevel))&&Number(newLevel)>0&&Number(newLevel)<=10000
 const upcoming=level<=150?151:level<=250?251:null
 return <div className="econ stack">
  <Hint>{bag?'Estoque do Helper · '+stamp(bag.at)+' · Legacy exige conferência manual.':seed?'Sem leitura do Helper. As quantidades iniciais são históricas.':'Estoque informado manualmente.'} {cash.label} · {fmt(cash.amount)} gold.</Hint>
  <div className="econ-kpis">
    <Stat icon={Clock3} label="Primeiro limite" value={duration(first?.time)} hint={first?.name??'Informe o consumo'} emph/>
    <Stat icon={ShieldCheck} label="Reserva em gold" value={fmt(hold)} hint={'Nível '+level+' · '+reviveFor(level)}/>
    <Stat icon={Wallet} label="Livre para investir" value={fmt(free)} hint={b.gold<hold?'Faltam '+fmt(hold-b.gold)+' para a reserva':'Gold após reservar um lote'}/>
    <Stat icon={Coins} label="Reposição em gold" value={!validHours?'—':fmt(plan.cost)} hint={plan.partial?'Estimativa parcial':'Para '+hours+' h de caça'}/>
  </div>
  <div className="between"><Tabs labels={tabs} selected={tab} change={setTab}/><button className="primary" onClick={()=>setEditing(true)}><PackageOpen size={16}/> Conferir mochila</button></div>
  {editing&&<CountForm {...props} done={()=>{setEditing(false);if(props.incoming)clearIncoming()}}/>}
  {tab==='Autonomia'&&<>
   <section className="card econ-card">
    <div className="between"><h2><PackageOpen size={19}/>Previsão de suprimentos</h2><span className="pill">Lotes de 1.000</span></div>
    <div className="fields">
     <label>Consumo de referência<select value={sampleId} onChange={v=>setSampleId(v.target.value)}>
       {(recent||sampleId==='recent')&&<option value="recent">{recent?'Variação da mochila · '+recent.minutes.toLocaleString('pt-BR',{maximumFractionDigits:1})+' min':'Aguardando duas leituras recentes'}</option>}
       <option value="manual">Amostra manual</option>
       {sessions.map(s=><option value={s.id} key={s.id}>{asDate(s.date)} · {s.route} · {fmt(s.minutes)} min{s.source==='exemplo'?' · Exemplo':''}</option>)}
     </select></label>
     <label>Horas planejadas<input type="number" min=".1" max="720" step=".1" value={hours} onChange={ev=>setHours(ev.target.value)}/></label>
    </div>
    <div className="scroll"><table><thead><tr><th>Suprimento</th><th>Unidades</th><th>Uso/h</th><th>Tempo até limite</th><th>Repor</th><th>Gold</th></tr></thead>
     <tbody>{plan.rows.map(r=><tr key={r.name}><td><b>{r.name}</b><small>{r.threshold?'Margem de 100':r.name==='Legacy Ball'?'Só shiny':fmt(prices[r.name])+' gold/un.'}</small></td>
      <td>{r.qty==null?'—':fmt(r.qty)}</td><td>{r.rate?fmt(r.rate):'—'}</td>
      <td>{r.time==null?'Desconhecido':<span className={r.time<Number(hours)?'econ-negative':'econ-good'}>{duration(r.time)}</span>}</td>
      <td>{!validHours||r.units==null?'—':fmt(r.units)}</td><td>{!validHours||r.cost==null?'—':fmt(r.cost)}</td>
     </tr>)}</tbody></table></div>
    {!validHours?<Hint tone="bad">Escolha uma duração entre 0,1 e 720 horas.</Hint>:plan.cost>b.gold?<Hint tone="bad">O caixa não cobre a cesta. Faltam pelo menos {fmt(plan.cost-b.gold)} gold.</Hint>:plan.partial?<Hint tone="warn">Sem leitura ou consumo válido para algum suprimento. Complete os dados para fechar o orçamento.</Hint>:
     <Hint tone={b.gold-plan.cost<hold?'warn':''}>Após a reposição, {fmt(b.gold-plan.cost)} gold em caixa e {fmt(Math.max(0,b.gold-plan.cost-hold))} livres para investir. Confira as quantidades no jogo antes da saída.</Hint>}
    <small>A autonomia usa apenas a amostra escolhida, sem leitura ao vivo. A margem de 100 Ultra Balls atende também encontros comuns. Legacy Ball não entra na cesta. Confira a regra de shiny e a troca para Ultra no Helper.</small>
    <SampleForm {...props}/>
   </section>
   <section className="card econ-card">
    <div className="between"><h2><AlertTriangle size={18}/>Faixa de Revive</h2><span className="pill">Nível {level}</span></div>
    <p className="econ-meta">{upcoming?'Ao chegar ao nível '+upcoming+', use '+reviveFor(upcoming)+'. A reserva aumenta nos cinco níveis anteriores até '+fmt(reserve(upcoming))+' gold.':'Você está na faixa de Hyper Revive.'} As unidades de outra faixa não contam para a autonomia.</p>
    <form className="row" onSubmit={ev=>{ev.preventDefault();if(!validLevel)return;update({level:Number(newLevel)});notify('Nível atualizado. Confira o estoque compatível.') }}>
     <label>Nível atual<input type="number" min="1" max="10000" required value={newLevel} onChange={ev=>setLevel(ev.target.value)}/></label>
     <button disabled={!validLevel||Number(newLevel)===level}>Atualizar nível</button>
    </form>
    {validLevel&&Number(newLevel)!==level&&<small>Nova reserva · {fmt(reserve(Number(newLevel)))} gold · {reviveFor(Number(newLevel))}</small>}
   </section>
  </>}
  {tab==='Equipe e despertar'&&<Team e={e} level={level} observed={targetPlan.fresh?targetPlan.bag:undefined}/>}
  {tab==='Fabricação'&&<Craft e={e} free={free}/>}
 </div>
}
