import {useState} from 'react'
import type {Diary} from './data'
import {backup,createProfile,desktop,fmt,load,validate} from './data'
import {summarize} from './economy/core'
import {Download,UserRoundPlus,Upload,Database,History} from 'lucide-react'
import type {ViewProps} from './model'
export default function Profiles({data,replace,profile:p,update,notify}:{data:Diary;replace:(d:Diary)=>void}&ViewProps){
 const [name,set]=useState(''),[edit,setEdit]=useState({name:p.name,route:p.route,species:p.species,level:p.level})
 const [copy,pending]=useState<Diary|null>(null),[state,say]=useState('')
 const [deleteIt,selectDelete]=useState(false)
 const all=data.profiles.map(x=>({...summarize(x.economy,x.level),p:x}))
 const total=(key:'gold'|'lc'|'reserve'|'total')=>all.reduce((acc,x)=>acc+x[key],0)
 const validName=(s:string,id='')=>s.trim()&&!data.profiles.some(x=>x.id!==id&&x.name.toLowerCase()===s.trim().toLowerCase())
 async function read(file:File){
  pending(null)
  try{
   if(file.size>24*1024*1024)throw Error()
   pending(validate(JSON.parse((await file.text()).replace(/^\uFEFF/,''))))
   say('Cópia lida. Confira antes de restaurar.')
  }catch{say('Arquivo inválido. Para cacas.json, use Importar → Diário antigo.')}
 }
 return <div className="stack">
 <section className="card stack"><div className="between"><h2>Consolidado dos perfis</h2><span className="pill">{data.profiles.length} / 4</span></div>
 <div className="scroll"><table><thead><tr><th>Perfil</th><th>Gold manual</th><th>LC</th><th>Reserva</th><th>Patrimônio mínimo em gold</th></tr></thead><tbody>{all.map(x=><tr key={x.p.id}><td><button className="textLink" onClick={()=>replace({...data,active:x.p.id})}>{x.p.name}</button></td><td>{fmt(x.gold)}</td><td>{fmt(x.lc)}</td><td>{fmt(x.reserve)}</td><td>{fmt(x.total)} {x.uncertain?'· parcial':''}</td></tr>)}
 <tr><th>Total</th>{(['gold','lc','reserve','total'] as const).map(k=><th key={k}>{fmt(total(k))}</th>)}</tr></tbody></table></div>
 <small>Os perfis são históricos independentes. Os saldos não são compartilhados. O mínimo inclui apenas valores com referência disponível.</small>
 {data.profiles.length<4&&<form className="row" onSubmit={e=>{e.preventDefault();if(!validName(name))return notify('Escolha outro nome para o perfil.');const x=createProfile(name.trim());replace({...data,profiles:[...data.profiles,x],active:x.id})}}><input aria-label="Nome do novo perfil" maxLength={45} placeholder="Nome do novo perfil" required style={{maxWidth:260}} value={name} onChange={e=>set(e.target.value)}/><button><UserRoundPlus/>Novo perfil</button></form>}
 </section>
 <form className="card stack" onSubmit={e=>{e.preventDefault();if(!validName(edit.name,p.id)||!edit.route.trim()||!edit.species.trim())return notify('Confira os dados do perfil.');update({...edit,name:edit.name.trim(),route:edit.route.trim(),species:edit.species.trim()});notify('Perfil atualizado.')}}>
 <h2>Perfil atual · {p.name}</h2>
 <div className="fields">{(['name','level','route','species'] as const).map((k,i)=><label key={k}>{['Treinador','Nível','Rota atual','Alvo shiny'][i]}<input required min={1} maxLength={65} type={k==='level'?'number':'text'} value={edit[k]} onChange={e=>setEdit({...edit,[k]:k==='level'?Number(e.target.value):e.target.value})}/></label>)}</div>
 <div className="between"><button className="primary">Salvar perfil</button>{data.profiles.length>1&&<button type="button" className="danger" onClick={()=>selectDelete(!deleteIt)}>Remover perfil</button>}</div>
 {deleteIt&&<div className="inset"><p>Remover todo o histórico de {p.name} da versão atual? Salve uma cópia primeiro.</p><button type="button" onClick={()=>selectDelete(false)}>Cancelar</button> <button type="button" className="danger" onClick={()=>{const profiles=data.profiles.filter(x=>x.id!==p.id);replace({...data,profiles,active:profiles[0].id})}}>Confirmar remoção</button></div>}</form>
 <section className="card stack"><h2><Database/>Dados e recuperação</h2><p>{desktop?'SQLite neste computador · até 20 versões locais.':'Prévia no navegador · os dados desta aba são separados dos dados do aplicativo.'} A cópia contém os perfis e valores revisados, sem prints. Mantenha o arquivo em local privado.</p>
 <div className="row">
 <button onClick={async()=>{try{say('Cópia exportada • '+await backup(data))}catch(e){say(String(e))}}}><Download/>Exportar JSON</button>
 <label className="button"><Upload/>Importar cópia<input hidden type="file" accept=".json" onChange={e=>{const f=e.target.files?.[0];if(f)void read(f);e.target.value=''}}/></label>
 <button onClick={async()=>{try{const prev=await load(1);pending(prev.data);say(prev.data?'Versão anterior disponível para revisão.':'Ainda não há versão anterior.')}catch(e){say(String(e))}}}><History/>Versão anterior</button></div>
 {state&&<p className="inset">{state}</p>}
 {copy&&<div className="stack"><b>Substituir a versão atual por esta cópia?</b><p>{copy.profiles.map(x=>x.name+' · '+x.sessions.length+' sessões, '+x.missions.length+' missões').join(' / ')}</p><div className="row"><button onClick={()=>{pending(null);say('Operação cancelada.')}}>Cancelar</button><button className="primary" onClick={()=>{replace(copy);pending(null);say('');notify('Cópia selecionada para restauração.')}}>Restaurar todos os perfis</button></div></div>}
 </section></div>
}
