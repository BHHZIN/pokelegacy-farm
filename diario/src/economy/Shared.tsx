import { type ReactNode } from 'react'
import { type LucideIcon } from 'lucide-react'
import type { Economy } from './types'
import './economy.css'
export const fmt = (n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:2})
export const signed = (n:number)=> (n>0?'+':'')+fmt(n)
export const asDate=(s:string)=>s.slice(0,10).split('-').reverse().join('/')
export const integer=(v:string)=>v.trim()?Number(v):Number.NaN
export function Stat({icon:Icon,label,value,hint,emph}: {icon:LucideIcon;label:string;value:ReactNode;hint:ReactNode;emph?:boolean}){
  return <div className={'econ-kpi'+(emph?' emph':'')}><span className="row"><Icon size={17}/>{label}</span><strong>{value}</strong><small>{hint}</small></div>
}
export function Tabs<T extends string>({labels,selected,change}:{labels:readonly T[],selected:T,change:(tab:T)=>void}){
  return <div className="econ-tabs">{labels.map(x=><button type="button" key={x} aria-pressed={x===selected} onClick={()=>change(x)}>{x}</button>)}</div>
}
export function ItemList({e}:{e:Economy}) {
 return <datalist id="econ-list">{e.assets.filter(a=>!a.bound).map(a=><option key={a.name} value={a.name}/>)}</datalist>
}
export function Hint({children,tone=''}:{children:ReactNode;tone?:''|'bad'|'warn'}){
 return <div className={'econ-hint '+tone} role={tone==='bad'?'alert':'status'}>{children}</div>
}
