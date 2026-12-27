import {
  LC, localDate, stones, supplies, type Asset, type Consumption, type Currency,
  type Delta, type Economy, type Entry, type Quote, type Supply,
} from './types'

const batch = 1000
const reserveBalls = 100
export const prices: Record<Supply,number> = {
  'Ultra Ball':90, 'Hiper Poção':55, 'Revive':250, 'Super Revive':1500, 'Hyper Revive':3000, 'Legacy Ball':0,
}
export function reviveFor(level:number): Supply {
  return level < 151 ? 'Revive' : level < 251 ? 'Super Revive' : 'Hyper Revive'
}
export function reserve(level:number) {
  const step=(n:number)=>Math.max(0, Math.min(5,n))
  const revival=prices.Revive+(prices['Super Revive']-prices.Revive)*step(level-145)/5
    +(prices['Hyper Revive']-prices['Super Revive'])*step(level-245)/5
  return Math.ceil((prices['Ultra Ball']+prices['Hiper Poção']+revival)*batch)
}
export const fee = (gross:number)=>Math.ceil(gross/10)
export const nextId = () => crypto.randomUUID()
export const boundName = (name:string) => name+' · da conta'
export const isSupply = (name:string):name is Supply=>supplies.some(s=>s===name)
const alwaysProtected = (name:string)=>isSupply(name)||/stone|pedra|escama|scale|chave|key|addon|held|token|bilhete|shiny|dark gem|ghost essence|bottle of poison|steelix tail|future orb|small stone|punch machine/i.test(name)

export type Balance = {gold:number;lc:number;inventory:Map<string,number>}
export function balance(e:Economy): Balance {
  const b:Balance={gold:0,lc:0,inventory:new Map<string,number>()}
  for(const m of e.ledger){
    b.gold+=m.gold
    b.lc+=m.lc
    for(const c of m.changes)b.inventory.set(c.name,(b.inventory.get(c.name)??0)+c.qty)
  }
  return b
}
/** A displayed zero is different from an unobserved quantity. */
export function quantity(b:Balance,name:string){
  const regular=b.inventory.get(name)
  const bound=b.inventory.get(boundName(name))
  return regular==null && bound==null ? null : (regular??0)+(bound??0)
}
function guard(ok:unknown,message:string): asserts ok {
  if (!ok) throw new Error(message)
}
export function displayName(e:Economy,raw:string){
  const n=raw.trim().replace(/\s+/g,' ')
  return e.assets.find(a=>a.name.toLocaleLowerCase('pt-BR')===n.toLocaleLowerCase('pt-BR'))?.name??n
}
export function saveAsset(e:Economy,asset:Asset):Economy {
  guard(asset.name.trim() && asset.name!==LC,'Use uma identificação de item ou exemplar.')
  const p=asset.pokemon
  if(p){
    guard(Number.isInteger(p.iv)&&p.iv>=0&&p.iv<=100&&Number.isInteger(p.stars)&&p.stars>=1&&p.stars<=5&&Number.isInteger(p.stage)&&p.stage>=0&&p.stage<=p.stars,'Revise IV, estrelas e estágio.')
    guard(p.ceiling===null||(Number.isFinite(p.ceiling)&&p.ceiling>=1),'O teto precisa ser de pelo menos 1×.')
  }
  const row={...asset, protected:Boolean(asset.protected||asset.bound||alwaysProtected(asset.name)||p?.shiny)}
  return {...e,assets:[...e.assets.filter(a=>a.name!==asset.name),row]}
}
export function appendEntry(e:Economy,m:Entry):Economy {
  if(e.ledger.some(x=>x.id===m.id || (m.sourceId && x.sourceId===m.sourceId)))return e
  guard(m.id && m.date && [m.gold,m.lc].every(Number.isSafeInteger),'Informe valores inteiros válidos.')
  let base=e
  for(const c of m.changes){
    guard(c.name.trim()&&Number.isSafeInteger(c.qty),'Quantidade inválida.')
    if(!base.assets.some(a=>a.name===c.name))base=saveAsset(base,{name:c.name})
    const a=base.assets.find(item=>item.name===c.name)
    guard(!(a?.bound && ['sale','transfer','withdrawal','craft','upgrade'].includes(m.kind)), 'Item vinculado não pode ser transferido, vendido ou usado como material.')
    if(c.qty<0&&m.kind==='sale')guard(!a?.protected,'Item protegido para venda.')
  }
  const next={...base,ledger:[...base.ledger,m]}
  const b=balance(next)
  guard([b.gold,b.lc,...b.inventory.values()].every(n=>Number.isSafeInteger(n)&&n>=0),'A operação excede o saldo ou estoque registrado.')
  for(const a of base.assets)if(a.pokemon)guard((b.inventory.get(a.name)??0)<=1,'Dê um nome distinto a cada exemplar, como Gengar #2.')
  return next
}
type Reward = {id:string; name:string; gold?:number; lc?:number; items?:Array<{name:string;qty:number;bound?:boolean}>}
export function creditReward(e:Economy,r:Reward): Economy {
  if(e.ledger.some(m=>m.sourceId==='mission:'+r.id))return e
  let result=e
  const changes: Delta[]=[]
  guard(r.id && [r.gold??0,r.lc??0].every(n=>Number.isSafeInteger(n)&&n>=0),'Prêmio inválido.')
  for(const item of r.items??[]){
    guard(Number.isSafeInteger(item.qty)&&item.qty>0&&item.name.trim(),'Quantidade do prêmio inválida.')
    const regular=displayName(result,item.name)
    const name=item.bound?boundName(regular):regular
    if(!result.assets.some(a=>a.name===name)) result=saveAsset(result,{name,bound:item.bound})
    changes.push({name,qty:item.qty})
  }
  return appendEntry(result,{id:nextId(),sourceId:'mission:'+r.id,date:localDate(),kind:'reward',note:r.name,gold:r.gold??0,lc:r.lc??0,changes})
}
export type Observation = {gold?:number;lc?:number;stock:Record<string,number>}
export function reconcile(e:Economy,o:Observation,note:string) {
  const b=balance(e)
  const changes:Delta[]=[]
  for(const [key,n] of Object.entries(o.stock)){
    guard(Number.isSafeInteger(n)&&n>=0,'Quantidade inválida.')
    const name=displayName(e,key)
    if(n!==b.inventory.get(name))changes.push({name,qty:n-(b.inventory.get(name)??0)})
  }
  const gold=(o.gold??b.gold)-b.gold
  const lc=(o.lc??b.lc)-b.lc
  if(!changes.length&&!gold&&!lc)return e
  return appendEntry(e,{id:nextId(),date:localDate(),kind:e.ledger.length?'correction':'start',gold,lc,changes,note})
}

export function saveQuote(e:Economy,q:Quote):Economy {
  guard(q.name.trim()&&Number.isFinite(q.price)&&q.price>0&&Number.isSafeInteger(q.volume)&&q.volume>=0,'Informe preço e volume válidos.')
  guard(q.date&&q.date<=localDate()&&Number.isFinite(Date.parse(q.date)),'Revise a data da cotação.')
  guard(q.floor==null||(Number.isFinite(q.floor)&&q.floor>=0),'Piso inválido.')
  guard(q.name!==LC||q.currency==='gold','A cotação da LC deve ser em gold.')
  guard(q.source!=='NPC'||q.currency==='gold','O NPC paga em gold.')
  guard(!e.assets.some(a=>a.name===q.name&&a.bound),'O item vinculado não tem preço de revenda.')
  return {...e,quotes:[...e.quotes,q]}
}
export function quote(e:Economy,name:string) {
  return e.quotes.reduce<Quote|undefined>((best,q)=>q.name===name&&(!best||q.date>=best.date)?q:best,undefined)
}
/** A conservative policy for analysis, not a market constraint. */
export function liquid(q:Quote,today=localDate()){
  const age=(Date.parse(today)-Date.parse(q.date))/86400000
  return q.comparable && age>=0 && age<=7 && (q.source==='NPC'||(q.source==='Mercado Global'&&q.volume>=3))
}
export function lcRate(e:Economy,today=localDate()){
  const q=quote(e,LC)
  return q && q.source==='Mercado Global' && q.currency==='gold' && liquid(q,today) ? q.price : null
}
export type Worth = {low:number;high:number;known:boolean;reason:string}
export function valueOf(e:Economy,name:string,qty:number,today=localDate()):Worth {
  const sure=(n:number,reason:string)=>({low:n,high:n,known:true,reason})
  if(!qty)return sure(0,'Sem estoque')
  if(e.assets.some(a=>a.name===name&&a.bound))return sure(0,'Vinculado à conta')
  const q=quote(e,name)
  if(!q) {
    if(isSupply(name)&&prices[name])return sure(qty*prices[name],'Custo de reposição')
    return {low:0,high:0,known:false,reason:'Sem cotação'}
  }
  const floor=Math.floor((q.floor??0)*qty)
  const rate=q.currency==='lc'?lcRate(e,today):1
  if(!rate)return {low:floor,high:floor,known:false,reason:'LC sem referência'}
  const gross=Math.floor(q.price*qty)
  const net=Math.floor((q.source==='NPC'?gross:gross-fee(gross))*rate)
  const high=Math.max(floor,net)
  if(liquid(q,today))return sure(high,q.source==='NPC'?'NPC':'Referência líquida')
  return {low:floor,high,known:false,reason:!q.comparable?'Pouco comparável':q.source==='Oferta'?'Só anúncio':'Baixo giro ou preço antigo'}
}
export function valuation(e:Economy,today=localDate()){
  const b=balance(e)
  const rate=lcRate(e,today)
  const rows=[...b.inventory].filter(([,n])=>n>0).map(([name,qty])=>({
    name,qty,asset:e.assets.find(a=>a.name===name),...valueOf(e,name,qty,today)
  }))
  const current=b.gold+b.lc*(rate??0)
  return {rows,rate,low:current+rows.reduce((s,r)=>s+r.low,0),high:current+rows.reduce((s,r)=>s+r.high,0),uncertain:(b.lc>0&&!rate)||rows.some(r=>!r.known)}
}
export function sessionGain(e:Economy,id:string,today=localDate()){
  const movements=e.ledger.filter(m=>m.sessionId===id&&!['deposit','withdrawal','start','correction','transfer','reward'].includes(m.kind))
  if(!movements.length)return null
  const rate=lcRate(e,today)
  let delta=0,lc=0,jackpot=0,jackpotLow=0
  const qty=new Map<string,number>()
  for(const m of movements){
    delta+=m.gold
    lc+=m.lc
    for(const d of m.changes)qty.set(d.name,(qty.get(d.name)??0)+d.qty)
    if(m.rare){
      let lo=m.gold+m.lc*(rate??0),hi=lo
      for(const c of m.changes.filter(d=>d.qty>0)){
        // A sale of the same exemplar replaces, rather than adds to, the estimate.
        const sale=movements.find(entry=>entry.kind==='sale'&&entry.changes.length===1
          &&entry.changes[0].name===c.name&&entry.changes[0].qty===-c.qty)
        if(sale){
          const actual=sale.gold+sale.lc*(rate??0)
          lo+=actual;hi+=actual
        }else{
          const worth=valueOf(e,c.name,c.qty,today)
          lo+=worth.low;hi+=worth.high
        }
      }
      if(hi>jackpot){jackpot=hi;jackpotLow=Math.max(0,lo)}
    }
  }
  delta+=lc*(rate??0)
  let low=delta,high=delta,complete=lc===0||rate!=null
  for(const [name,n] of qty){
    const v=valueOf(e,name,Math.abs(n),today)
    low+=n<0?-v.high:v.low
    high+=n<0?-v.low:v.high
    if(!v.known&&v.low===v.high)complete=false
  }
  return {net:low,low,high,jackpot,jackpotLow,complete}
}
export function coverage(e:Economy,level:number,session?:Consumption,hours=4,bag?:import("../model").Profile["bag"],hideSeed=false){
  const b=balance(e)
  const sample=session??e.sample
  const types:[Supply,keyof Pick<Consumption,'ultra'|'hyper'|'revive'|'legacy'>][]=[
   ['Ultra Ball','ultra'],['Hiper Poção','hyper'],[reviveFor(level),'revive'],['Legacy Ball','legacy']]
  const rows=types.map(([name,k])=>{
    const qty=(bag&&(k==="ultra"||k==="hyper"||k==="revive"&&bag.reviveName===name))?bag[k]:(hideSeed?null:quantity(b,name))
    const used=sample?.[k]
    const compatible=k!=='revive'||(sample?.level!=null&&reviveFor(sample.level)===name&&(!sample.reviveKind||sample.reviveKind===name))
    const rate=compatible&&used!=null&&used>0&&sample&&sample.minutes>0?used*60/sample.minutes:null
    const threshold=k==='ultra'?reserveBalls:0
    const time=qty==null?null:qty<=threshold?0:rate===null?null:(qty-threshold)/rate
    const units=k==='legacy'||qty===null?null:rate?Math.max(0,Math.ceil((rate*hours+threshold-qty)/batch))*batch:qty<=threshold?batch:null
    return {name,qty,rate,time,threshold,units,cost:units===null?null:units*prices[name],compatible}
  })
  const npc=rows.slice(0,3)
  const earliest=npc.filter(r=>r.time!=null).sort((a,b)=>a.time!-b.time!)[0]
  return {rows,earliest,cost:npc.reduce((s,r)=>s+(r.cost??0),0),partial:npc.some(r=>r.rate==null||r.qty==null)}
}

const costs=[[40000,8],[120000,16],[1200000,34],[1200000,84],[3600000,102]] as const
export function upgrade(e:Economy,level:number,stage:number,unit?:[number|null,number|null],observed?:{gold:number;darkness:number;venom:number}){
  const b=balance(e), step=costs[stage]
  const free=Math.max(0,(observed?.gold??b.gold)-reserve(level))
  const need=step?.[1]??0
  const list=stones.map((name,i)=>{
    const qty=observed?(i===0?observed.darkness:observed.venom):b.inventory.get(name)??0
    const missing=Math.max(0,need-qty)
    const q=quote(e,name)
    const price=unit?unit[i]:q?.currency==='gold'&&q.source!=='NPC'?q.price:null
    return {name,qty,missing,price,cost:!missing?0:price&&price>0?Math.ceil(missing*price):null}
  })
  const unknown=list.some(r=>r.cost===null)
  const minimum=(step?.[0]??0)+list.reduce((s,r)=>s+(r.cost??0),0)
  const cost=unknown?null:minimum
  return {list,free,need,fee:step?.[0]??0,minimum,cost,funded:cost===null?null:cost===0?1:Math.min(1,free/cost)}
}
export function summarize(e:Economy,level:number,session?:Consumption){
  const {gold,lc}=balance(e), v=valuation(e), stock=coverage(e,level,session)
  const gengar=balance(e).inventory.get('Gengar')?e.assets.find(a=>a.name==='Gengar')?.pokemon:undefined
  const u=gengar?upgrade(e,level,gengar.stage):null
  return {gold,lc,reserve:reserve(level),free:Math.max(0,gold-reserve(level)),total:v.low,uncertain:v.uncertain,critical:stock.earliest?.name??null,hours:stock.earliest?.time??null,upgradeCost:u?.cost??null,funded:u?.funded??null}
}
export function amount(currency:Currency,n:number){
 return new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(n)+' '+(currency==='gold'?'gold':'LC')
}
