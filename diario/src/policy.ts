import {balance,reserve} from './economy/core'
import {localDate} from './economy/types'
import type {Profile,Strategy,StrategyMode} from './model'

export const presets={
 balanced:{label:'Equilibrada',weights:[60,25,15]},
 economy:{label:'Economia',weights:[70,20,10]},
 shiny:{label:'Shiny',weights:[50,35,15]},
 progress:{label:'Progressão',weights:[50,25,25]}
}
export const base=presets.balanced.weights
type Preset=keyof typeof presets
export const names: Record<StrategyMode,string>={auto:'Automático',balanced:'Equilibrada',economy:'Economia',shiny:'Shiny',progress:'Progressão',custom:'Personalizado'}
export function modeOf(s:Strategy):StrategyMode {
 return s.mode??(s.reason.trim()&&s.until?'custom':'auto')
}
export function activeWeights(s:Strategy,today=localDate()){
 const mode=modeOf(s)
 if(mode==='custom')return s.until>=today&&s.reason.trim()?s.weights:base
 return mode==='auto'?base:presets[mode].weights
}
export function collecting(p:Profile){
 return !!p.pilot&&(p.pilot.enabled||((p.freeOnly===true||p.pilot.index===6)&&p.followRoutes!==false&&!p.stoppedAt))
}
export function lastObservation(p:Profile){
 const r=p.continuous?.last, s=p.pilot?.last
 return r&&(!s||r.at>s.at)?r:s
}
export function recommendation(p:Profile,now=Date.now()){
 const s=p.strategy, mode=modeOf(s)
 const choose=(type:Preset,why:string)=>({mode,label:presets[type].label,weights:presets[type].weights,why})
 if(mode==='custom'){
  const values=activeWeights(s)
  if(values!==base)return {mode,label:names.custom,weights:values,why:s.reason+' · válido até '+s.until.split('-').reverse().join('/')}
  return choose('balanced','O ajuste personalizado encerrou. Selecione Automático para voltar à adaptação.')
 }
 if(mode!=='auto')return choose(mode,'Preferência fixa deste perfil. A troca altera a análise, sem interromper a coleta.')
 const obs=lastObservation(p)
 const today=localDate()
 // Saldos históricos da instalação e mera contagem de itens não comprovam o caixa atual.
 const observed=p.hud?.gold!=null&&p.hud.at>=(p.npcWallet?.at??0)?{amount:p.hud.gold,at:p.hud.at}:p.npcWallet
 const current=observed&&now>=observed.at&&now-observed.at<=86400000?observed.amount:null
 const confirmed=current!=null||p.economy.ledger.some(m=>m.id!=='initial-gengar'&&m.date===today&&['start','correction'].includes(m.kind)&&m.gold!==0)
 if(confirmed&&(current??balance(p.economy).gold)<reserve(p.level))
  return choose('economy','O último saldo conferido não cobre a reserva do nível '+p.level+'.')
 const anchor=p.continuous?.baseline??p.pilot?.baseline
 if(!collecting(p)||!obs?.active||now-obs.at>95000||now<obs.at||!anchor||now-anchor.at>95000)
  return choose('balanced','Sem avanço recente confirmado. Usando os pesos originais até o próximo sinal.')
 if(obs.goldRate!=null&&obs.goldRate<0)return choose('economy','O Analisador mostra saldo por hora negativo.')
 if(!confirmed&&((p.level>=146&&p.level<=150)||(p.level>=246&&p.level<=250)))
  return choose('economy','Mudança de Revive próxima. Confira o saldo e a reserva antes de investir.')
 if(/shiny (?:evento|global)|shiny\s+(?:[34][,.]|2[,.][1-9])/i.test(obs.bonuses))
  return choose('shiny','Bônus de shiny detectado. A oportunidade de captura tem prioridade sobre a XP.')
 if(/loot (?:evento|global)/i.test(obs.bonuses))
  return choose('economy','Bônus de loot ativo na última leitura.')
 if(/exp (?:evento|global)/i.test(obs.bonuses))
  return choose('progress','Bônus de experiência ativo na última leitura.')
 return choose('balanced','Sem prioridade especial detectada no Analisador.')
}
