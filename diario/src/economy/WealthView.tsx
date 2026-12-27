import {Market} from '../ShinyLab'
import {walletView,stamp} from '../observations'
import { useState, type FormEvent } from 'react'
import { ArrowDownLeft, ArrowUpRight, BarChart3, CircleDollarSign, Coins, History, LockKeyhole, Package, Plus, Wallet, X } from 'lucide-react'
import type { ViewProps } from '../model'
import { LC, kinds, localDate, type Currency, type Economy, type Quote } from './types'
import { amount, balance, displayName, fee, liquid, quote, reconcile, reserve, saveAsset, saveQuote, sessionGain, upgrade, valuation } from './core'
import { postInterval, postTrade, quoteInput, readEconomy, type Trade } from './forms'
import { asDate, fmt, Hint, integer, ItemList, signed, Stat, Tabs } from './Shared'

type Commit = (e:Economy,message:string)=>void
const tabs=['Inventário','Cotações','Mercado shiny','Movimentos'] as const
type Tab=typeof tabs[number]
type Editor='Saldo'|'Movimento'|'Cotação'
function numberOrBlank(value:number|undefined|null){return value==null?'':String(value)}
function ShowMoney({n,unit}:{n:number;unit:Currency}){
 return <strong className={n<0?'econ-negative':'econ-good'}>{signed(n)} {unit==='gold'?'gold':'LC'}</strong>
}

function WalletForm({e,commit,raw}:{e:Economy;commit:Commit;raw:string}) {
 const b=balance(e), read=readEconomy(raw)
 const [gold,setGold]=useState(String(read.gold??b.gold))
 const [lc,setLc]=useState(String(read.lc??b.lc))
 const [error,setError]=useState('')
 const dg=Number(gold)-b.gold, dl=Number(lc)-b.lc
 function onSubmit(ev:FormEvent<HTMLFormElement>){
  ev.preventDefault()
  try{
   const note=String(new FormData(ev.currentTarget).get('note')||'Saldo conferido manualmente')
   const next=reconcile(e,{gold:integer(gold),lc:integer(lc),stock:{}},note)
   commit(next,next===e?'Saldo sem alterações.':'Saldo conferido. A diferença fica fora do lucro de caça.')
  }catch(err){setError((err as Error).message)}
 }
 return <form className="econ-form" onSubmit={onSubmit}>
  <div className="fields"><label>Saldo em gold<input type="number" required min="0" value={gold} onChange={v=>setGold(v.target.value)}/></label>
  <label>Saldo em LC<input required min="0" type="number" value={lc} onChange={v=>setLc(v.target.value)}/></label>
  <label>Motivo da diferença<input name="note" maxLength={160} placeholder="Ex. saldo observado na cidade"/></label></div>
  <Hint tone={dg||dl?'warn':''}>Diferença de {signed(dg)} gold e {signed(dl)} LC. Confirme só o que já entrou na carteira. Este ajuste não conta como rendimento.</Hint>
  {error&&<Hint tone="bad">{error}</Hint>}
  <div><button className="primary">Confirmar saldo</button></div>
 </form>
}

function QuoteForm({e,commit,raw,name}:{e:Economy;commit:Commit;raw:string;name:string}) {
 const q=quoteInput(raw)
 const before=name?quote(e,name):undefined
 const [source,setSource]=useState<Quote['source']>(before?.source??q.source)
 const [currency,setCurrency]=useState<Currency>(before?.currency??q.currency)
 const [error,setError]=useState('')
 const [key,setKey]=useState(name||q.name)
 function onSubmit(ev:FormEvent<HTMLFormElement>){
  ev.preventDefault()
  const f=new FormData(ev.currentTarget)
  try{
   const target=displayName(e,key)
   const next=saveQuote(e,{
    name:target,price:Number(f.get('price')),date:String(f.get('date')),currency:target===LC||source==='NPC'?'gold':currency,
    source,volume:source==='NPC'?0:Number(f.get('volume')),floor:f.get('floor')?Number(f.get('floor')):null,
    comparable:f.has('comparable'),
   })
   commit(next,'Cotação salva. Valores históricos recalculados na mesma base.')
  }catch(err){setError((err as Error).message)}
 }
 return <form className="econ-form" onSubmit={onSubmit}>
   <div className="fields">
    <label>Item ou exemplar<input list="econ-list" required value={key} placeholder="Ex. Gengar" maxLength={90} onChange={v=>setKey(v.target.value)}/></label>
    <label>Referência<select value={source} onChange={v=>setSource(v.target.value as Quote['source'])}><option value="Mercado Global">Mediana de 7 dias</option><option value="Oferta">Anúncio</option><option>NPC</option></select></label>
    <label>Data da consulta<input name="date" type="date" max={localDate()} defaultValue={localDate()} required/></label>
    <label>Moeda<select disabled={source==='NPC'||key===LC} value={source==='NPC'||key===LC?'gold':currency} onChange={v=>setCurrency(v.target.value as Currency)}><option value="gold">Gold</option><option value="lc">LC</option></select></label>
   </div>
   <div className="fields">
    <label>Preço bruto por unidade<input type="number" name="price" min="0.01" step="0.01" required defaultValue={q.price||before?.price||''}/></label>
    {source!=='NPC'&&<><label>Volume em 7 dias<input type="number" name="volume" min="0" defaultValue={q.volume||0} required/></label>
    <label>Piso líquido por unidade (gold)<input type="number" name="floor" min="0" defaultValue={numberOrBlank(before?.floor)} placeholder="Sem piso comprovado"/></label></>}
   </div>
   <label className="econ-check"><input type="checkbox" name="comparable" defaultChecked={before?.comparable??true}/>Referência comparável em espécie, IV, estrelas, shiny e potencial, quando aplicável.</label>
   {error&&<Hint tone="bad">{error}</Hint>}
   <div className="econ-actions"><button className="primary">Salvar cotação</button><button type="button" onClick={()=>{setKey(LC);setSource('Mercado Global');setCurrency('gold')}}>Cotar 1 LC em gold</button></div>
 </form>
}
function TradeForm({profile,commit,raw}:{profile:ViewProps['profile'];commit:Commit;raw:string}){
 const e=profile.economy
 const [kind,setKind]=useState<Trade['kind']>('buy')
 const [currency,setCurrency]=useState<Currency>('gold')
 const [name,setName]=useState(readEconomy(raw).name)
 const [pokemon,setPokemon]=useState(false)
 const [tax,setTax]=useState<Trade['feeMode']>('market')
 const [money,setMoney]=useState('')
 const [materials,setMaterials]=useState<{name:string;qty:string}[]>([])
 const [error,setError]=useState('')
 const external=['deposit','withdrawal','transfer'].includes(kind)
 const debit=['buy','craft','upgrade'].includes(kind)
 const financial=['sale','buy'].includes(kind)
 const acquisition=['buy','capture','deposit'].includes(kind)
 const newMon=acquisition&&(pokemon||kind==='capture')&&name!==LC
 const hasMaterials=kind==='craft'||kind==='upgrade'
 const target=e.assets.find(x=>x.name===name)?.pokemon
 const gengar=kind==='upgrade'&&name==='Gengar'&&target?.stars===5&&target.stage<5&&!target.shiny?upgrade(e,profile.level,target.stage):null
 const lcTrade=financial&&name===LC
 const parsed=Number(money)
 const b=balance(e)
 const cash=currency==='gold'||lcTrade
 const risk=debit&&cash&&b.gold-parsed<reserve(profile.level)
 function onSubmit(ev:FormEvent<HTMLFormElement>){
   ev.preventDefault()
   const f=new FormData(ev.currentTarget)
   const field=(k:string)=>String(f.get(k)??'').trim()
   try{
    const movement:Trade={kind,amount:parsed,currency:lcTrade?'gold':currency,name:displayName(e,name),qty:newMon||kind==='upgrade'?1:Number(f.get('qty')),
     note:field('note'), date:field('date'), feeMode:kind==='sale'?tax:'net',sessionId:external?'':field('session'),
     rare:f.has('rare'),outgoing:field('direction')==='out',
     materials:hasMaterials?materials.map(row=>({name:displayName(e,row.name),qty:integer(row.qty)})):undefined,
     pokemon:newMon?{stars:Number(f.get('stars')),iv:Number(f.get('iv')),shiny:f.has('shiny'),stage:Number(f.get('stage')),ceiling:field('ceiling')?Number(f.get('ceiling')):null}:undefined}
    const updated=postTrade(e,movement)
    commit(updated,'Movimento registrado no diário.')
   }catch(err){setError((err as Error).message)}
 }
 return <form className="econ-form" onSubmit={onSubmit}>
  <div className="fields">
   <label>Operação<select value={kind} onChange={v=>{setKind(v.target.value as Trade['kind']);setMoney('');setError('');setMaterials([]);setTax('market');setPokemon(false)}}>
    {Object.entries(kinds).filter(([k])=>!['start','correction','reward'].includes(k)).map(([k,v])=><option key={k} value={k}>{v}</option>)}
   </select></label>
   <label>Data<input type="date" required name="date" defaultValue={localDate()} max={localDate()}/></label>
   <label>Item ou exemplar{external?' (opcional)':''}<input list="econ-list" value={name} required={!external} maxLength={90} onChange={v=>{setName(v.target.value);setMaterials([])}} placeholder={external?'Só moeda se vazio':'Ex. Gengar #2'}/></label>
   {kind!=='upgrade'&&!newMon&&<label>Quantidade<input required name="qty" type="number" defaultValue="1" min="1"/></label>}
   {kind==='transfer'&&<label>Direção<select name="direction"><option value="out">Saiu do perfil</option><option value="in">Entrou no perfil</option></select></label>}
  </div>
  {financial&&<div className="econ-actions">
   <button type="button" onClick={()=>{setName(LC);setCurrency('gold');setTax('market');setPokemon(false)}}>Negociar LC por gold</button>
   {kind==='buy'&&!lcTrade&&<label className="econ-check"><input type="checkbox" checked={pokemon} onChange={v=>setPokemon(v.target.checked)}/>Registrar Pokémon</label>}
  </div>}
  {newMon&&<div className="econ-pane">
    <div className="fields">
     <label>IV (%)<input type="number" min={kind==='buy'?80:0} max="100" name="iv" required/></label>
     <label>Estrelas<input type="number" min={kind==='buy'?5:1} max="5" name="stars" required/></label>
     <label>Despertar<input type="number" name="stage" min="0" max="5" defaultValue="0" required/></label>
     <label>Teto (×)<input type="number" name="ceiling" min="1" step="0.01"/></label>
    </div>
    <label className="econ-check"><input name="shiny" type="checkbox"/>Shiny</label>
    <small>Identifique duplicatas pelo nome, como Gengar #2. A meta de compra é IV ≥80% e ★5.</small>
  </div>}
  <div className="fields">
    <label>Moeda<select disabled={lcTrade} value={lcTrade?'gold':currency} onChange={v=>setCurrency(v.target.value as Currency)}><option value="gold">Gold</option><option value="lc">LC</option></select></label>
    <label>{debit?'Custo total':kind==='sale'?'Total da venda':external?'Valor transferido':'Valor recebido'}<input type="number" min={financial?1:0} required={financial} value={money} placeholder="0" onChange={v=>setMoney(v.target.value)}/></label>
    {kind==='sale'&&<label>Liquidação<select value={tax} onChange={v=>setTax(v.target.value as Trade['feeMode'])}>
     <option value="market">Mercado · descontar 10%</option>
     {!lcTrade&&<option value="npc">NPC · sem taxa</option>}<option value="net">Já líquido</option>
    </select></label>}
    {!external&&<label>Sessão de origem<select name="session"><option value="">Sem vínculo</option>{profile.sessions.map(s=><option key={s.id} value={s.id}>{asDate(s.date)} · {s.route} · {s.end-s.start} abates</option>)}</select></label>}
    <label>Observação ou lote<input maxLength={160} name="note" placeholder="Opcional"/></label>
  </div>
  {hasMaterials&&<div className="econ-pane">
   <div className="between"><b>Materiais consumidos</b>
     <div className="econ-actions">
       {gengar&&<button type="button" onClick={()=>{setMoney(String(gengar.fee));setCurrency('gold');setMaterials(gengar.list.map(r=>({name:r.name,qty:String(gengar.need)})))}}>Preencher receita de Gengar</button>}
       <button type="button" onClick={()=>setMaterials([...materials,{name:'',qty:''}])}>Adicionar material</button>
     </div>
   </div>
   {materials.map((m,i)=><div className="fields" key={i}>
    <label>Material {i+1}<input list="econ-list" required maxLength={90} value={m.name} onChange={ev=>setMaterials(materials.map((v,j)=>j===i?{...v,name:ev.target.value}:v))}/></label>
    <label>Quantidade usada<input type="number" min="1" required value={m.qty} onChange={ev=>setMaterials(materials.map((v,j)=>j===i?{...v,qty:ev.target.value}:v))}/></label>
    <div className="econ-actions"><button type="button" onClick={()=>setMaterials(materials.filter((_,j)=>j!==i))}>Remover</button></div>
   </div>)}
   <small>{kind==='upgrade'?'Registre o despertar após confirmar o novo estágio no jogo. Se a tentativa falhou, registre apenas o consumo das pedras.':'Informe a taxa no custo total e inclua os materiais efetivamente consumidos.'}</small>
  </div>}
  {(kind==='capture'||kind==='drop')&&<label className="econ-check"><input name="rare" type="checkbox"/>Achado excepcional para a comparação de rotas</label>}
  {kind==='sale'&&money&&<Hint>Recebimento líquido de {amount(cash?'gold':'lc',parsed-(tax==='market'?fee(parsed):0))}. O estoque vendido sai da carteira.</Hint>}
  {risk&&<Hint tone="warn">O gasto deixaria o saldo abaixo da reserva. Registre apenas se a operação já ocorreu no jogo.</Hint>}
  <small>Registre só movimentações realizadas. Use o mesmo vínculo para o loot e os custos do trecho inteiro. Não some o saldo do Analisador ao resultado desses lançamentos.</small>
  {error&&<Hint tone="bad">{error}</Hint>}
  <div><button className="primary">Registrar movimento</button></div>
 </form>
}

function JournalImport({profile,commit}:{profile:ViewProps['profile'];commit:Commit}){
 const [id,setId]=useState('')
 const [error,setError]=useState('')
 const e=profile.economy
 const options=profile.sessions.filter(x=>!x.cumulative&&x.source!=='exemplo')
 const s=options.find(x=>x.id===id)
 const result=s?sessionGain(e,id):null
 if(!options.length)return null
 function apply(){
   if(!s)return
   try{
     const next=postInterval(e,s)
     commit(next,next===e?'Esse trecho já está na carteira.':'Consumo e loot registrados. Confira os preços pendentes.')
     setError('')
   }catch(err){setError((err as Error).message)}
 }
 return <details className="econ-detail">
  <summary>Aplicar loot e consumo de um extrato</summary>
  <div className="econ-form">
   <label>Trecho de caça<select value={id} onChange={ev=>{setId(ev.target.value);setError('')}}>
    <option value="">Escolha uma sessão</option>{options.map(x=><option value={x.id} key={x.id}>{asDate(x.date)} · {x.route} · {x.end-x.start} abates</option>)}
   </select></label>
   {s&&<>
    <div className="econ-meta">{s.items.map(x=>x.name+' ×'+x.qty).join(' · ')||'Sem loot detalhado.'}<br/>
     Consumo · Ultra {s.ultra??'?'} · Legacy {s.legacy??'?'} · Hiper Poção {s.hyper??'?'} · Revive {s.revive??'?'}
    </div>
    {result?<Hint tone={result.complete?'':'warn'}>{result.complete?'Movimentos lançados · '+fmt(result.low)+' a '+fmt(result.high)+' gold de variação neste trecho.':'Movimentos lançados. Confira preços sem referência na aba Inventário.'}</Hint>:<>
     <small>Use o estoque de antes da sessão. A confirmação subtrai os insumos e adiciona os itens à mochila. Não credita o valor teórico de venda. Registre capturas individuais em Movimento.</small>
     <div><button onClick={apply}>Confirmar movimentação</button></div>
    </>}
   </>}
   {error&&<Hint tone="bad">{error}</Hint>}
  </div>
 </details>
}

export default function WealthView(props:ViewProps&{startMarket?:boolean}){
 return <Wealth key={props.profile.id+'|'+(props.incoming?'ocr':'manual')} {...props}/>
}
function Wealth({profile,update,incoming='',clearIncoming,notify,startMarket}:ViewProps&{startMarket?:boolean}){
 const cash=walletView(profile)
 const e=profile.economy
 const [tab,setTab]=useState<Tab>(startMarket?'Mercado shiny':'Inventário')
 const [item,setItem]=useState('')
 const initial=readEconomy(incoming)
 const [editor,setEditor]=useState<Editor|null>(incoming?(initial.price?'Cotação':initial.gold!=null||initial.lc!=null?'Saldo':'Movimento'):null)
 const [filter,setFilter]=useState('')
 const b=balance(e), total=valuation(e), hold=reserve(profile.level)
 function close(){setEditor(null);setItem('');if(incoming)clearIncoming()}
 const commit:Commit=(value,message)=>{
   if(value!==e)update({economy:value})
   setTab(editor==='Cotação'?'Cotações':'Movimentos')
   close()
   notify(message)
 }
 function edit(k:Editor,n=''){setItem(n);setEditor(k)}
 const subtitle=total.uncertain?'Parcial · confira as cotações':'Com ativos avaliados'
 const groups=total.rows.filter(x=>x.name.toLowerCase().includes(filter.toLowerCase()))
 function toggleLock(name:string){
   const a=e.assets.find(r=>r.name===name)
   if(!a)return
   const next=saveAsset(e,{...a,protected:!a.protected})
   if(next.assets.find(x=>x.name===name)?.protected===a.protected)return notify('Suprimentos, pedras, shinies e itens vinculados mantêm a proteção.')
   update({economy:next})
 }
 return <div className="econ stack">
  {cash.at&&<Hint>{cash.label} · {fmt(cash.amount)} gold em {stamp(cash.at)}. Os valores abaixo vêm do histórico manual. Use Saldo para conciliá-los sem registrar lucro.</Hint>}
  <ItemList e={e}/>
  <div className="econ-kpis">
   <Stat icon={Wallet} label="Patrimônio em gold" value={fmt(total.low)} hint={subtitle} emph/>
   <Stat icon={Coins} label="Caixa manual" value={fmt(b.gold)} hint={fmt(Math.max(0,b.gold-hold))+' livres para investir'}/>
   <Stat icon={CircleDollarSign} label="Legacy Coins" value={fmt(b.lc)} hint={total.rate?'1 LC ≈ '+fmt(total.rate)+' gold':'Cotação pendente'}/>
   <Stat icon={Package} label="Inventário" value={fmt(total.rows.length)} hint={total.rows.filter(x=>!x.known).length+' sem preço confiável'}/>
  </div>
  <div className="between"><Tabs labels={tabs} selected={tab} change={setTab}/>
   <div className="econ-actions"><button onClick={()=>edit('Saldo')}>Conferir saldo</button><button onClick={()=>edit('Cotação')}>Cotar</button><button className="primary" onClick={()=>edit('Movimento')}><Plus size={16}/> Movimento</button></div>
  </div>
  {editor&&<section className="card econ-card" key={editor+item}>
    <div className="between"><h2>{editor==='Movimento'?'Novo movimento':editor==='Saldo'?'Conferência de saldo':'Registrar cotação'}</h2><button onClick={close} aria-label="Cancelar edição"><X size={16}/> Cancelar</button></div>
    {incoming&&<Hint tone="warn">Confira os dados reconhecidos antes de gravar. Preencha valores e origem quando não identificados.</Hint>}
    {editor==='Saldo'?<WalletForm e={e} commit={commit} raw={incoming}/>:editor==='Cotação'?<QuoteForm e={e} commit={commit} raw={incoming} name={item}/>:<TradeForm profile={profile} commit={commit} raw={incoming}/>}
  </section>}
  {tab==='Mercado shiny'&&<Market p={profile} update={update}/>}
  {tab==='Inventário'&&<section className="card econ-card">
    <div className="between"><h2><Package size={19}/>Ativos do perfil</h2><label><input type="search" placeholder="Buscar ativo" aria-label="Buscar ativo" value={filter} onChange={v=>setFilter(v.target.value)}/></label></div>
    {total.uncertain&&<Hint tone="warn">Valor parcial entre {fmt(total.low)} e {fmt(total.high)} gold para a parte avaliada. Itens sem preço e LC sem conversão ficam separados.</Hint>}
    {groups.length?<div className="scroll"><table><thead><tr><th>Ativo</th><th>Quantidade</th><th>Estimativa em gold</th><th>Referência</th><th>Ações</th></tr></thead><tbody>
      {groups.map(r=><tr key={r.name}>
       <td className="econ-item"><b>{r.name}</b>{r.asset?.pokemon&&<small>IV {r.asset.pokemon.iv}% · ★{r.asset.pokemon.stars} · {r.asset.pokemon.stage}/{r.asset.pokemon.stars}{r.asset.pokemon.shiny?' · Shiny':''}</small>}</td>
       <td>{fmt(r.qty)}</td><td>{r.asset?.bound?'—':r.low===r.high?(r.known||r.high?fmt(r.high):'—'):fmt(r.low)+' a '+fmt(r.high)}</td>
       <td>{r.reason}</td><td><div className="econ-actions" style={{justifyContent:'flex-end'}}>{!r.asset?.bound&&<button type="button" onClick={()=>edit('Cotação',r.name)}>Cotar</button>}<button onClick={()=>toggleLock(r.name)}>{r.asset?.protected?<><LockKeyhole size={13}/>Protegido</>:'Proteger'}</button></div></td>
      </tr>)}
    </tbody></table></div>:<div className="econ-empty">{filter?'Nenhum ativo encontrado.':'Registre o primeiro movimento para acompanhar seus ativos.'}</div>}
    <small>O custo de reposição é uma estimativa de uso. Só gold em caixa pode financiar a reserva de {fmt(hold)} gold. A proteção atua apenas neste diário.</small>
  </section>}
  {tab==='Cotações'&&<section className="card econ-card">
    <div className="between"><h2><BarChart3 size={19}/>Preços por unidade</h2><button onClick={()=>edit('Cotação',LC)}>Cotar Legacy Coin</button></div>
    <p className="econ-meta">A última consulta de cada ativo vale para todas as sessões comparadas. Para o diário, a referência de mercado é firme com comparabilidade, até 7 dias de idade e volume ≥ 3. Ofertas e preços antigos são incertos. A taxa estimada de venda é de 10%, arredondada para cima por lote.</p>
    {e.quotes.length?<div className="scroll"><table><thead><tr><th>Referência</th><th>Data</th><th>Valor</th><th>Volume</th><th>Confiança</th><th></th></tr></thead><tbody>{e.quotes.slice().reverse().map((q,i)=><tr key={i}>
      <td><b>{q.name}</b><small>{q.source}</small></td><td>{asDate(q.date)}</td><td>{amount(q.currency,q.price)}</td><td>{q.source==='NPC'?'—':fmt(q.volume)}</td>
      <td>{quote(e,q.name)!==q?'Histórica':liquid(q)?'Firme':'Incerta'}</td><td><button onClick={()=>edit('Cotação',q.name)}>Atualizar</button></td></tr>)}</tbody></table></div>:<div className="econ-empty">Informe a primeira cotação do Mercado ou do NPC.</div>}
  </section>}
  {tab==='Movimentos'&&<section className="card econ-card">
    <div className="between"><h2><History size={19}/>Histórico da carteira</h2><span className="pill">{e.ledger.length} registros</span></div>
    <JournalImport profile={profile} commit={commit}/>
    {e.ledger.length?<div>{e.ledger.slice().reverse().map(m=>{
     const origin=profile.sessions.find(s=>s.id===m.sessionId)
     return <div className="econ-ledger" key={m.id}><span className="econ-icon">{m.gold<0||m.lc<0?<ArrowUpRight size={17}/>:<ArrowDownLeft size={17}/>}</span>
      <div><details><summary>{kinds[m.kind]} · {m.note}</summary>
      {m.changes.map((d,i)=><small key={i}>{d.name} {signed(d.qty)}</small>)}
      {!!m.fee&&<small>Taxa já descontada · {amount(m.currency??'gold',m.fee)}</small>}
      <small>{origin?origin.route+' · '+asDate(origin.date):m.sessionId?'Sessão fora da base atual':'Sem vínculo de sessão'}</small></details>
      <small>{asDate(m.date)}{m.rare?' · Achado raro':''}</small></div>
      <div>{m.gold!==0&&<ShowMoney n={m.gold} unit="gold"/>}{m.lc!==0&&<ShowMoney n={m.lc} unit="lc"/>}{!m.gold&&!m.lc&&<small>{m.changes.length} alteração(ões)</small>}</div>
     </div>
    })}</div>:<div className="econ-empty">Nenhum movimento neste perfil.</div>}
  </section>}
 </div>
}
