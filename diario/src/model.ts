import type { Economy } from './economy/types'
import type { Mission } from './missions/types'

export type Session = {
 id:string; date:string; route:string; pokemon:string; note:string; bonuses:string
 mode:'online'|'offline'|'misto'|'desconhecido'
 source:'manual'|'extrato'|'ocr'|'legado'|'exemplo'
 minutes:number; pause:number; start:number; end:number
 level:number|null; target:number|null; seen:number|null
 gold:number|null; lc:number|null; spent:number|null
 xp:number|null; loot:number|null; care:number|null; capture:number|null
 ultra:number|null; legacy:number|null; hyper:number|null; revive:number|null
 // Quantidades de loot, não preços. Totais em gold e XP por sessão, exceto gold (taxa por hora).
 items:{name:string;qty:number}[]
 cumulative:boolean
 gain:number|null; jackpot:number|null; progress:number|null; brokeDelta:number|null; goalMax:number|null
 pair:number|null; verified:boolean
 supplied?:boolean
 balance?:number|null; xpRate?:number|null; caught?:number|null
 drops?:{name:string;count:number;gold:number|null}[]
 reviveKind?:'Revive'|'Super Revive'|'Hyper Revive'|'misto'; sourceKey?:string
}
export type Shiny = {stones?:number;id:string; species:string; date:string; limit:number; encounters:number|null; attempts:number|null; points:number|null; catches:number; missed:number|null; note:string; sessionId?:string}
export type StrategyMode='auto'|'balanced'|'economy'|'shiny'|'progress'|'custom'
export type Strategy = {mode?:StrategyMode;weights:number[]; reason:string; until:string; baseRoute:string; candidate:string; goal:string; goals:number[]}
export interface Profile {
 goldTests?:import('./goldTests').GoldTests
 routines?:import('./routines').Routines
 report?:import('./routines').Report
 history?:import('./routePlanner').Decision[]
 pilot?:import('./liveEngine').Pilot
 continuous?:import('./continuous').Continuous
 activity?:import('./observations').Activity[]
 trials?:import('./observations').Trial[]
 materials?:import('./routePlanner').Materials
 decision?:import('./routePlanner').Decision
 preparedAt?:number
 emergencyEnabled?:boolean
 prepareGengar?:boolean
 marketScan?:import('./routePlanner').MarketScan
 lastFullScan?:number
 autoRoutes?:boolean
 contracts?:import('./routePlanner').Contracts
 listings?:import('./routePlanner').Listing[]
 hud?:import('./observations').Hud
 bagPrevious?:(import('./observations').Bag&{at:number})
 bag?:(import('./observations').Bag&{at:number})
 npcWallet?:{amount:number;at:number;account:string}
 freeOnly?:boolean
 followRoutes?:boolean
 nativeReader?:boolean
 stoppedAt?:number
 votes?:{id:string;time:string;site:'TopIdle'|'IdleRank';kind:'primeiro'|'segundo'|'extra';cycle:number}[]
 id:string; name:string; level:number; route:string; species:string; economy:Economy
 missions:Mission[]; sessions:Session[]; shiny:Shiny[]; strategy:Strategy
}
export type Destination='missions'|'shiny'|'wealth'|'stock'
export type ViewProps={
 profile:Profile;update:(patch:Partial<Profile>)=>void;incoming?:string;clearIncoming:()=>void;notify:(msg:string)=>void
 forward:(page:Destination,text:string)=>void; saveSessions:(sessions:Session[])=>void
}
export function newSession(p:Profile,patch:Partial<Session>={}):Session{
 return {id:crypto.randomUUID(),date:new Date().toISOString(),route:p.route,pokemon:'',note:'',bonuses:'',mode:'desconhecido',source:'manual',minutes:0,pause:0,start:0,end:0,level:p.level,target:null,seen:null,gold:null,lc:null,spent:null,xp:null,loot:null,care:null,capture:null,ultra:null,legacy:null,hyper:null,revive:null,items:[],cumulative:false,gain:null,jackpot:null,progress:null,brokeDelta:null,goalMax:null,pair:null,verified:false,...patch}
}
