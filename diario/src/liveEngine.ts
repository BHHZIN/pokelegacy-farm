import type { Profile, Session } from './model'

/** Só campos do Analisador visíveis ao treinador. at é o relógio do receptor
 * em ms. seconds, kills e os demais totais são cumulativos desde o início da
 * caça no jogo, inclusive se a leitura começou no meio de uma sessão. */
export type Sample = {
  at: number
  source: 'brave' | 'windows'
  account: string
  route: string
  pokemon: string
  level: number
  active: boolean
  seconds: number
  kills: number
  caught: number | null
  xp: number | null
  goldRate: number | null
  xpRate: number | null
  balance: number | null
  loot: number | null
  care: number | null
  capture: number | null
  ultra: number | null
  hyper: number | null
  revive: number | null
  legacy: number | null
  bonuses: string
}

const a = {route:'Santuário Feérico', pokemon:'Gengar'}
const b = {route:'Mina de Ferro', pokemon:'Blaziken'}
export const stages = [a,b,b,a,a,b].map((stage,i)=>({...stage,pair:1+Math.floor(i/2)}))
export const STAGE_SECONDS = 3600
export const MAX_GAP_SECONDS = 150
const MAX_RECOVERIES = 96
/** Duas medições reais separadas por uma lacuna. Os instantes são os de
 * recepção (ms), não uma estimativa do início ou fim da caça. */
export type Recovery = {
  credited?:number
  firstKill?:number
  firstSecond?:number
  firstXP?:number|null
  id:string
  from:number
  to:number
  seconds:number
  kills:number
  route:string
  pokemon:string
  xp:number|null
  balance:number|null
}
const keys = ['caught','xp','balance','loot','care','capture','ultra','hyper','revive','legacy'] as const
type Counter = typeof keys[number]
type Totals = Pick<Sample,Counter> & {
  kills:number
  weightedGold:number|null
  weightedXP:number|null
}
function blank():Totals {
  return {kills:0,caught:0,xp:0,balance:0,loot:0,care:0,capture:0,
    ultra:0,hyper:0,revive:0,legacy:0,weightedGold:0,weightedXP:0}
}
type Leg = {
  retro?:number
  elapsed:number
  baseline:Sample|null
  stageStart:number|null
  firstLevel:number|null
  bonuses:string|null
  mixedBoosts:boolean
  mixedBand:boolean
  accumulated:Totals
  lostIntervals:number
  gapSeconds:number
}
export type Pilot = Leg & {
  profileId:string
  account:string
  startedAt:number
  enabled:boolean
  index:number
  last:Sample|null
  sessions:Session[]
  recoveries?:Recovery[]
  still?:Sample
  status:string
}

const clean=(s:string)=>s.trim().normalize('NFC').toLocaleLowerCase('pt-BR')
const band=(level:number)=>level<=150?'Revive':level<=250?'Super Revive':'Hyper Revive'
function leg():Leg {
  return {elapsed:0,retro:0,baseline:null,stageStart:null,firstLevel:null,bonuses:null,
    mixedBoosts:false,mixedBand:false,accumulated:blank(),lostIntervals:0,gapSeconds:0}
}
function expected(index:number){
  const stage=stages[index]
  return 'Aguardando '+stage.route+' com '+stage.pokemon+'.'
}
export function startPilot(p:Profile,at:number):Pilot{
  return {
    ...leg(), profileId:p.id, account:p.name.trim(), startedAt:at, enabled:true,
    index:0, last:null, sessions:[], recoveries:[], status:expected(0)
  }
}

function valid(s:Sample){
  return typeof s.active==='boolean' && (s.source==='brave'||s.source==='windows') &&
    typeof s.route==='string' && typeof s.pokemon==='string' && typeof s.bonuses==='string' &&
    [s.seconds,s.level,s.kills].every(n=>Number.isSafeInteger(n)&&n>=0) && s.level>0 &&
    keys.every(k=>s[k]==null||Number.isSafeInteger(s[k])&&(k==='balance'||s[k]!>=0)) &&
    (s.caught==null||s.caught<=s.kills) &&
    [s.xpRate,s.goldRate].every(n=>n==null||Number.isFinite(n)) &&
    (s.xpRate==null||s.xpRate>=0)
}

/** Uma leitura de referência não credita progresso. Uma lacuna exige nova
 * referência, para não importar a diferença acumulada durante a ausência. */
function anchor(p:Pilot,s:Sample,status:string):Pilot{
  const previous=p.sessions[p.sessions.length-1]
  const floor=previous ? Date.parse(previous.date)+Math.round((previous.minutes+previous.pause)*60000) : p.startedAt
  return {...p,last:s,baseline:s,still:undefined,stageStart:p.stageStart??Math.max(s.at,floor),
    status}
}
function interrupt(p:Pilot,s:Sample,reason:string,restart:boolean):Pilot{
  const next:Pilot={...p,baseline:null,still:undefined,last:s,status:reason,
    lostIntervals:p.lostIntervals+(p.baseline?1:0),
    gapSeconds:p.stageStart==null?0:Math.max(0,(s.at-p.stageStart)/1000-p.elapsed)}
  return restart?anchor(next,s,reason):next
}
function sum(start:number|null, from:number|null, to:number|null) {
  return start==null||from==null||to==null?null:start+(to-from)
}
function weighted(start:number|null,rate:number|null,seconds:number) {
  return start==null||rate==null?null:start+seconds*rate
}
function resetBetween(from:Sample,to:Sample){
  return to.seconds<from.seconds || to.kills<from.kills || to.level<from.level ||
    keys.some(k=>k!=='balance'&&from[k]!=null&&to[k]!=null&&to[k]!<from[k]!)
}
function recover(p:Pilot,base:Sample,s:Sample):Pilot {
  const seconds=s.seconds-base.seconds, kills=s.kills-base.kills
  const old=p.recoveries??[]
  const recent=old[old.length-1]
  if(!base.active || !valid(base) || clean(s.account)!==clean(base.account) ||
    clean(s.route)!==clean(base.route) || clean(s.pokemon)!==clean(base.pokemon) ||
    seconds<=0 || kills<=0 || kills>seconds || base.at<p.startedAt ||
    (recent&&recent.to>base.at)){
    return interrupt(p,s,'Lacuna de leitura sem diferença confiável. Nova referência registrada.',true)
  }
  const row:Recovery={
    id:'recovery-'+p.profileId+'-'+p.startedAt+'-'+base.at+'-'+s.at,
    from:base.at,to:s.at,seconds,kills,route:s.route,pokemon:s.pokemon,
    firstKill:base.kills,firstSecond:base.seconds,firstXP:base.xp,
    xp:sum(0,base.xp,s.xp),balance:sum(0,base.balance,s.balance),
  }
  return {
    ...interrupt(p,s,'Lacuna de leitura. Retorno registrado no histórico.',true),
    recoveries:[...old,row].slice(-MAX_RECOVERIES)
  }
}
function closeLeg(p:Pilot,s:Sample):Session{
  const stage=stages[p.index], t=p.accumulated
  const live=p.elapsed-(p.retro??0)
  const id='live-'+p.profileId+'-'+p.startedAt+'-'+p.index
  const balance=t.balance??(t.loot!=null&&t.care!=null&&t.capture!=null?t.loot-t.care-t.capture:null)
  const rate=(total:number|null,fallback:number|null)=>!live?null:total!=null?total*3600/live:fallback!=null?fallback/live:null
  const gold=rate(balance,t.weightedGold),xpRate=rate(t.xp,t.weightedXP)
  const notes=['Coleta local, trecho '+(p.index+1)+'/6. Revise os dados.']
  if(p.retro)notes.push('Inclui no cronômetro mais '+p.retro+' s em segundo plano. Os ganhos e a duração do retorno ficam na linha Retorno.')
  if(p.lostIntervals)notes.push(p.lostIntervals+' interrupção(ões). Intervalos sem referência foram excluídos.')
  if(p.mixedBand)notes.push('Mudança de faixa de Revive. Repita em faixa única.')
  if(p.mixedBoosts)notes.push('Bônus diferentes durante o trecho. Repita em condições equivalentes.')
  if(balance==null&&gold!=null)notes.push('Gold/h estimado pela média ponderada das taxas exibidas, que podem incluir caça anterior.')
  if(t.xp==null&&xpRate!=null)notes.push('XP/h estimada por taxas. XP total desconhecida.')
  if(!p.bonuses)notes.push('Bônus não confirmados.')
  return {
    id,sourceKey:id,date:new Date(p.stageStart!).toISOString(),route:stage.route,pokemon:stage.pokemon,
    mode:p.retro||p.mixedBand||p.mixedBoosts?'misto':'online',source:'extrato',note:notes.join(' '),
    bonuses:p.mixedBoosts?'Bônus mistos':p.bonuses??'',level:p.firstLevel,
    minutes:live/60,pause:p.gapSeconds/60,start:0,end:t.kills,caught:t.caught,
    gold,balance,xp:t.xp,xpRate,loot:t.loot,care:t.care,capture:t.capture,
    ultra:t.ultra,hyper:t.hyper,revive:t.revive,legacy:t.legacy,
    reviveKind:p.mixedBand?'misto':band(s.level),items:[],cumulative:false,
    pair:stage.pair,verified:false,target:null,seen:null,lc:null,spent:null,
    gain:null,jackpot:null,progress:null,brokeDelta:null,goalMax:null,
  }
}

/** Função pura e serializável. O chamador persiste piloto e sessões por perfil.
 * O relógio de parede nunca substitui o cronômetro do próprio Analisador. */
export function ingest(p:Pilot,s:Sample,profile:Profile):Pilot{
  if(!p.enabled||!stages[p.index]||profile.id!==p.profileId||typeof s.account!=='string'||
    !clean(s.account)||clean(s.account)!==clean(p.account)||clean(profile.name)!==clean(p.account)||
    !Number.isSafeInteger(s.at)||s.at<0||s.at>8.64e15||s.at<p.startedAt||
    (p.last&&s.at<=p.last.at))return p
  const stage=stages[p.index]
  if(s.active===false)return interrupt(p,s,'Caça pausada. '+expected(p.index),false)
  if(!valid(s))return interrupt(p,s,'Leitura incompleta. Aguardando contadores válidos.',false)
  if(clean(s.route)!==clean(stage.route)||clean(s.pokemon)!==clean(stage.pokemon))
    return interrupt(p,s,expected(p.index),false)
  const initial=p.baseline
  if(!initial)return anchor(p,s,'Referência recebida. Aguardando avanço da caça.')
  const frozen=p.still
  const base=frozen&&frozen.at>=initial.at&&frozen.kills===initial.kills&&frozen.xp===initial.xp&&
    s.at-frozen.at>MAX_GAP_SECONDS*1000 ? frozen : initial
  const wall=(s.at-base.at)/1000, delta=s.seconds-base.seconds, kills=s.kills-base.kills
  if(resetBetween(base,s)||(p.last&&p.last.at>base.at&&resetBetween(p.last,s)))
    return interrupt(p,s,'Contador reiniciado. Nova referência registrada.',true)
  // No retorno o servidor pode publicar vários minutos em um único quadro.
  // Compare com a última referência que avançou, nunca com o último pulso repetido.
  const delayed=wall>MAX_GAP_SECONDS||delta>MAX_GAP_SECONDS
  const lag=delayed&&base.xp!=null&&s.xp!=null&&s.xp>base.xp&&kills>0?12:3
  if(delta>wall+lag||(!delayed&&p.elapsed+delta>(s.at-p.stageStart!)/1000+3)||kills>Math.max(10,delta*8))
    return interrupt(p,s,'Salto de relógio ou abates. Intervalo excluído.',true)
  if(s.caught!=null&&base.caught!=null&&s.caught-base.caught>kills)
    return interrupt(p,s,'Capturas incompatíveis com os abates. Intervalo excluído.',true)
  // O cronômetro e o contador podem mudar em quadros distintos. Não avance
  // apenas pelo relógio: o próximo abate confirma o intervalo (até 150 s).
  // Em segundo plano, a mesma tela pode se repetir por horas. O instante
  // dessa repetição não substitui a última referência que de fato avançou.
  if(delta===0)return {...p,last:s,status:'Relógio parado. Aguardando avanço da caça.',
    gapSeconds:Math.max(0,(s.at-p.stageStart!)/1000-p.elapsed)}
  if(delayed)return recover(p,base,s)
  if(!kills)return {...p,last:s,still:p.last?.seconds===s.seconds?p.still:s,status:'Aguardando avanço no contador de abates.'}

  const total={...p.accumulated,kills:p.accumulated.kills+kills}
  for(const key of keys) {
    const from=base[key],to=s[key]
    total[key]=sum(total[key],from,to)
  }
  total.weightedGold=weighted(total.weightedGold,s.goldRate,delta)
  total.weightedXP=weighted(total.weightedXP,s.xpRate,delta)
  const firstLevel=p.firstLevel??base.level
  const bonuses=p.bonuses??base.bonuses.trim()
  const elapsed=p.elapsed+delta
  const next:Pilot={...p,baseline:s,still:undefined,last:s,elapsed,firstLevel,bonuses,accumulated:total,
    mixedBoosts:p.mixedBoosts||[base,s].some(x=>clean(x.bonuses)!==clean(bonuses)),
    mixedBand:p.mixedBand||[base,s].some(x=>band(x.level)!==band(firstLevel)),
    gapSeconds:Math.max(0,(s.at-p.stageStart!)/1000-elapsed),
    status:'Coletando '+stage.route+' · trecho '+(p.index+1)+'/6.'}
  return finishStage(next,s)
}
function finishStage(next:Pilot,s:Sample):Pilot{
  if(next.elapsed<STAGE_SECONDS)return next
  const p=next,stage=stages[next.index]
  const index=p.index+1
  const sessions=[...p.sessions,closeLeg(next,s)]
  if(index===stages.length)return {...next,...leg(),sessions,index,enabled:false,
    status:'Seis trechos concluídos. Revise as sessões em Rotas.'}
  const upcoming={...next,...leg(),sessions,index,status:expected(index)}
  if(stages[index].route===stage.route)
    return anchor(upcoming,s,'Trecho concluído. Continuando na mesma rota.')
  return upcoming
}

/** Lança só tempo no cronômetro. XP e abates pertencem à linha de retorno.
 * O marcador gravado junto com o piloto torna a migração idempotente. */
export function creditTime(p:Pilot):Pilot{
 if(!p.enabled||!p.last||p.stageStart==null||!p.recoveries?.some(r=>r.credited==null))return p
 const last=p.last
 let current=p,through=0
 const rows=p.recoveries.map(r=>{
   const overlap=r.from<through
   through=Math.max(through,r.to)
   if(r.credited!=null)return r
   const stage=stages[current.index]
   if(!stage||overlap||r.from<p.stageStart!||r.to>last.at||r.to<=r.from||
      !Number.isSafeInteger(r.seconds)||r.seconds>(r.to-r.from)/1000+12||
      clean(r.route)!==clean(stage.route)||clean(r.pokemon)!==clean(stage.pokemon)||
      !r.id.startsWith('recovery-'+p.profileId+'-'+p.startedAt+'-'))return {...r,credited:0}
   let left=r.seconds
   while(left>0&&current.enabled&&stages[current.index]?.route===stage.route){
    const add=Math.min(STAGE_SECONDS-current.elapsed,left)
    left-=add
    const updated:Pilot={...current,elapsed:current.elapsed+add,retro:(current.retro??0)+add,
      gapSeconds:Math.max(0,current.gapSeconds-add),status:'Tempo de caça recuperado e contabilizado.'}
    current=finishStage(updated,last)
    if(left>0&&current.enabled&&stages[current.index]?.route===stage.route){
     current={...current,stageStart:last.at-left*1000,firstLevel:last.level}
    }
   }
   return {...r,credited:r.seconds-left}
 })
 return {...current,recoveries:rows}
}
