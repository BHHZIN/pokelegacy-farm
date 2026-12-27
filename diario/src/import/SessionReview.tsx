import { useState } from 'react'
import { AlertCircle, Check, Plus, Trash2, ChevronRight } from 'lucide-react'
import type { FormEvent } from 'react'
import { newSession } from '../model'
import type { Session, ViewProps } from '../model'
import { amount, fold } from './parse'
import type { ReviveKind, parseReport } from './parse'
import { display, metrics, buildDraft, reviewFields, patchForSession } from './draft'
import { sourceKey, similarSession } from './legacy'

interface ReviewProps extends ViewProps{
  report?:ReturnType<typeof parseReport>
  digest?:string
  confidence?:number
  done:()=>void
}

const nowLocal=()=>{
  const now=new Date()
  return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,16)
}

const checked=['start','end','pause','minutes']
export default function SessionReview({profile,saveSessions,report,digest,confidence,done,notify}:ReviewProps){
  const [draft,setDraft]=useState(()=>buildDraft(profile.level,report))
  const [date,setDate]=useState(nowLocal)
  const [route,setRoute]=useState(profile.route)
  const [pokemon,setPokemon]=useState('')
  const [note,setNote]=useState('')
  const [mode,setMode]=useState<Session['mode']>('desconhecido')
  const [bonuses,setBonuses]=useState('')
  const [cumulative,setCumulative]=useState(false)
  const [kind,setKind]=useState<ReviveKind|''>(report?.reviveKind||'')
  const [blocked,setBlocked]=useState('')
  const [busy,setBusy]=useState(false)
  const [dirty,setDirty]=useState(false)
  const [ack,setAck]=useState(false)
  const [allowSimilar,setAllowSimilar]=useState(false)
  const [items,setItems]=useState(()=>report?.drops.map(row=>({name:row.name,count:display(row.count),gold:display(row.gold)}))??[])
  const {errors,fields,net}=reviewFields(draft)
  const source:Session['source']=!report?'manual':confidence!==undefined?'ocr':'extrato'
  const sourceLabel={manual:'Entrada manual',ocr:'Imagem local',extrato:'Texto do Analisador',legado:'Diário antigo',exemplo:'Exemplo'}[source]
  const prior=profile.sessions.find(s=>similarSession({date,route,start:fields.start??undefined,end:fields.end??undefined,minutes:fields.minutes??undefined},s))
  const repeated=!!digest&&profile.sessions.some(s=>s.sourceKey===digest)
  const mixed=kind==='misto'
  const offBand=kind && !mixed && fields.level!==null && (fields.level>250?'Hyper Revive':fields.level>150?'Super Revive':'Revive')!==kind
  const checkBalance=net!==null&&fields.balance!==null&&errors.balance===undefined
  const countErrors=Object.keys(errors).length

  async function save(e:FormEvent){
    e.preventDefault()
    setDirty(true)
    setBlocked('')
    if(!route.trim()||!date||countErrors){setBlocked('Confira os campos obrigatórios e os valores destacados.');return}
    if(report&&!ack){setBlocked('Revise os campos lidos e confirme a conferência.');return}
    if(repeated){setBlocked('Este extrato já foi salvo neste perfil. Confira o histórico antes de corrigir.');return}
    if(prior&&!allowSimilar){setBlocked('Há um registro semelhante. Confira se representam a mesma sessão.');return}
    setBusy(true)
    try{
      const drops=items.map((row,index)=>{
        const count=amount(row.count),gold=amount(row.gold)
        if(!row.name.trim() || count===null || !Number.isSafeInteger(count)||count<=0|| (row.gold.trim()!=='' && (gold===null||gold<0)))
          throw Error('Corrija ou retire o item '+(index+1)+' na seção de loot.')
        return {name:row.name.trim(),count,gold}
      })
      const record:Partial<Session>={
        ...patchForSession(draft,drops,report?.minutes),source,
        route:route.trim(),date:new Date(date).toISOString(),pokemon:pokemon.trim(),note:note.trim(),
        bonuses:bonuses.trim(),mode:mixed||offBand?'misto':mode,cumulative,verified:false,reviveKind:kind||undefined
      }
      record.sourceKey=digest||'manual-'+await sourceKey(JSON.stringify(record))
      if(profile.sessions.some(row=>row.sourceKey===record.sourceKey)){notify('Essa sessão já está salva no perfil.');return}
      saveSessions([newSession(profile,record)])
      done()
    }catch(err){setBlocked(err instanceof Error?err.message:'Falha ao salvar. Confira a sessão.')}
    finally{setBusy(false)}
  }

  function inputs(from:number,to:number){
    return <div className="fields">{metrics.slice(from,to).map(([name,text])=>{
      const err=errors[name]
      const required=checked.includes(name)
      const active=!!err&&(dirty||draft[name]!=='')
      return <label key={name}>{text}{required?' *':''}
        <input type="text" autoComplete="off" inputMode="decimal"
          aria-required={required} aria-invalid={active} value={draft[name]}
          placeholder={required?'Obrigatório':'Sem leitura'}
          onChange={e=>{setDraft({...draft,[name]:e.target.value});setAllowSimilar(false)}}/>
        {active&&<small className="imp-error">{err}</small>}
      </label>
    })}</div>
  }

  return <form onSubmit={save} className="stack imp-review">
    <div className="card stack">
      <div className="between"><h2>{report?'Revisar sessão':'Nova sessão'}</h2><span className="pill">{sourceLabel} · {profile.name}</span></div>
      {report&&<div className="imp-note">
        {confidence!==undefined&&<p>Confiança global do OCR · {Math.round(confidence)}%. Confira unidades e separadores.</p>}
        <p>Data, rota e nível sugeridos pelo perfil e pelo relógio local. Confirme o início da caça e os contadores do trecho.</p>
        {report.issues.length>0&&<ul>{report.issues.map(issue=><li key={issue}>{issue}</li>)}</ul>}
      </div>}
      <div className="fields">
        <label>Início local *<input type="datetime-local" value={date} onChange={e=>setDate(e.target.value)} required/></label>
        <label>Rota *<input value={route} onChange={e=>setRoute(e.target.value)} placeholder="Nome da rota" maxLength={120} required/></label>
        <label>Pokémon em campo<input value={pokemon} onChange={e=>setPokemon(e.target.value)} maxLength={80} placeholder="Ex. Gengar 2/5"/></label>
        <label>Modo<select value={mode} onChange={e=>setMode(e.target.value as Session['mode'])}>
          <option value="desconhecido">Sem informação</option><option value="online">Online</option><option value="offline">Offline</option><option value="misto">Misto</option>
        </select></label>
      </div>
      {inputs(0,8)}
      <div className="fields">
        <label>Bônus ativos<input value={bonuses} maxLength={160} onChange={e=>setBonuses(e.target.value)} placeholder="Ex. VIP, loot em dobro"/></label>
        <label>Observação<input value={note} maxLength={300} onChange={e=>setNote(e.target.value)} placeholder="Opcional"/></label>
      </div>
      <label className="imp-check"><input type="checkbox" checked={cumulative} onChange={e=>setCumulative(e.target.checked)}/>Leitura acumulada da mesma caça</label>
      <small>Use o mesmo início nas leituras acumuladas e calcule o trecho depois em Rotas. Deixe dados desconhecidos em branco. Use zero apenas quando confirmado.</small>
    </div>
    <div className="card stack">
      <div className="between"><h3>Resultado do Analisador</h3>
        {checkBalance&&<span className="pill"><Check size={13}/>Saldo conferido</span>}
      </div>
      <small>Valores totais do trecho, exceto nos campos por hora. Informe as despesas como valores positivos.</small>
      {inputs(8,17)}
      {net!==null&&<p className="imp-note">Saldo calculado · <b>{display(net)} gold</b> após cura e captura. O valor exibido por hora pode variar com o arredondamento do relógio.</p>}
      <h3>Suprimentos consumidos</h3>
      {inputs(17,21)}
      <label>Tipo de Revive<select value={kind} onChange={e=>setKind(e.target.value as ReviveKind|'')}>
        <option value="">Sem leitura</option>
        <option>Revive</option><option>Super Revive</option><option>Hyper Revive</option>
        <option value="misto">Duas ou mais faixas</option>
      </select></label>
      {(mixed||offBand)&&<p className="imp-alert">A leitura cruza faixas ou usa Revive incompatível. O trecho ficará como misto.</p>}
    </div>
    <div className="card stack">
      <div className="between">
        <h3>Loot observado · {items.length}</h3>
        <button type="button" onClick={()=>setItems([...items,{name:'',count:'1',gold:''}])}><Plus size={16}/>Incluir item</button>
      </div>
      {!items.length&&<small>Registre itens opcionais para a conferência de estoque. O total de loot já inclui o valor de venda.</small>}
      {!!items.length&&<div className="imp-grid">
        <small>Item</small><small>Qtd.</small><small>Gold do lote</small><span/>
        {items.map((row,i)=><div className="imp-gridrow" key={i}>
          {(['name','count','gold'] as const).map(k=><input key={k} aria-label={['Item','Quantidade','Gold do lote'][['name','count','gold'].indexOf(k)]+' '+(i+1)}
            value={row[k]} autoComplete="off" maxLength={k==='name'?80:20}
            inputMode={k==='name'?'text':'decimal'} onChange={e=>setItems(items.map((r,j)=>j===i?{...r,[k]:e.target.value}:r))}/>)}
          <button type="button" aria-label={'Remover item '+(i+1)} onClick={()=>setItems(items.filter((_,j)=>j!==i))}><Trash2 size={15}/></button>
        </div>)}
      </div>}
      {items.some((r,i)=>items.slice(0,i).some(q=>fold(q.name)===fold(r.name)))&&<small>Há nomes repetidos. Confira se são quantidades distintas.</small>}
      {repeated&&<p className="imp-alert">Este extrato já foi salvo. A reimportação está bloqueada para não duplicar a sessão.</p>}
      {!repeated&&prior&&<label className="imp-check imp-alert"><input type="checkbox" checked={allowSimilar} onChange={e=>setAllowSimilar(e.target.checked)}/>Já existe uma sessão parecida neste dia. Confirmo que é outra caça.</label>}
      {report&&<label className="imp-check"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>Conferi os valores antes de salvar.</label>}
      {blocked&&<p className="imp-error row" role="alert"><AlertCircle size={15}/>{blocked}</p>}
      <div className="row"><button className="primary" disabled={busy||repeated} type="submit">Salvar sessão <ChevronRight size={16}/></button>
        <button type="button" onClick={done}>Cancelar revisão</button></div>
    </div>
  </form>
}
