/** All money in integer units of the original currency. No secrets in records. */
export const supplies = ['Ultra Ball', 'Hiper Poção', 'Revive', 'Super Revive', 'Hyper Revive', 'Legacy Ball'] as const
export type Supply = typeof supplies[number]
export const LC = 'Legacy Coin'
export const stones = ['Darkness Stone','Venom Stone'] as const
export const kinds = {
  start: 'Saldo inicial', buy: 'Compra', sale: 'Venda', drop: 'Loot', capture: 'Captura',
  use: 'Consumo', craft: 'Fabricação', upgrade: 'Despertar', reward: 'Recompensa',
  deposit: 'Aporte', withdrawal: 'Retirada', transfer: 'Transferência', correction: 'Conferência',
} as const
export type Currency = 'gold' | 'lc'
export type Asset = {
  name: string
  bound?: boolean
  protected?: boolean
  /** A Pokémon's display name identifies the individual, e.g. Gengar #2. */
  pokemon?: { stars: number; iv: number; shiny: boolean; stage: number; ceiling: number | null }
}
export type Delta = { name: string; qty: number }
export type Entry = {
  id: string; date: string; kind: keyof typeof kinds; note: string
  gold: number; lc: number; changes: Delta[]
  sessionId?: string; fee?: number; currency?: Currency; rare?: boolean
  /** Used only to make the same reward idempotent across repeated imports. */
  sourceId?: string
}
export type Quote = {
  name: string; price: number; currency: Currency; date: string; volume: number
  source: 'Mercado Global' | 'NPC' | 'Oferta'
  /** Guaranteed proceeds available from the NPC, per unit in gold. */
  floor: number | null; comparable: boolean
}
export type Consumption = {
  minutes: number; level: number | null; ultra: number | null; hyper: number | null
  revive: number | null; legacy: number | null
  reviveKind?:'Revive'|'Super Revive'|'Hyper Revive'|'misto'
}
export type Economy = {
  ledger: Entry[]
  assets: Asset[]
  quotes: Quote[]
  sample?: Consumption
}
export const localDate = () => {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
export function createEconomy(seed=false): Economy {
  const assets: Asset[] = [...supplies, ...stones].map(name => ({name, protected:true}))
  if (!seed) return {ledger:[],assets,quotes:[]}
  assets.push({name:'Gengar', protected:true, pokemon:{iv:80, stars:5, stage:2, shiny:false, ceiling:2.20}})
  return {assets, quotes:[], ledger:[{
    id:'initial-gengar', date:'2025-01-01', kind:'start',
    note:'Exemplo fictício para testes.',
    gold:2200000, lc:0, changes:[
      {name:'Ultra Ball',qty:1800}, {name:'Hiper Poção',qty:2775}, {name:'Revive',qty:1100},
      {name:'Legacy Ball',qty:25}, {name:'Gengar',qty:1},
      {name:'Darkness Stone',qty:0},{name:'Venom Stone',qty:0},
    ]
  }]}
}
