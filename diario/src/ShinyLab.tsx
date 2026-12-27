import {marketPrices,destinations} from './routePlanner'
import {useState} from 'react'
import type {Profile} from './model'
import {stamp} from './observations'
type Props={p:Profile;update:(patch:Partial<Profile>)=>void}
export function Study({p,update}:Props){
 const all=p.trials??[], events=all.filter(e=>e.account===p.name)
 const [filter,set]=useState('')
 const species=filter||p.species
 const rows=events.filter(e=>e.species===species)
 const tracker=p.hud?.trackers.find(t=>t.species===species)
 const limit=tracker?.limit??rows[0]?.limit
 const sample=rows.filter(e=>e.limit===limit&&e.before<limit&&['captura','falha'].includes(e.result))
 return <section className="card stack">
 <div className="between"><h2>Captura antes do MAX</h2><select aria-label="Espécie da análise" value={species} onChange={e=>set(e.target.value)}>{[...new Set([p.species,...p.hud?.trackers.map(t=>t.species)??[],...events.map(t=>t.species)])].map(s=><option key={s}>{s}</option>)}</select></div>
 <small>{tracker?tracker.points+' / '+limit+' brokes · '+(tracker.balls??'—')+' bolas visíveis':'Rastreador ausente'} · {sample.length} tentativas na análise</small>
 {[0,25,50,75].map(start=>{
 const group=sample.filter(e=>Math.floor(e.before*4/e.limit)*25===start)
 const k=group.filter(e=>e.result==='captura').length
 return <div key={start} className="between itemRow"><span>{start}% até menos de {start+25}%</span><b>{group.length?k+' em '+group.length+' · '+(100*k/group.length).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%':'Sem amostra'}</b></div>
 })}
 <small>Faixa antes do arremesso. Só entram falhas individuais e capturas confirmadas no mesmo MAX. A bola usada não é identificada. Saltos e capturas com zero brokes anteriores podem escapar da análise. As taxas não provam aumento de chance.</small>
 {rows.filter(e=>e.result==='zeragem').map(e=><div className="between" key={e.at}>{stamp(e.at)} · {e.before} → 0 brokes
 <button onClick={()=>update({trials:all.map(t=>t===e?{...t,result:'captura'}:t)})}>Confirmar captura</button>
 <button onClick={()=>update({trials:all.map(t=>t===e?{...t,result:'lacuna'}:t)})}>Descartar da análise</button></div>)}
 <details><summary>Últimas variações · {rows.length} registradas</summary>{rows.slice(0,30).map(e=><p key={e.at}>{stamp(e.at)} · {e.before} → {e.after} / {e.limit} · variação de bolas {e.balls??'—'} · {e.result}</p>)}</details>
 </section>
}
export function parseListings(raw:string,at:number){
 return raw.trim().split(/\r?\n/).map(line=>{
 const m=line.trim().match(/^(?:shiny\s+)?([\p{L}♀♂.'’ -]{1,45}?)\s+(\d{1,3}(?:\.\d{3})+|\d+)\s+(gold|lc)$/iu)
 if(!m)return null
 const price=Number(m[2].replaceAll('.',''))
 return price>0&&Number.isSafeInteger(price)?{species:m[1].trim(),price,currency:m[3].toUpperCase(),at}:null
 })
}
export function Market({p,update}:Props){
 const [raw,set]=useState('')
 const [query,filter]=useState('')
 const scan=p.marketScan
 const parsed=parseListings(raw,Date.now())
 const listings=p.listings??[]
 const quotes=marketPrices(p)
 const names=[...destinations.map(x=>x.species),p.species,...p.shiny.map(x=>x.species),...p.hud?.trackers.map(x=>x.species)??[],...p.trials?.map(x=>x.species)??[],...quotes.map(x=>x.species)]
 return <section className="card stack"><h2>Mercado shiny</h2>
 <b>{scan?(scan.complete?'Varredura completa':'Varredura parcial')+' · '+scan.count+' de '+(scan.total||'—')+' cotações · '+stamp(scan.at):'Aguardando a próxima reposição de suprimentos'}</b>
 <small>Menor preço pedido por espécie e moeda na vitrine Só Shiny. A leitura automática acontece na cidade. Uma consulta parcial mantém as últimas cotações conhecidas com seus horários. Confira IV e potencial antes de comparar.</small>
 <label>Pesquisar espécie<input type="search" value={query} onChange={e=>filter(e.target.value)} placeholder="Nome do shiny"/></label>
 <div className="stack" style={{maxHeight:360,overflowY:'auto'}}>
 {[...new Map(names.map(s=>[s.toLowerCase(),s])).values()].sort().filter(s=>s.toLowerCase().includes(query.toLowerCase().trim())).map(s=>{
 const items=quotes.filter(x=>x.species.toLowerCase()===s.toLowerCase()).sort((a,b)=>b.at-a.at||a.price-b.price)
 return <div className="between itemRow" key={s}><b>{s}</b>{!items.length?'Sem cotação':['GOLD','LC'].map(c=>{
 const x=items.find(v=>v.currency===c)
 return x&&<span key={c}>{x.price.toLocaleString('pt-BR')} {c} · {stamp(x.at)} · {x.automatic?'Mercado Global':'Manual'}{Date.now()-x.at>86400000?' · antiga':''}</span>
 })}</div>
 })}
 </div>
 <label>Anúncios de hoje · uma espécie por linha<textarea value={raw} onChange={e=>set(e.target.value)} placeholder="Shiny Mudkip 150.000 gold" /></label>
 <small>Use gold ou LC. Para vários anúncios da mesma espécie e moeda no lote, aparece o menor preço.</small>
 {raw&&parsed.includes(null)&&<small>Confira a linha {parsed.indexOf(null)+1}. Informe espécie, preço inteiro e moeda.</small>}
 <button disabled={parsed.includes(null)} onClick={()=>{update({listings:[...listings,...parseListings(raw,Date.now()).filter(x=>x!==null)]});set('')}}>Registrar anúncios</button>
 </section>
}
