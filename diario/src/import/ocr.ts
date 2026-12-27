import type { Worker as TextWorker } from 'tesseract.js'

export const REVIEW_MS = 15 * 60 * 1000
export type Region = { x:number; y:number; w:number; h:number }
export const whole: Region = {x:0,y:0,w:1,h:1}

export function expired(deadline:number|null, now:number) {
  return deadline!==null && now>=deadline
}

export function clearPixels(canvas:HTMLCanvasElement|null){
  if(canvas){
    canvas.width=0
    canvas.height=0
  }
}

export function cropRegion(x1:number,y1:number,x2:number,y2:number):Region{
  const clip=(n:number)=>Math.max(0,Math.min(n,1))
  const x=clip(Math.min(x1,x2)),y=clip(Math.min(y1,y2))
  return {x,y,w:clip(Math.max(x1,x2))-x,h:clip(Math.max(y1,y2))-y}
}

function prepare(bitmap:ImageBitmap,box:Region){
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx)throw Error('Não foi possível preparar o recorte.')
  const sw=bitmap.width*box.w,sh=bitmap.height*box.h
  if(sw<40||sh<24)throw Error('A área escolhida é muito pequena.')
  const scale=Math.min(2.5,3000/Math.max(sw,sh),Math.sqrt(6_000_000/(sw*sh)))
  canvas.width=Math.round(sw*scale)
  canvas.height=Math.round(sh*scale)
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(bitmap,bitmap.width*box.x,bitmap.height*box.y,sw,sh,0,0,canvas.width,canvas.height)
  const image=ctx.getImageData(0,0,canvas.width,canvas.height)
  const pixels=image.data
  let total=0
  for(let i=0;i<pixels.length;i+=4){
    pixels[i]=pixels[i]*.299+pixels[i+1]*.587+pixels[i+2]*.114
    total+=pixels[i]
  }
  const negative=total*4/pixels.length<120
  for(let i=0;i<pixels.length;i+=4){
    const gray=negative?255-pixels[i]:pixels[i]
    pixels[i]=pixels[i+1]=pixels[i+2]=(gray-128)*1.35+128
  }
  ctx.putImageData(image,0,0)
  return canvas
}

/** Each run owns one worker. No OCR inputs or model caches are persisted. */
export async function recognize(bitmap:ImageBitmap,box:Region,signal:AbortSignal,status:(value:string)=>void){
  signal.throwIfAborted()
  const {default:tess}=await import('tesseract.js')
  signal.throwIfAborted()
  let worker:TextWorker|undefined
  const canvas=prepare(bitmap,box)
  const here=new URL('./ocr/',document.baseURI)
  const opts={
    workerPath:new URL('worker.min.js',here).href,
    langPath:here.href,corePath:here.href,
    cacheMethod:'none',gzip:false,workerBlobURL:false,
    errorHandler:()=>{ /* Present a user-facing error without leaking report content. */ },
    logger:({status:phase,progress}:{status:string;progress:number})=>{
      if(signal.aborted)return
      status(phase==='recognizing text'?'Lendo texto · '+Math.round(progress*100)+'%':'Preparando leitor local…')
    }
  }
  const dispose=()=>{
    clearPixels(canvas)
    if(worker){void worker.terminate();worker=undefined}
  }
  signal.addEventListener('abort',dispose,{once:true})
  try{
    worker=await tess.createWorker('por',tess.OEM.LSTM_ONLY,opts)
    signal.throwIfAborted()
    await worker.setParameters({tessedit_pageseg_mode:tess.PSM.SINGLE_BLOCK,user_defined_dpi:'300',preserve_interword_spaces:'1'})
    signal.throwIfAborted()
    const {data}=await worker.recognize(canvas)
    signal.throwIfAborted()
    return {text:data.text.trim(),confidence:data.confidence}
  }finally{
    signal.removeEventListener('abort',dispose)
    dispose()
  }
}
