import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { Crop, ImagePlus, RotateCcw, ScanText, X } from 'lucide-react'
import { clearPixels, cropRegion, expired, recognize, REVIEW_MS, whole } from './ocr'

interface Props {
  onText:(text:string,confidence:number)=>void
  onReset:()=>void
}

export default function ImagePanel({onText,onReset}:Props) {
  const canvas=useRef<HTMLCanvasElement>(null)
  const image=useRef<ImageBitmap|null>(null)
  const input=useRef<HTMLInputElement>(null)
  const current=useRef<AbortController|null>(null)
  const version=useRef(0)
  const dropAt=useRef<number|null>(null)
  const firstTry=useRef(false)
  const start=useRef<{x:number;y:number}|null>(null)
  const [box,setBox]=useState(whole)
  const [ready,setReady]=useState(false)
  const [working,setWorking]=useState(false)
  const [message,setMessage]=useState('')
  const [remaining,setRemaining]=useState(0)
  const dispose=useCallback(()=>{
    version.current++
    current.current?.abort()
    current.current=null
    image.current?.close()
    image.current=null
    clearPixels(canvas.current)
    dropAt.current=null
    firstTry.current=false
    start.current=null
  },[])
  const clear=useCallback((hint='')=>{
    dispose()
    setReady(false)
    setWorking(false)
    setMessage(hint)
    setBox(whole)
    setRemaining(0)
  },[dispose])
  const checkTime=useCallback(()=>{
    const deadline=dropAt.current
    if(deadline===null)return
    if(expired(deadline,Date.now())){
      clear('Prazo encerrado. Imagem descartada. Você pode corrigir a leitura ou importar uma nova imagem.')
      return
    }
    setRemaining(Math.ceil((deadline-Date.now())/1000))
  },[clear])

  async function load(file:File){
    clear()
    onReset()
    const token=version.current
    if(!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size>15*1024*1024){
      setMessage('Escolha PNG, JPEG ou WebP até 15 MB.');return
    }
    setMessage('Abrindo imagem…')
    try{
      const bmp=await createImageBitmap(file)
      if(version.current!==token){bmp.close();return}
      if(bmp.width*bmp.height>25_000_000){bmp.close();throw Error()}
      image.current=bmp
      const element=canvas.current
      if(!element)throw Error()
      const factor=Math.min(1,1400/Math.max(bmp.width,bmp.height))
      element.width=Math.round(bmp.width*factor)
      element.height=Math.round(bmp.height*factor)
      const ctx=element.getContext('2d')
      if(!ctx)throw Error()
      ctx.drawImage(bmp,0,0,element.width,element.height)
      dropAt.current=Date.now()+REVIEW_MS
      setReady(true)
      setMessage('')
      checkTime()
    }catch{
      if(version.current===token)clear('A imagem não abriu. Recorte para até 25 megapixels ou tente outro arquivo.')
    }
  }
  const loadRef=useRef(load)
  useEffect(()=>{loadRef.current=load})
  useEffect(()=>{
    const element=canvas.current
    const paste=(e:ClipboardEvent)=>{
      const file=e.clipboardData?.files.item(0)
      if(file?.type.startsWith('image/')){e.preventDefault();void loadRef.current(file)}
    }
    const refresh=()=>{
      if(element)element.style.visibility='hidden'
      checkTime()
      if(element&&!document.hidden)element.style.visibility='visible'
    }
    const handle=window.setInterval(checkTime,1000)
    window.addEventListener('paste',paste)
    window.addEventListener('pagehide',dispose)
    window.addEventListener('focus',refresh)
    window.addEventListener('pageshow',refresh)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{
      window.clearInterval(handle)
      window.removeEventListener('paste',paste)
      window.removeEventListener('pagehide',dispose)
      window.removeEventListener('focus',refresh)
      window.removeEventListener('pageshow',refresh)
      document.removeEventListener('visibilitychange',refresh)
      dispose()
      clearPixels(element)
    }
  },[checkTime,dispose])

  async function scan(){
    if(!image.current || working)return
    if(expired(dropAt.current,Date.now())){checkTime();return}
    const job=new AbortController()
    const token=version.current
    current.current=job
    setWorking(true)
    setMessage('Preparando leitor local…')
    const timeout=window.setTimeout(()=>job.abort(),90_000)
    const cancelled=new Promise<never>((_,reject)=>job.signal.addEventListener('abort',()=>reject(Error('Cancelado')),{once:true}))
    try{
      const result=await Promise.race([recognize(image.current,box,job.signal,setMessage),cancelled])
      if(version.current!==token)return
      if(!result.text)throw Error()
      onText(result.text,result.confidence)
      setMessage('Texto extraído. Confira os campos abaixo antes de salvar.')
    }catch{
      if(version.current===token)setMessage('Leitura interrompida ou sem texto. Ajuste o recorte ou digite no campo abaixo.')
    }finally{
      window.clearTimeout(timeout)
      if(version.current===token){
        current.current=null
        setWorking(false)
        if(!firstTry.current){
          firstTry.current=true
          dropAt.current=Date.now()+REVIEW_MS
        }
        checkTime()
      }
    }
  }
  function pos(e:PointerEvent<HTMLDivElement>){
    const rect=e.currentTarget.getBoundingClientRect()
    return {x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height}
  }
  function move(e:PointerEvent<HTMLDivElement>,end=false){
    if(!start.current||working)return
    const p=pos(e)
    const crop=cropRegion(start.current.x,start.current.y,p.x,p.y)
    setBox(end&&(crop.w<.01||crop.h<.01)?whole:crop)
    if(end)start.current=null
  }
  return <div className="imp-image">
    <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={ev=>{
      const file=ev.target.files?.item(0)
      ev.target.value=''
      if(file)void load(file)
    }}/>
    {!ready&&<button type="button" className="imp-drop" onClick={()=>input.current?.click()}
      onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const f=e.dataTransfer.files.item(0);if(f)void load(f)}}>
      <ImagePlus size={26}/><strong>Escolher imagem</strong>
      <span>Arraste ou use Ctrl+V · PNG, JPEG e WebP até 15 MB</span>
    </button>}
    <div className="imp-preview" hidden={!ready}>
      <div className="imp-clip" onPointerDown={e=>{
        if(working||!ready)return
        start.current=pos(e);e.currentTarget.setPointerCapture(e.pointerId)
      }} onPointerMove={e=>move(e)} onPointerUp={e=>move(e,true)} onPointerCancel={()=>{start.current=null;setBox(whole)}}>
        <canvas ref={canvas} aria-label="Prévia temporária do print"/>
        <div className="imp-crop" style={{top:box.y*100+'%',left:box.x*100+'%',width:box.w*100+'%',height:box.h*100+'%'}}/>
      </div>
    </div>
    {ready&&<>
      <div className="between">
        <span className="row muted"><Crop size={15}/> Arraste para selecionar só o extrato.</span>
        <small>Descartar em {Math.floor(remaining/60)}min {String(remaining%60).padStart(2,'0')}s</small>
      </div>
      <div className="row">
        <button type="button" className="primary" onClick={scan} disabled={working}><ScanText size={16}/>Ler imagem</button>
        <button type="button" disabled={working} onClick={()=>setBox(whole)}><RotateCcw size={15}/>Área completa</button>
        {working&&<button type="button" onClick={()=>current.current?.abort()}>Interromper</button>}
        <button type="button" onClick={()=>clear()}><X size={16}/>Descartar imagem</button>
      </div>
    </>}
    {message&&<small role="status">{message}</small>}
    <small>Leitura local. A cópia sai da memória em até 15 min após a primeira leitura ou ao encerrar a revisão. O original permanece no seu computador.</small>
  </div>
}
