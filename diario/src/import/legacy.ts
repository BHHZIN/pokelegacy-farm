import type { Session } from '../model'
import { fold } from './parse'

export interface ImportRow {
  index:number
  account:string
  session:Partial<Session>
}
export interface LegacyPreview {
  rows:ImportRow[]
  problems:string[]
  profiles:string[]
}

export function localDate(raw: string): string {
  const d = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!d) throw Error('data inválida, use dia/mês/ano')
  const iso = [d[3],d[2].padStart(2,'0'),d[1].padStart(2,'0')].join('-')
  if (!Number.isFinite(Date.parse(iso)) || new Date(iso).toISOString().slice(0,10)!==iso) throw Error('dia, mês ou ano inválido')
  return iso
}

function validated(raw:unknown,index:number): ImportRow {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('registro inválido')
  const entry=raw as Record<string,unknown>
  function str(key:string,maxLength=120,optional=false) {
    const value=entry[key]
    if (optional && value==null) return ''
    if(typeof value!=='string' || value.length>maxLength || (!optional && !value.trim())) throw Error('campo de texto inválido ('+key+')')
    return value.trim()
  }
  function numeric(key:string, negative=false, decimal=false){
    const val=entry[key]
    if(typeof val!=='number'|| !Number.isFinite(val) || Math.abs(val)>Number.MAX_SAFE_INTEGER || (!decimal&&!Number.isInteger(val)) || (!negative&&val<0)) throw Error('campo numérico inválido ('+key+')')
    return val
  }
  const account=str('account'), date=localDate(str('date'))
  const start=numeric('start'), end=numeric('end'), minutes=numeric('minutes',false,true)
  if(minutes<=0 || end<start)throw Error('duração ou contadores incompatíveis')
  const target=entry.target==null?null:numeric('target')
  const seen=entry.seen==null?null:numeric('seen')
  if(target!==null && target>end-start)throw Error('abates do alvo maiores que os abates totais')
  return {index,account,session:{
    date, route:str('route'), note:str('note',300,true), minutes, start, end, target, seen,
    gold:numeric('gold',true,true), lc:numeric('lc'), spent:numeric('spent'), source:'legado',
    mode:'desconhecido', verified:false, level:null, xp:null, bonuses:'', cumulative:false,
  }}
}

export function parseLegacy(raw:string):LegacyPreview {
  let data:unknown
  try{data=JSON.parse(raw.replace(/^\ufeff/,''))}
  catch{throw Error('JSON inválido. Escolha o arquivo cacas.json exportado pelo diário antigo.')}
  if(!Array.isArray(data))throw Error('O diário antigo contém uma lista de sessões em cacas.json.')
  if(!data.length || data.length>10000)throw Error('Importe entre 1 e 10.000 sessões por arquivo.')
  const rows:ImportRow[]=[], problems:string[]=[]
  data.forEach((row,index)=>{
    try{rows.push(validated(row,index+1))}
    catch(error){problems.push('Linha '+(index+1)+' · '+(error instanceof Error?error.message:'registro inválido'))}
  })
  return {rows,problems,profiles:Array.from(new Set(rows.map(r=>r.account)))}
}

/** Distinguishes identical legacy lines in one file without storing the imported text. */
export async function sourceKey(input:string){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input))
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
}

export async function legacyKeys(rows:ImportRow[]){
  const counts=new Map<string,number>()
  const inputs=rows.map(({account,session})=>{
    const raw=JSON.stringify([account,session])
    const count=counts.get(raw)??0
    counts.set(raw,count+1)
    return {raw,count}
  })
  return Promise.all(inputs.map(async ({raw,count})=>'v1-'+await sourceKey(raw)+'-'+count))
}

export function similarSession(a:Partial<Session>,b:Partial<Session>){
  return a.date?.slice(0,10)===b.date?.slice(0,10) && fold(a.route||'')===fold(b.route||'') &&
    a.start===b.start && a.end===b.end && Math.round((a.minutes||0)*60)===Math.round((b.minutes||0)*60)
}
