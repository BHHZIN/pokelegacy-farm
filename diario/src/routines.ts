import type {Profile} from './model'
import {reserve} from './economy/core'
import {collecting,recommendation} from './policy'
import {destinations,gengarPlan} from './routePlanner'

export type Recipe={name:string;item:string;qty:number;item2:string;qty2:number;fee:number;route:number;route2:number}
export const difficulties={off:'Pausada',watch:'Acompanhar',easy:'Fácil',medium:'Médio',hard:'Difícil'}
export type HuntKind='kill'|'capture'
export type HuntDifficulty=keyof typeof difficulties
export type HuntDaily=Record<HuntKind,HuntDifficulty>&{day:string}
export type Routines={
 readAt?:number
 huntDaily?:HuntDaily
 contracts?:boolean; daily?:boolean; shiny?:boolean; cash?:boolean; other?:boolean
 target?:number; recipe?:Recipe; since?:number; shinyDone?:number; cashDone?:number; otherDone?:number
}
export type DailyRow={options?:Partial<Record<'easy'|'medium'|'hard',{amount:number;locked:boolean}>>;difficulty?:string;claimed?:boolean;locations?:string[];kind?:HuntKind|'pass';title:string;done:boolean;mask:number;progress:string}
export type Report={
 receipt?:{at:number;id:string;tasks:boolean;travel:boolean}|null
 daily?:{at:number;rows:DailyRow[]}|null
 huntDaily?:{at:number;rows:DailyRow[]}|null
 supplies?:{at:number;goal:string;first:number;second:number;gold:number}|null
}
export const routeId=(n:number)=>Number.isInteger(n)&&n>=0&&n<destinations.length
export const validName=(s:string)=>typeof s==='string'&&/^[\p{L}0-9 .'’♀♂:-]{1,45}$/u.test(s)&&!!s.trim()
const qty=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=1000000
export function validRecipe(r:Recipe){
 return !!r&&typeof r.name==='string'&&validName(r.name.replaceAll('/','-'))&&validName(r.item)&&qty(r.qty)&&routeId(r.route)&&routeId(r.route2)&&
 (r.item2===''&&r.qty2===0||validName(r.item2)&&qty(r.qty2)&&r.item2.trim().toLowerCase()!==r.item.trim().toLowerCase())&&Number.isSafeInteger(r.fee)&&r.fee>=0&&r.fee<=1e12
}
export function recipeKey(r:Recipe){return JSON.stringify([r.name,r.item,r.qty,r.item2,r.qty2,r.fee,r.route,r.route2])}
export function validRoutines(r:Routines){
 if(r?.huntDaily&&(!Object.hasOwn(difficulties,r.huntDaily.kill)||!Object.hasOwn(difficulties,r.huntDaily.capture)||typeof r.huntDaily.day!=='string'))return false
 return !!r&&typeof r==='object'&&!Array.isArray(r)&&['contracts','daily','shiny','cash','other'].every(k=>!(k in r)||typeof r[k as keyof Routines]==='boolean')&&
 [r.readAt,r.since,r.shinyDone,r.otherDone,r.cashDone].every(x=>x===undefined||Number.isSafeInteger(x)&&x>0)&&
 (!r.recipe||validRecipe(r.recipe))&&(!r.other||!!r.recipe)&&(r.target===undefined||routeId(r.target))&&(!r.shiny||r.target!=null&&!!r.since)
}
export const dateBR=(at:number)=>new Date(at).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'})
export function dailyToday(p:Profile,now=Date.now()){
 const d=p.report?.daily
 return d&&dateBR(d.at)===dateBR(now)?d:null
}
export function huntSettings(p:Profile,now=Date.now()):HuntDaily{
 const day=dateBR(now),saved=p.routines?.huntDaily
 const resolve=(k:HuntKind)=>saved?.[k]==='off'?'off':saved?.day===day?saved[k]:'watch'
 return {kill:resolve('kill'),capture:resolve('capture'),day}
}
export function huntToday(p:Profile,now=Date.now()){
 const h=p.report?.huntDaily
 return h&&dateBR(h.at)===dateBR(now)?h:null
}
export function routineConfig(p:Profile,now=Date.now()){
 const r=p.routines??{},w=recommendation(p,now),g=gengarPlan(p,now)
 const other=r.other&&r.recipe&&!r.otherDone?r.recipe:null
 const otherKey=other?recipeKey(other):''
 const stock=p.report?.supplies
 const fresh=stock&&stock.goal===otherKey&&stock.at<=now&&now-stock.at<420000
 const otherRoute=other&&fresh?(stock.first<other.qty?other.route:stock.second<other.qty2?other.route2:null):null
 const daily=dailyToday(p,now),hunt=huntToday(p,now),huntDaily=huntSettings(p,now)
 const huntMask=hunt&&now>=hunt.at&&now-hunt.at<900000?hunt.rows.reduce((mask,x)=>
  x.done||!(x.kind==='kill'||x.kind==='capture')||huntDaily[x.kind]==='off'?mask:mask|x.mask,0):0
 const cash=!!(r.cash&&!r.cashDone)||g.mode==='cash'||!!(other&&fresh&&otherRoute===null&&stock.gold<reserve(p.level)+other.fee)
 const focus=destinations.findIndex(d=>d.species.toLowerCase()===p.species.trim().toLowerCase())
 const shinyBase=w.mode==='shiny'&&r.shiny!==false?(r.shiny&&r.target!=null?r.target:focus>=0?focus:null):null
 const measured=w.mode==='economy'?p.goldTests?.rows.map(x=>Number(x.rate!=null)).join(''):undefined
 const body={profile:p.id,measured,shinyBase,readAt:r.readAt??0,mode:w.mode,weights:w.weights,contracts:r.contracts!==false,daily:!!r.daily,huntDaily,huntMask,
  dailyMask:r.daily&&daily&&now-daily.at<900000?daily.rows.reduce((n,x)=>x.done?n:n|x.mask,0):0,
  shiny:r.shiny&&!r.shinyDone?r.target??null:null,cash,other:other?{key:otherKey,item:other.item,item2:other.item2,route:otherRoute}:null,
  gengar:g.mode,routes:p.autoRoutes!==false,emergency:p.emergencyEnabled!==false}
 return {...body,id:JSON.stringify(body)}
}
export function syncState(p:Profile,now=Date.now()){
 const a=p.report?.receipt
 if(!collecting(p))return 'Coleta pausada'
 if(!a||now-a.at>45000||a.at>now)return 'Aguardando Gardevoir 3.7.1'
 if(a.id!==routineConfig(p,now).id)return 'Enviando alteração…'
 return 'Recebido · '+new Date(a.at).toLocaleTimeString('pt-BR')+(!a.travel?' · viagens desligadas':'')+(!a.tasks?' · contratos desligados na extensão':'')
}
export function applyReport(p:Profile,packet:Report,now=Date.now()){
 const report={...p.report}
 let changed=false
 for(const field of ['receipt','daily','huntDaily','supplies'] as const){
  const x=packet[field],old=report[field]
  if(!x||x.at<=(old?.at??0))continue
  if(field==='receipt'&&report.receipt?.id===packet.receipt?.id&&report.receipt?.tasks===packet.receipt?.tasks&&report.receipt?.travel===packet.receipt?.travel&&x.at-(old?.at??0)<15000)continue
  Object.assign(report,{[field]:x});changed=true
 }
 const r={...p.routines},s=report.supplies
 const target=destinations[r.target??-1]
 if(r.shiny&&target&&!r.shinyDone&&r.since&&p.trials?.some(t=>t.account===p.name&&t.species===target.species&&t.result==='captura'&&t.at>=(r.since??Infinity))){
  r.shinyDone=now;r.shiny=false;changed=true
 }
 if(r.other&&r.recipe&&!r.otherDone&&s?.goal===recipeKey(r.recipe)&&s.at<=now&&now-s.at<=420000&&s.first>=r.recipe.qty&&s.second>=r.recipe.qty2&&s.gold>=reserve(p.level)+r.recipe.fee){
  r.otherDone=s.at;r.other=false;changed=true
 }
 if(r.cash&&!r.cashDone&&p.hud?.account===p.name&&p.hud.at<=now&&now-p.hud.at<=95000&&p.hud.gold!=null&&p.hud.gold>=reserve(p.level)){
  r.cashDone=p.hud.at;r.cash=false;changed=true
 }
 return changed?{...p,report,routines:r}:p
}
