import { useEffect, useRef, useState } from 'react'
import { ArrowRight, FileJson, Image, PencilLine, ScanText, Text, X } from 'lucide-react'
import type { ViewProps } from '../model'
import ImagePanel from './ImagePanel'
import LegacyPanel from './LegacyPanel'
import SessionReview from './SessionReview'
import { fold, identify, parseReport } from './parse'
import type { Origin } from './parse'
import { sourceKey } from './legacy'
import './import.css'

const pages=[
  ['text','Colar texto',Text],
  ['image','Ler print',Image],
  ['manual','Preencher',PencilLine],
  ['legacy','Diário antigo',FileJson],
] as const
const names:Record<Origin,string>={
  session:'Sessão de caça',missions:'Missões',shiny:'Shiny · Legacy Log',wealth:'Patrimônio e cotações',stock:'Mochila e estoque'
}
const sample=['SESSÃO 00:05:00','PRÓXIMO NÍVEL 00:04:55','XP TOTAL 623k XP/H 7,4M',
  'XP/h 7.475.615','Loot/h $412.134','Cura e revive/h -$69.557','Saldo da caçada/h $304.800',
  'Pokémon derrotados 36','Pokémon capturados 0','XP ganha 623.348',
  'Loot recolhido $34.365','Cura e revive -$5.800','Investido em captura -$3.150','Saldo da caçada $25.415',
  'Hiper Poção x60 -$3.300','Revive x10 -$2.500','Ultra Ball x35 -$3.150','Legacy Ball x1 $0',
  'Loot recolhido $34.365 ▾','Mind Crystal x105 $26.250','Heart Stone x2 $5.000','Future Orb x76 $1.178',
  'Rubber Ball x1.150 $575','Enchanted Gem x1.050 $525','Comb x5 $500','Cure Flower x2 $300','Water Gem x75 $37',
].join('\n')
type Tab=typeof pages[number][0]

export default function ImportView(props:ViewProps){
  const [tab,setTab]=useState<Tab>('text')
  const [draft,setDraft]=useState<null|{report:ReturnType<typeof parseReport>;key:string}>(null)
  const [text,setText]=useState('')
  const [kind,setKind]=useState<Origin>('session')
  const [confidence,setConfidence]=useState<number>()
  const [sampleUsed,setSampleUsed]=useState(false)
  const [nonce,setNonce]=useState(0)
  const [busy,setBusy]=useState(false)
  const review=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(draft)review.current?.scrollIntoView({block:'start'})
  },[draft])

  function setSource(value:string,ocr?:number){
    setText(value);setKind(identify(value));setConfidence(ocr);setDraft(null);setSampleUsed(false)
  }
  function reset(next:Tab='text'){
    setNonce(n=>n+1)
    setSource('')
    setTab(next)
  }
  async function extract(){
    const raw=text.trim()
    if(!raw||raw.length>100000){props.notify('Use uma leitura de até 100.000 caracteres.');return}
    if(kind!=='session'){
      reset()
      props.forward(kind,raw)
      return
    }
    setBusy(true)
    try{
      const key=await sourceKey(fold(raw))
      setDraft({report:parseReport(raw),key:'extrato-'+key})
    }catch{props.notify('Não foi possível ler o extrato. Tente novamente ou preencha os campos.')}
    finally{setBusy(false)}
  }
  const example=sampleUsed||text===sample
  return <div className="stack imp-wrap" key={nonce}>
    <div className="imp-nav" role="group" aria-label="Origem dos dados">
      {pages.map(([type,title,Icon])=><button type="button" aria-pressed={tab===type} key={type} onClick={()=>{if(type!==tab)reset(type)}}>
        <Icon size={16}/>{title}</button>)}
    </div>
    {tab==='legacy'&&<div className="card"><LegacyPanel {...props}/></div>}
    {tab==='manual'&&<SessionReview {...props} done={()=>reset()}/>}
    {(tab==='text'||tab==='image')&&<>
      <div className="card stack">
        <div className="between">
          <h2>{tab==='image'?'Reconhecer imagem':'Extrair informações'}</h2>
          <span className="pill">{props.profile.name}</span>
        </div>
        {tab==='image'&&<ImagePanel onReset={()=>setSource('')} onText={setSource}/>}
        <div>
          <div className="between">
            <label htmlFor="imp-source">{tab==='image'?'Texto para revisão':'Texto do jogo'}</label>
            {tab==='text'&&!text&&<button type="button" className="imp-flat" onClick={()=>{setSource(sample);setSampleUsed(true)}}>Usar exemplo de Gardevoir</button>}
          </div>
          <textarea id="imp-source" autoComplete="off" spellCheck={false} rows={tab==='image'?4:7} value={text} maxLength={100000}
            onChange={e=>setSource(e.target.value,confidence)}
            placeholder={tab==='image'?'Após a leitura, confira e corrija aqui…':'Cole o extrato completo do Analisador, uma missão, o Legacy Log, a mochila ou uma cotação…'}/>
          <small>Para uma sessão, expanda cura, captura e loot no Analisador. O texto bruto fica só nesta tela.</small>
        </div>
        {example&&<p className="imp-alert">Exemplo histórico para teste. Cancele após revisar para não adicionar estes valores ao seu histórico.</p>}
        {confidence!==undefined&&confidence<75&&<p className="imp-alert">A leitura tem baixa confiança. Amplie a área do texto ou corrija os valores manualmente.</p>}
        <div className="imp-route">
          <label>Revisar em<select value={kind} onChange={e=>{setKind(e.target.value as Origin);setDraft(null)}}>
            {Object.entries(names).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select></label>
          <div className="row">
            <button type="button" className="primary" disabled={!text.trim()||busy||!!draft} onClick={extract}>
              {kind==='session'?<><ScanText size={16}/>{draft?'Valores extraídos':'Extrair e revisar'}</>:<>Revisar em {names[kind]}<ArrowRight size={16}/></>}
            </button>
            {(text||tab==='image')&&<button type="button" onClick={()=>reset(tab)}><X size={16}/>Limpar</button>}
          </div>
        </div>
      </div>
      {draft&&<div ref={review} style={{scrollMarginTop:95}}><SessionReview key={draft.key} {...props} digest={draft.key} report={draft.report} confidence={confidence} done={()=>reset(tab)}/></div>}
    </>}
  </div>
}
