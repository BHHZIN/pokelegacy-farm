import { appendEntry, balance, boundName, displayName, fee, nextId, saveAsset } from './core'
import { LC, localDate, stones, supplies, type Asset, type Currency, type Delta, type Economy, type Entry, type Quote } from './types'
import type { Session } from '../model'

/** Screenshots are reduced to a small set of numeric fields, never persisted. */
export function readEconomy(text:string){
  const norm=text.replace(/[\u00a0\u202f]/g,' ').replace(/[×✕]/g,'x').trim()
  const read=(val?:string)=> {
    if(!val)return undefined
    const n=Number(val.replaceAll('.',''))
    return Number.isSafeInteger(n)&&n>=0?n:undefined
  }
  const amount='(\\d{1,3}(?:\\.\\d{3})+|\\d+)(?![\\d,.])'
  const money=(what:string)=>read(norm.match(new RegExp('(?:^|\\n)\\s*(?:'+what+')\\s*[:\\-]?\\s*\\$?\\s*'+amount,'i'))?.[1])
  const gold=money('saldo(?: atual)?|dinheiro|gold')
  const lc=money('legacy coins?|lc')
  const stock:Record<string,number>={}
  for(const name of [...supplies,...stones]) {
    const q=norm.match(new RegExp('(?:^|\\n)\\s*'+name+'\\s*(?:[—:]\\s*|[xX]\\s*|\\s+)(?:na mochila\\s*)?'+amount+'(?:x\\b|\\s|$)','i'))
    const value=read(q?.[1])
    if(value!==undefined)stock[name]=value
  }
  const price=money('preço(?: por moeda| por unidade| unitário)?|mediana|média vendida|menor preço')
  const volume=money('volume|vendas|unidades vendidas')
  const name=norm.match(/^(?:nome|espécie|item|pokémon)\s*[:\-]\s*([^\n]{1,64})$/im)?.[1]?.trim() ??
    [...supplies,...stones].find(x=>norm.toLowerCase().includes(x.toLowerCase())) ??
    (/\bLegacy Coin\b/i.test(norm)?LC:'')
  return {gold,lc,stock,price,volume,name}
}
export type Trade={
  kind:Exclude<Entry['kind'],'start'|'reward'|'correction'>
  amount:number; currency:Currency; name:string; qty:number
  note:string; date:string; feeMode:'market'|'npc'|'net'; sessionId:string
  rare:boolean; outgoing:boolean; material?:string; used?:number; pokemon?:Asset['pokemon']
  materials?:Array<{name:string;qty:number}>
}
export function postTrade(e:Economy,t:Trade):Economy {
  const sale=t.kind==='sale', buy=t.kind==='buy', currencyOnly=['deposit','withdrawal','transfer'].includes(t.kind)
  const out=sale||t.kind==='use'||t.kind==='withdrawal'||(t.kind==='transfer'&&t.outgoing)
  const debit=buy||t.kind==='upgrade'||t.kind==='craft'||(currencyOnly&&out)
  const useAsset=!currencyOnly||!!t.name
  if(!Number.isSafeInteger(t.amount)||t.amount<0||!t.date||t.date>localDate())throw Error('Revise a data e o valor total.')
  if((buy||sale||(!useAsset&&currencyOnly))&&t.amount===0)throw Error('Informe o valor da operação.')
  if(sale&&t.currency!=='gold'&&t.feeMode==='npc')throw Error('O NPC não paga em LC.')
  if(useAsset&&!t.name)throw Error('Escolha um item.')
  if(useAsset&&(!Number.isSafeInteger(t.qty)||t.qty<=0))throw Error('Informe uma quantidade positiva.')
  if(buy&&t.pokemon&&(t.pokemon.stars!==5||t.pokemon.iv<80))throw Error('A compra de Pokémon exige cinco estrelas e IV de pelo menos 80%.')
  if((t.name===LC&&useAsset)&&!(buy||sale))throw Error('Use a moeda LC para esse lançamento.')
  const tax=sale&&t.feeMode==='market'?fee(t.amount):0
  const signed=(t.amount-tax)*(debit?-1:1)
  const row:Entry={
    id:nextId(),date:t.date,kind:t.kind,note:t.note.trim()||t.name||'Saldo',
    gold:t.currency==='gold'?signed:0,lc:t.currency==='lc'?signed:0,
    fee:tax,currency:t.currency,changes:[],rare:t.rare,sessionId:t.sessionId||undefined,
  }
  if(t.name===LC){
    if(t.currency!=='gold'||t.feeMode==='npc')throw Error('LC é negociada em gold no Mercado Global.')
    row.lc=t.qty*(sale?-1:1)
  }else if(useAsset){
    if(t.pokemon&&e.assets.some(a=>a.name===t.name))throw Error('Este identificador já existe. Dê um nome distinto ao exemplar.')
    if(t.pokemon){
      if(!['capture','buy','deposit'].includes(t.kind))throw Error('Registre o exemplar antes deste movimento.')
      e=saveAsset(e,{name:t.name,pokemon:t.pokemon})
    }else if(buy&&e.assets.some(a=>a.name===t.name&&a.pokemon&&(a.pokemon.stars!==5||a.pokemon.iv<80))){
      throw Error('Este exemplar não atende aos critérios de compra.')
    }
    if(t.kind==='upgrade'){
      const a=e.assets.find(x=>x.name===t.name)
      if(!a?.pokemon||!balance(e).inventory.get(a.name)||a.pokemon.stage>=a.pokemon.stars)throw Error('Selecione um Pokémon em estoque com estágio disponível.')
      row.note=t.name+' · estágio '+(a.pokemon.stage+1)+' · '+t.note
      e=saveAsset(e,{...a,pokemon:{...a.pokemon,stage:a.pokemon.stage+1}})
    }else if(t.kind==='use'){
      const n=Math.min(balance(e).inventory.get(boundName(t.name))??0,t.qty)
      if(n)row.changes.push({name:boundName(t.name),qty:-n})
      if(n<t.qty)row.changes.push({name:t.name,qty:n-t.qty})
    }else row.changes.push({name:t.name,qty:t.qty*(out?-1:1)})
    if((t.kind==='craft'||t.kind==='upgrade')&&t.material){
      if(!Number.isSafeInteger(t.used)||!t.used||t.used<1||t.material===t.name)throw Error('Corrija os materiais usados.')
      row.changes.push({name:t.material,qty:-t.used})
    }
    if(t.kind==='upgrade'||t.kind==='craft'){
      for(const m of t.materials??[]){
        if(!m.name||m.name===t.name||!Number.isSafeInteger(m.qty)||m.qty<1)throw Error('Confira o nome e a quantidade de cada material.')
        row.changes.push({name:m.name,qty:-m.qty})
      }
    }
  }
  return appendEntry(e,row)
}
export function quoteInput(raw:string):Quote{
  const parsed=readEconomy(raw)
  return {name:parsed.name,price:parsed.price??0,volume:parsed.volume??0,date:localDate(),
    currency:'gold',source:'Mercado Global',floor:null,comparable:true}
}

/** Apply only reviewed, disjoint intervals. Posting is all-or-nothing, with
 * quantities as inventory deltas, never the estimated sale proceeds as cash. */
export function postInterval(e:Economy,s:Session){
  const source='interval:'+s.id
  if(e.ledger.some(m=>m.sourceId===source))return e
  if(s.source==='exemplo'||s.cumulative||s.mode==='misto'||!s.verified||s.reviveKind==='misto')throw Error('Escolha um trecho individual, revisado e sem mudanças de faixa.')
  if(e.ledger.some(m=>m.sessionId===s.id))throw Error('Já há movimentos para este trecho. Confira as diferenças manualmente.')
  if([s.hyper,s.ultra,s.legacy,s.revive].some(n=>n==null||!Number.isSafeInteger(n)||n<0))throw Error('Confirme as quatro quantidades de suprimentos consumidos, inclusive os zeros.')
  if(!s.level||!s.items.length)throw Error('Faltam nível ou quantidades de loot. Use os lançamentos individuais.')
  const revive=s.level<=150?'Revive':s.level<=250?'Super Revive':'Hyper Revive'
  if(s.reviveKind&&s.reviveKind!==revive)throw Error('Revive incompatível com a faixa de nível.')
  const note='Extrato · '+s.route+' · '+s.minutes+' min'
  const base={date:s.date.slice(0,10),note,sessionId:s.id,gold:0,lc:0}
  const b=balance(e)
  const changes:Delta[]=[]
  for(const [name,n] of [['Hiper Poção',s.hyper],['Ultra Ball',s.ultra],['Legacy Ball',s.legacy],[revive,s.revive]] as const){
    if(!n)continue
    const linked=Math.min(n,b.inventory.get(boundName(name))??0)
    if(linked)changes.push({name:boundName(name),qty:-linked})
    if(n>linked)changes.push({name,qty:linked-n})
  }
  const used=changes.length?appendEntry(e,{...base,id:nextId(),kind:'use',changes}):e
  const items=s.items.map(row=>{
    if(!row.name.trim()||!Number.isSafeInteger(row.qty)||row.qty<=0)throw Error('Confira as quantidades do loot.')
    return {name:displayName(e,row.name),qty:row.qty}
  })
  return appendEntry(used,{...base,id:nextId(),kind:'drop',sourceId:source,changes:items})
}
