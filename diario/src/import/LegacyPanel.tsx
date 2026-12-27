import { useState } from 'react'
import { ArchiveRestore, FileJson, X } from 'lucide-react'
import { newSession } from '../model'
import type { ViewProps } from '../model'
import type { LegacyPreview, ImportRow } from './legacy'
import { parseLegacy, similarSession, legacyKeys } from './legacy'
import { display } from './draft'

interface Line extends ImportRow{
  key:string
  duplicate:boolean
  ambiguous:boolean
}
type Preview=Omit<LegacyPreview,'rows'>&{rows:Line[]}

export default function LegacyPanel({profile,saveSessions,notify}:ViewProps){
  const [data,setData]=useState<Preview|null>(null)
  const [account,setAccount]=useState('')
  const [err,setErr]=useState('')
  const [busy,setBusy]=useState(false)
  const [active,setActive]=useState(new Set<number>())
  function select(label:string,rows=data?.rows??[]){
    setAccount(label)
    setActive(new Set(rows.filter(r=>r.account===label&&!r.ambiguous&&!r.duplicate).map(r=>r.index)))
  }
  function reset(){setData(null);setErr('');select('')}
  async function preview(file:File){
    setBusy(true)
    reset()
    try{
      if(file.size>8*1024*1024)throw Error('Arquivo muito grande. O limite é 8 MB.')
      const parsed=parseLegacy(await file.text())
      const keys=await legacyKeys(parsed.rows)
      const existing=new Set(profile.sessions.map(s=>s.sourceKey))
      const seen=new Set<string>()
      const rows=parsed.rows.map((r,i)=>{
        const key=keys[i]
        const duplicate=existing.has(key)
        const signature=JSON.stringify([r.account,r.session.date,r.session.route,r.session.start,r.session.end,r.session.minutes])
        const ambiguous=!duplicate&&(seen.has(signature)||profile.sessions.some(s=>similarSession(r.session,s)))
        seen.add(signature)
        return {...r,key,duplicate,ambiguous}
      })
      setData({...parsed,rows})
      if(parsed.profiles.length===1)select(parsed.profiles[0],rows)
    }catch(error){setErr(error instanceof Error?error.message:'Não foi possível abrir esse arquivo.')}
    finally{setBusy(false)}
  }
  const scope=data?.rows.filter(r=>r.account===account)??[]
  function save(){
    const rows=scope.filter(r=>active.has(r.index)&&!r.duplicate&&!profile.sessions.some(s=>s.sourceKey===r.key))
    if(!rows.length){notify('Não há novas sessões nessa seleção.');return}
    try{
      saveSessions(rows.map(r=>newSession(profile,{...r.session,sourceKey:r.key})))
      reset()
    }catch(error){setErr(error instanceof Error?error.message:'Erro ao salvar o histórico.')}
  }
  return <div className="stack">
    <label className="imp-file"><span className="row"><FileJson size={18}/>Histórico do diário antigo</span>
      <input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{
        const f=e.target.files?.item(0);e.target.value='';if(f)void preview(f)
      }}/>
    </label>
    <small>Selecione cacas.json. O arquivo original permanece intacto. Horário, XP e demais dados que faltarem ficam desconhecidos.</small>
    {busy&&<p role="status">Lendo histórico…</p>}
    {err&&<p role="alert" className="imp-error">{err}</p>}
    {data&&<>
      {!!data.problems.length&&<details className="imp-alert"><summary>{data.problems.length} registros inválidos ignorados</summary>
        {data.problems.slice(0,50).map(problem=><p key={problem}>{problem}</p>)}
      </details>}
      {data.rows.length>0&&<>
        <div className="fields">
          <label>Origem do arquivo<select value={account} onChange={e=>select(e.target.value)}>
            <option value="">Escolha um perfil de origem</option>
            {data.profiles.map(name=><option key={name}>{name}</option>)}
          </select></label>
          <label>Perfil de destino<input readOnly value={profile.name}/></label>
        </div>
        {account&&<>
          <div className="between"><b>{active.size} de {scope.length} selecionadas</b>
            <div className="row"><button onClick={()=>select(account)}>Só inéditas</button>
            <button onClick={()=>setActive(new Set())}>Desmarcar</button></div>
          </div>
          <div className="scroll imp-table"><table>
            <thead><tr><th>Data</th><th>Rota</th><th>Min</th><th>Gold/h</th><th>LC líquidas</th><th>Revisão</th></tr></thead>
            <tbody>{scope.map(({session:r,index,ambiguous,duplicate})=><tr key={index}>
              <td><label className="imp-check"><input type="checkbox" checked={active.has(index)} disabled={duplicate} onChange={()=>{
                const next=new Set(active);if(next.has(index))next.delete(index);else next.add(index);setActive(next)
              }}/>{r.date?.split('-').reverse().join('/')}</label></td>
              <td>{r.route}<small className="imp-sub">{r.note}</small></td>
              <td>{display(r.minutes)}</td><td>{display(r.gold)}</td><td>{display(r.lc!-r.spent!)}</td>
              <td>{duplicate?'Já importada':ambiguous?'Parecida · conferir':'Nova'}</td>
            </tr>)}</tbody>
          </table></div>
          <small>Linhas parecidas ficam desmarcadas. Se forem sessões distintas, marque cada uma. Os saldos em LC já descontam as taxas informadas.</small>
        </>}
      </>}
      <div className="row"><button className="primary" onClick={save} disabled={!active.size}><ArchiveRestore size={16}/>Importar em {profile.name}</button>
        <button onClick={reset}><X size={16}/>Cancelar</button></div>
    </>}
  </div>
}
