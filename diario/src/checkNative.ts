import {invoke} from '@tauri-apps/api/core'
import {save,load,initial} from './data'
import {whole,recognize} from './import/ocr'
export async function checkNative(){
 let code=1
 try{
  const d=initial()
  await save(d,0)
  const copy=await load()
  if(copy.revision!==1||copy.data?.active!==d.active)throw Error('SQLite')
  code=2
  const canvas=document.createElement('canvas')
  canvas.width=720;canvas.height=150
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#fff';ctx.fillRect(0,0,720,150);ctx.fillStyle='#000';ctx.font='36px Arial'
  ctx.fillText('Ultra Ball x14',25,70)
  const bitmap=await createImageBitmap(canvas)
  try{
   const result=await recognize(bitmap,whole,AbortSignal.timeout(20000),()=>{})
   code=result.text.includes('Ultra')?0:3
  }finally{bitmap.close()}
 }catch{ /* O código de saída indica a etapa que falhou. */ }
 await invoke('check_done',{code})
}
