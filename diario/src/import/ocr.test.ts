import { it,expect } from 'vitest'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import { parseReport } from './parse'

// Synthetic, typeset receipt (no player data). Always use a local worker and model.
it('extrai um extrato sintético com o modelo de português empacotado', async()=>{
  const tess:typeof import('tesseract.js')=createRequire(import.meta.url)('tesseract.js')
  const langPath=fileURLToPath(new URL('../../public/ocr',import.meta.url))
  for(const path of ['por.traineddata','worker.min.js','tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js']){
    expect(existsSync(langPath+'/'+path),path+' ausente. Rode node scripts/ocr.mjs').toBe(true)
  }
  const worker=await tess.createWorker('por',tess.OEM.LSTM_ONLY,{langPath,cacheMethod:'none',gzip:false})
  try{
    await worker.setParameters({tessedit_pageseg_mode:tess.PSM.SINGLE_BLOCK,preserve_interword_spaces:'1',user_defined_dpi:'300'})
    const result=await worker.recognize(fileURLToPath(new URL('./extrato-sintetico.png',import.meta.url)))
    const parsed=parseReport(result.data.text)
    expect(parsed).toMatchObject({ultra:14,hyper:21,revive:3,gold:413396,balance:12022})
    expect(parsed.drops).toHaveLength(6)
  }finally{
    await worker.terminate()
  }
},30000)
