import {RouteBoard} from './RouteBoard'
import {useState} from 'react'
import {ChevronRight, SlidersHorizontal, Trash2, TriangleAlert, ArrowRightLeft, Settings2, CheckCircle2, Diff} from 'lucide-react'
import {base, evaluate, rates, simulationLabel, readiness} from './strategy'
import {fmt,humanDate,localTime,diffSession,gen} from './data'
import {localDate} from './economy/types'
import type {ViewProps,Session,Profile,Strategy} from './model'

const metrics=['Patrimônio/h (gold)','Garantia/h (%)','XP/h','Melhoria/h (%)']
const weights=['Economia','Shiny','Progressão']
function Settings({p,onSave}:{p:Profile;onSave:(s:Strategy)=>void}){
 const [s,set]=useState(p.strategy)
 const [error,warn]=useState('')
 const change=(i:number,k:'goals'|'weights',v:string)=>{const a=s[k].slice();a[i]=Number(v);set({...s,[k]:a})}
 const routes=Array.from(new Set([...p.sessions.map(s=>s.route),p.route,'Mina de Ferro','Santuário Feérico']))
 return <form className="card stack" onSubmit={e=>{
  e.preventDefault()
  if(!s.baseRoute.trim()||!s.candidate.trim()||s.baseRoute.trim()===s.candidate.trim()||!s.goal.trim())return warn('Informe uma meta e duas rotas distintas.')
  if(s.weights.reduce((a,b)=>a+b,0)!==100)return warn('A soma precisa ser 100%.')
  if(s.weights.some((x,i)=>x!==base[i])&&(!s.reason.trim()||s.until<localDate()))return warn('O ajuste temporário precisa de um motivo e validade a partir de hoje.')
  const altered=s.weights.some((n,i)=>n!==p.strategy.weights[i])||s.reason!==p.strategy.reason||s.until!==p.strategy.until
  onSave({...s,mode:altered?s.reason&&s.until?'custom':'balanced':s.mode,baseRoute:s.baseRoute.trim(),candidate:s.candidate.trim()})
 }}>
  <h2>Condições da comparação</h2><datalist id="places">{routes.map(x=><option key={x}>{x}</option>)}</datalist>
  <div className="fields">{(['baseRoute','candidate','goal'] as const).map((k,i)=><label key={k}>{['Rota atual','Alternativa','Meta da equipe'][i]}<input list={i<2?'places':undefined} value={s[k]} onChange={e=>set({...s,[k]:e.target.value})}/></label>)}</div>
  <div><h3>Metas de referência</h3><p>Zero usa a média do primeiro par. Mantenha as mesmas metas em todos os testes. Se a média não for positiva, informe uma meta manual.</p></div>
  <div className="fields">{metrics.map((m,i)=><label key={m}>{m}<input type="number" min={0} step="any" value={s.goals[i]||''} placeholder="Calibrar pelo par 1" onChange={e=>change(i,'goals',e.target.value)}/></label>)}</div>
  <div><h3>Ajuste temporário</h3><p>Distribua 100%, transferindo no máximo dez pontos. Ao expirar, voltam os pesos 60/25/15. O mesmo ajuste é aplicado a toda a simulação.</p></div>
  <div className="fields">{weights.map((w,i)=><label key={w}>{w} (%)<input required type="number" min={base[i]-10} max={base[i]+10} value={s.weights[i]} onChange={e=>change(i,'weights',e.target.value)}/></label>)}
  <label>Válido até<input type="date" value={s.until} onChange={e=>set({...s,until:e.target.value})}/></label></div>
  <label>Motivo do ajuste<input value={s.reason} onChange={e=>set({...s,reason:e.target.value})} placeholder="Ex. priorizar o objetivo da semana"/></label>
  {error&&<p role="alert">{error}</p>}
  <div className="row"><button className="primary">Salvar condições</button><button type="button" onClick={()=>set({...s,weights:base,until:'',reason:''})}>Voltar a 60/25/15</button></div>
 </form>
}
function Editor({s,p,save,remove,cancel}:{s:Session;p:Profile;save:(s:Session)=>void;remove:()=>void;cancel:()=>void}){
 const [x,set]=useState(s)
 const r=rates(p,x)
 const [error,warn]=useState('')
 function submit(){
  if(!x.route.trim()||x.minutes<=0||x.end<x.start||x.pause<0||!x.date||x.target!=null&&x.target>x.end-x.start)return warn('Confira a rota, o horário e os contadores.')
  if(x.pair&&x.cumulative)return warn('Uma leitura acumulada não pode entrar sozinha em um par.')
  if(x.pair&&p.sessions.some(y=>y.id!==x.id&&y.route===x.route&&y.pair===x.pair))return warn('Essa rota já tem um registro neste par.')
  if(x.source==='exemplo'&&x.pair)return warn('O histórico inicial não entra no piloto. Registre uma nova sessão.')
  save({...x,route:x.route.trim()})
 }
 const n=(k:keyof Session,label:string,min?:number,step='any')=><label key={k}>{label}<input type="number" min={min} step={step} required={['start','end','minutes','pause'].includes(k)} value={String(x[k]??'')} onChange={e=>set({...x,[k]:e.target.value===''?null:Number(e.target.value)})} placeholder="Desconhecido"/></label>
 return <form className="stack" onSubmit={e=>{e.preventDefault();submit()}}>
  <div className="between"><h2>Revisar sessão</h2><button type="button" onClick={cancel}>Fechar</button></div>
  <div className="fields">
   <label>Início local<input required type="datetime-local" step="1" value={x.date.includes('T')?localTime(new Date(x.date))+':'+String(new Date(x.date).getSeconds()).padStart(2,'0'):''} onChange={e=>set({...x,date:e.target.value?new Date(e.target.value).toISOString():''})}/></label>
   <label>Rota<input value={x.route} onChange={e=>set({...x,route:e.target.value})}/></label>
   <label>Pokémon e estágio<input value={x.pokemon} onChange={e=>set({...x,pokemon:e.target.value})}/></label>
   <label>Bônus ativos<input value={x.bonuses} placeholder="Ex. VIP ou Sem bônus" onChange={e=>set({...x,bonuses:e.target.value})}/></label>
   <label>Modo<select value={x.mode} onChange={e=>set({...x,mode:e.target.value as Session['mode']})}>{['online','offline','misto','desconhecido'].map(v=><option key={v}>{v}</option>)}</select></label>
   {n('level','Nível',1,'1')}{n('minutes','Duração (min)',0.01)}{n('pause','Paradas (min)',0)}{n('start','Abates iniciais',0,'1')}{n('end','Abates finais',0,'1')}{n('xp','XP ganha',0)}{n('gold','Saldo do Analisador/h')}
  </div>
  <h3>Teste controlado</h3>
  <p>Compare em três pares de uma hora, alternando a ordem. Informe o ganho patrimonial líquido do trecho a preços constantes, sem aportes. Registre zero quando não houver ganho raro. Movimentos vinculados em Patrimônio têm prioridade.</p>
  <div className="fields">
  <label>Par do piloto<select value={x.pair||0} onChange={e=>set({...x,pair:Number(e.target.value)||null})}><option value={0}>Fora do piloto</option><option value={1}>1 · Calibração</option><option value={2}>2 · Teste A</option><option value={3}>3 · Teste B</option></select></label>
  {r.ledger?<p>Usando movimentos vinculados. Piso por hora sem o maior achado: {fmt(r.low)} gold.</p>:<>{n('gain','Ganho patrimonial (gold)')}{n('jackpot','Maior achado (gold)',0)}</>}
  {n('brokeDelta','Pontos shiny ganhos',0,'1')}{n('goalMax','Limite da espécie',1,'1')}{n('progress','Meta financiada no trecho (%)',0)}
  </div>
  <small>Para Gardevoir shiny use 9.100 como limite. Meça o aumento em pontos percentuais da meta “{p.strategy.goal}”. Se não houver progresso, informe 0. Deixe em branco o que não foi medido.</small>
  <label>Observações<input value={x.note} onChange={e=>set({...x,note:e.target.value})}/></label>
  <label className="check"><input type="checkbox" checked={x.verified} onChange={e=>set({...x,verified:e.target.checked})}/>Conferi os dados, o intervalo e o estoque deste teste.</label>
  <label className="check"><input type="checkbox" checked={!!x.supplied} onChange={e=>set({...x,supplied:e.target.checked})}/>Mantive a reserva de gold e não faltaram suprimentos durante o teste.</label>
  {error&&<p role="alert">{error}</p>}
  <div className="between"><button className="primary">Salvar revisão</button><button type="button" className="danger" onClick={remove}><Trash2/>Remover</button></div>
 </form>
}
export default function Routes({profile:p,update,notify,saveSessions,startEditing=false}:ViewProps&{startEditing?:boolean}){
 const [settings,toggle]=useState(startEditing),[edit,setEdit]=useState<Session|null>(null),[pending,ask]=useState(false)
 const [to,setTo]=useState(''),[from,setFrom]=useState(''),[dOpen,showDiff]=useState(false)
 const c=p.strategy, v=evaluate(p)
 const pilot=readiness(p,v)
 const sessions=p.sessions.slice().sort((a,b)=>b.date.localeCompare(a.date))
 function diff(){
  try{
   const a=sessions.find(s=>s.id===from),b=sessions.find(s=>s.id===to)
   if(!a||!b||!a.cumulative||!b.cumulative)throw Error('Selecione duas leituras acumuladas.')
   const s=diffSession(b,a)
   s.id=gen();s.sourceKey='diff-'+a.id+'-'+b.id
   if(p.sessions.some(x=>x.sourceKey===s.sourceKey))throw Error('Esse intervalo já foi registrado.')
   saveSessions([s]);showDiff(false)
  }catch(e){notify(String(e))}
 }
 return <div className="stack">
 <RouteBoard p={p} update={update}/>
 <section className="card stack">
 <div className="between"><h2><ArrowRightLeft/> {v.message}</h2><button onClick={()=>toggle(!settings)}><SlidersHorizontal/>{settings?'Fechar':'Editar condições'}</button></div>
 <p>{v.why} Cada sessão inclui as paradas. A nota usa patrimônio conservador, avanço por espécie, XP e a meta de equipe.</p>
 <div className="row">{weights.map((x,i)=><span key={x} className="pill">{x} {v.w[i]}%</span>)}{c.until>=localDate()&&<small>{c.reason} até {humanDate(c.until)}</small>}</div>
 {settings&&<Settings p={p} onSave={strategy=>{update({strategy});toggle(false)}}/>}
 <div className="scroll"><table><thead><tr><th>Par</th><th>{c.baseRoute}</th><th>{c.candidate}</th><th>Vantagem</th></tr></thead><tbody>
 {v.results.map(({a,b,n,left,right,problem,advantage,win})=><tr key={n}><td>{['','Calibrar','Teste A','Teste B'][n]}</td>{([left,right]).map((s,i)=><td key={i}>{s?<><b>{fmt(s.low,1)}</b>{s.low!==s.high?' a '+fmt(s.high,1):''}<small>Com raro {fmt(s.full,1)}</small><small>Eco {fmt(s.eco,1)} · Shiny {fmt(s.shiny,1)} · Prog. {fmt(s.power,1)}</small></>:(i?b:a)?'Parcial':'—'}</td>)}<td>{problem?<small>{problem}</small>:<span className={win?'pill':''}>{fmt(advantage,1)}%</span>}</td></tr>)}
 </tbody></table></div>
 <details><summary>Entender as metas e a recomendação</summary><p>Para cada componente, dividimos a taxa pelo alvo e multiplicamos pelo peso. A progressão se divide igualmente entre XP e avanço da meta. A nota 100 equivale a atingir as metas. Para trocar, o piso da alternativa deve superar o teto da rota atual em 20% nos dois testes sem o maior achado.</p><div className="fields">{metrics.map((k,i)=><small key={k}>{k} · {v.goals[i]>0?fmt(v.goals[i],5):'a calibrar'}</small>)}</div></details>
 </section>
 <section className="card stack">
  <div className="between"><h2>Piloto da conta</h2><span className="pill">{v.results.filter(r=>!r.problem).length} / 3 pares</span></div>
  <p>{pilot}</p>
  <small>Na conta principal, alterne a ordem das duas rotas a cada par. Só avalie outro perfil se as regras do servidor permitirem.</small>
 </section>
 <section className="card stack">
 <div className="between"><h2>Histórico de sessões</h2><button onClick={()=>showDiff(!dOpen)}><Diff/>Calcular intervalo</button></div>
 {dOpen&&<div className="inset stack"><p>Use duas leituras acumuladas da mesma caça. Os totais originais não entram na comparação. Atribua pausas ao intervalo ao revisar.</p><div className="fields">{[from,to].map((id,i)=><label key={i}>{i?'Leitura final':'Leitura inicial'}<select value={id} onChange={e=>(i?setTo:setFrom)(e.target.value)}><option value="">Selecionar</option>{sessions.filter(s=>s.cumulative).map(s=><option key={s.id} value={s.id}>{humanDate(s.date)} · {s.route} · {fmt(s.minutes,2)} min · {s.end} abates</option>)}</select></label>)}</div><div><button onClick={diff}>Salvar diferença</button></div></div>}
 {!sessions.length?<p>Importe o primeiro extrato ou registre uma sessão manualmente.</p>:<div className="scroll"><table><thead><tr><th>Rota e início</th><th>Tempo</th><th>Abates</th><th>Gold/h</th><th>XP/h</th><th>Teste</th><th/></tr></thead><tbody>
 {sessions.map(s=><tr key={s.id}><td><button className="textLink" onClick={()=>setEdit(s)}>{s.route}</button><small>{humanDate(s.date)} · {s.pokemon||'Equipe sem registro'}</small></td><td>{fmt(s.minutes,2)} min</td><td>{fmt(s.end-s.start)}</td><td>{fmt(s.gold)}</td><td>{fmt(s.xpRate??(s.xp==null?null:s.xp*60/s.minutes))}</td><td><small>{s.verified?<CheckCircle2 size={13}/>:null} {simulationLabel(s)}</small></td><td><button aria-label={'Revisar '+s.route} onClick={()=>setEdit(s)}><Settings2/></button></td></tr>)}
 </tbody></table></div>}
 </section>
 {edit&&<div className="shade"><div className="dialog" role="dialog" aria-label="Revisar sessão" aria-modal="true">{pending?<div className="stack"><h2><TriangleAlert/>Remover esta sessão?</h2><p>{edit.route} · {humanDate(edit.date)}. Os movimentos financeiros e contadores de shiny são separados.</p><div className="row"><button onClick={()=>ask(false)}>Cancelar</button><button className="danger" onClick={()=>{if(p.economy.ledger.some(m=>m.sessionId===edit.id)||p.shiny.some(s=>s.sessionId===edit.id)){notify('Há movimentos ou registros de shiny vinculados. Preserve a sessão.')}else update({sessions:p.sessions.filter(x=>x.id!==edit.id)});setEdit(null);ask(false)}}>Remover sessão</button></div></div>:<Editor s={edit} p={p} save={x=>{update({sessions:p.sessions.map(s=>s.id===x.id?x:s)});setEdit(null)}} remove={()=>ask(true)} cancel={()=>setEdit(null)}/>}</div></div>}
 </div>
}
