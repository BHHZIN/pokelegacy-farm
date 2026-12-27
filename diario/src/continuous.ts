import {MAX_GAP_SECONDS, STAGE_SECONDS, type Sample} from './liveEngine'
import type {Profile, Session} from './model'

/** Leituras livres não podem substituir as medições controladas do piloto. */
export type Continuous = {
  profileId: string
  account: string
  first: Sample | null
  baseline: Sample | null
  last: Sample | null
  elapsed: number
  kills: number
  status: string
  weightedGold: number | null
  weightedXP: number | null
}

const keys=['caught','xp','balance','loot','care','capture','ultra','hyper','revive','legacy'] as const
const normalize=(v:string)=>v.trim().normalize('NFC').toLocaleLowerCase('pt-BR')
const band=(n:number)=>n<=150?'Revive':n<=250?'Super Revive':'Hyper Revive'

function empty(p:Profile,last:Sample|null,status:string):Continuous {
  return {profileId:p.id,account:p.name.trim(),first:null,baseline:null,last,
    elapsed:0,kills:0,weightedGold:0,weightedXP:0,status}
}

function anchor(p:Profile,s:Sample,status='Leitura livre iniciada. Aguardando o primeiro abate.'):Continuous{
  return {...empty(p,s,status),first:s,baseline:s}
}

function valid(s:Sample){
  return s.active===true&&(s.source==='brave'||s.source==='windows')&&
    typeof s.route==='string'&&s.route.trim()!==''&&
    typeof s.pokemon==='string'&&s.pokemon.trim()!==''&&typeof s.bonuses==='string'&&
    [s.level,s.seconds,s.kills].every(n=>Number.isSafeInteger(n)&&n>=0)&&s.level>0&&
    keys.every(k=>s[k]==null||(Number.isSafeInteger(s[k])&&(s[k]!>=0||k==='balance')))&&
    (s.caught==null||s.caught<=s.kills)&&[s.xpRate,s.goldRate].every(n=>n==null||Number.isFinite(n))&&
    (s.xpRate==null||s.xpRate>=0)
}

function same(a:Sample,b:Sample){
  return normalize(a.route)===normalize(b.route)&&normalize(a.pokemon)===normalize(b.pokemon)&&
    normalize(a.bonuses)===normalize(b.bonuses)&&band(a.level)===band(b.level)
}
function reset(a:Sample,b:Sample){
  return b.seconds<a.seconds||b.kills<a.kills||b.level<a.level||
    keys.some(k=>k!=='balance'&&a[k]!=null&&b[k]!=null&&b[k]!<a[k]!)
}
function belongs(c:Continuous,p:Profile){
  return c.profileId===p.id&&normalize(c.account)===normalize(p.name)
}

/** O estado inicial e a última leitura confirmada fixam as duas pontas.
 * A última mensagem de comunicação pode ser posterior a um relógio congelado. */
export function finish(c:Continuous|undefined,p:Profile):Session|undefined {
  if(!c?.first||!c.baseline||!belongs(c,p)||c.elapsed<60||c.kills<=0)return
  const a=c.first, b=c.baseline
  const id='free-'+p.id+'-'+a.at
  if(p.sessions.some(x=>x.id===id||x.sourceKey===id))return
  const diff=(k:typeof keys[number])=>a[k]==null||b[k]==null?null:b[k]!-a[k]!
  const loot=diff('loot'),care=diff('care'),capture=diff('capture'),xp=diff('xp')
  const balance=diff('balance')??(loot!=null&&care!=null&&capture!=null?loot-care-capture:null)
  const rate=(total:number|null,weighted:number|null)=>total!=null?total*3600/c.elapsed:
    weighted!=null?weighted/c.elapsed:null
  const gold=rate(balance,c.weightedGold), xpRate=rate(xp,c.weightedXP)
  const notes=['Coleta livre fora do piloto. Revise os dados.']
  if(balance==null&&gold!=null)notes.push('Gold/h estimado pelas taxas exibidas. Saldo do trecho não informado.')
  if(xp==null&&xpRate!=null)notes.push('XP/h estimada pelas taxas exibidas. XP do trecho não informada.')
  if(!a.bonuses.trim())notes.push('Bônus não confirmados.')
  return {
    id,sourceKey:id,source:'extrato',date:new Date(a.at).toISOString(),mode:'online',
    level:a.level,route:a.route.trim(),pokemon:a.pokemon.trim(),bonuses:a.bonuses.trim(),note:notes.join(' '),
    minutes:c.elapsed/60,pause:0,start:0,end:c.kills,caught:diff('caught'),target:null,seen:null,
    gold,xpRate,xp,loot,care,capture,balance,ultra:diff('ultra'),hyper:diff('hyper'),
    revive:diff('revive'),legacy:diff('legacy'),reviveKind:band(a.level),items:[],
    lc:null,spent:null,cumulative:false,pair:null,verified:false,
    gain:null,jackpot:null,progress:null,brokeDelta:null,goalMax:null,
  }
}

/** eligible=false fecha uma coleta livre sem contar o intervalo da troca.
 * O chamador grava state e o eventual registro juntos. */
export function follow(current:Continuous|undefined,s:Sample,p:Profile,eligible:boolean):
  {state:Continuous;session?:Session;gap?:boolean}{
  const c=current&&belongs(current,p)?current:empty(p,null,'Aguardando leitura do perfil.')
  if(typeof s.account!=='string'||!s.account.trim()||normalize(s.account)!==normalize(p.name)||
    !Number.isSafeInteger(s.at)||s.at<0||s.at>8.64e15||(c.last&&s.at<=c.last.at))return {state:c}
  const close=(state:Continuous)=>({state,session:finish(c,p)})
  if(!eligible)return close(empty(p,s,'Fora da coleta livre.'))
  if(!s.active)return close(empty(p,s,'Caça pausada. Aguardando retorno.'))
  if(!valid(s))return close(empty(p,s,'Amostra incompleta. Aguardando nova referência.'))
  const a=c.first, b=c.baseline
  if(!a||!b)return {state:anchor(p,s)}
  if(!same(b,s))return close(anchor(p,s,'Mudança de rota, equipe, faixa ou bônus. Nova referência.'))
  const seconds=s.seconds-b.seconds, kills=s.kills-b.kills, wall=(s.at-b.at)/1000
  if(reset(b,s)||reset(a,s)||(c.last&&reset(c.last,s)))
    return close(anchor(p,s,'Contador reiniciado. Nova referência.'))
  if(seconds===0&&kills===0)return {state:{...c,last:s,status:'Relógio parado.'}}
  if(wall>MAX_GAP_SECONDS||seconds>MAX_GAP_SECONDS)
    return {...close(anchor(p,s,'Intervalo sem observação contínua. Nova referência.')),gap:true}
  if(seconds>wall+3||s.seconds-a.seconds>(s.at-a.at)/1000+3||kills>Math.max(10,seconds*8)||
      (b.caught!=null&&s.caught!=null&&s.caught-b.caught>kills))
    return close(anchor(p,s,'Salto nos contadores. Intervalo descartado.'))
  if(!seconds||!kills)return {state:{...c,last:s,status:!seconds?'Relógio parado.':'Aguardando novo abate.'}}
  const weighted=(n:number|null,r:number|null)=>n==null||r==null?null:n+seconds*r
  const next:Continuous={...c,last:s,baseline:s,elapsed:c.elapsed+seconds,kills:c.kills+kills,
    weightedGold:weighted(c.weightedGold,s.goldRate),weightedXP:weighted(c.weightedXP,s.xpRate),
    status:'Coleta livre · '+s.route+' com '+s.pokemon+'.'}
  if(next.elapsed>=STAGE_SECONDS)
    return {state:anchor(p,s,'Uma hora concluída. Coleta livre continua.'),session:finish(next,p)}
  return {state:next}
}
