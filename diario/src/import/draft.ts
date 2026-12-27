import type { Session } from '../model'
import { amount, parseReport } from './parse'
import type { Drop } from './parse'

export const metrics=[
  ['minutes','Tempo caçando (min)'],
  ['pause','Pausas (min)'],
  ['start','Abates iniciais'],
  ['end','Abates finais'],
  ['target','Abates do alvo'],
  ['caught','Capturas'],
  ['seen','Shinies vistos'],
  ['level','Nível'],
  ['xp','XP ganha'],
  ['xpRate','XP/h exibida'],
  ['loot','Loot (gold)'],
  ['care','Cura e revive (gold)'],
  ['capture','Investido em bolas (gold)'],
  ['balance','Saldo da sessão (gold)'],
  ['gold','Saldo exibido (gold/h)'],
  ['lc','LC recebidas líquidas'],
  ['spent','LC gastas'],
  ['ultra','Ultra Balls usadas'],
  ['legacy','Legacy Balls usadas'],
  ['hyper','Hiper Poções usadas'],
  ['revive','Revives usados'],
] as const
export type Metric=typeof metrics[number][0]
export type Draft=Record<Metric,string>
export const display=(value:number|null|undefined)=>value==null?'':value.toLocaleString('pt-BR',{useGrouping:true,maximumFractionDigits:3})

export function buildDraft(level:number,report?:ReturnType<typeof parseReport>):Draft {
  const initial={pause:0,start:0,level,...report,end:report?.kills}
  return Object.fromEntries(metrics.map(([key])=>[key,display(initial[key as keyof typeof initial] as number|null)])) as Draft
}

export function reviewFields(draft:Draft){
  const fields=Object.fromEntries(metrics.map(([name])=>[name,amount(draft[name])])) as Record<Metric,number|null>
  const errors:Partial<Record<Metric,string>>={}
  for(const [key] of metrics){
    const n=fields[key]
    if(n===null){
      if(draft[key].trim())errors[key]='Use números em formato brasileiro.'
      else if(key==='minutes'||key==='pause'||key==='start'||key==='end')errors[key]='Campo necessário.'
      continue
    }
    if(key!=='gold'&&key!=='balance'&&n<0)errors[key]='Use um valor positivo.'
    if(!['minutes','pause','gold','xpRate'].includes(key)&&!Number.isSafeInteger(n))errors[key]='Use um número inteiro.'
    if((key==='minutes'||key==='level')&&n<=0)errors[key]='Informe um valor maior que zero.'
  }
  if(fields.start!==null && fields.end!==null){
    const delta=fields.end-fields.start
    if(delta<0)errors.end='Menor que os abates iniciais.'
    else for(const key of ['caught','target','seen'] as const){
      if(fields[key]!==null&&fields[key]>delta)errors[key]='Acima do total de abates.'
    }
  }
  const {loot,care,capture,balance}=fields
  const net=loot!==null&&care!==null&&capture!==null?loot-care-capture:null
  if(net!==null && balance!==null && Math.abs(net-balance)>1) errors.balance='A soma dá '+display(net)+' gold. Confira os totais ou deixe o campo incerto em branco.'
  return {errors,fields,net}
}

export function patchForSession(draft:Draft,drops:Drop[],exactMinutes?:number|null):Partial<Session> {
  const {errors,fields,net}=reviewFields(draft)
  if(Object.keys(errors).length)throw Error('Corrija os campos destacados antes de salvar.')
  const minutes=exactMinutes!=null&&display(exactMinutes)===draft.minutes?exactMinutes:fields.minutes!
  const balance=fields.balance??net
  return {
    ...fields,start:fields.start!,end:fields.end!,minutes,pause:fields.pause!,balance,
    gold:fields.gold??(balance===null?null:balance*60/minutes),
    items:drops.map(({name,count})=>({name:name.trim(),qty:count})),
    drops:drops.map(d=>({...d,name:d.name.trim()})),
  }
}
