import { objectives, type DetourInput, type Mission, type MissionContext, type MissionEvent, type MissionStatus, type Source } from './types'

export const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ')
const same = (a: string, b?: string) => normalize(a) === normalize(b ?? '')
export const count = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const zone = 'America/Sao_Paulo'
const dateParts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit', hourCycle: 'h23' })
export function brasilia(time: number): string {
  const p = Object.fromEntries(dateParts.formatToParts(new Date(time)).map(({ type, value }) => [type, value]))
  return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute
}
export const localDate = (time: number) => brasilia(time).slice(0,10)
export const shortDate = (time: number) => new Date(time).toLocaleString('pt-BR',{timeZone:zone, day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'})
export const fromBrasilia = (s: string) => Date.parse(s + ':00-03:00')
export const nextDay = (day: string) => fromBrasilia(day + 'T00:00') + 86_400_000
export const timed = (s: Source) => s === 'calendar' || s === 'daily'
export const difficultyRules = {
  'Fácil': { target: 200, tokens: 1, reroll: 300000 },
  'Médio': { target: 400, tokens: 2, reroll: 400000 },
  'Difícil': { target: 800, tokens: 3, reroll: 500000 },
  'Outland': { target: 500, tokens: 5, reroll: 1000000 },
}
export const defaultTarget = (m: Mission) => {
  if (m.source === 'daily') return m.objective === 'capture' ? 1 : difficultyRules[m.difficulty ?? 'Fácil'].target
  if (m.source === 'contract') {
    const index = ['I','II','III'].indexOf(m.stage)
    return (m.objective === 'capture' ? [3,8,20] : [150,500,1200])[index] ?? 1
  }
  return 1
}
export const xpFraction = (level: number) => level >= 300 ? 0.15 : 0.35

export function newMission(profileId: string, source: Source, now=Date.now()): Mission {
  return {
    id:crypto.randomUUID(), profileId, source, title:'', cycle:timed(source)?localDate(now):['pass','event'].includes(source)?'':'Único',
    stage:source==='contract'?'I':'1',
    objective:source==='calendar'?'claim':source==='log'?'sight':['daily','contract','special'].includes(source)?'defeat':'other',
    difficulty:source==='daily'?'Fácil':undefined, route:'', region:source==='contract'?'Hoenn':'',
    element:'', species:'', ball:'', onlyOnline:source==='special', premium:false, premiumUnlocked:false,
    target:source==='daily'?200:source==='contract'?150:1,
    progress:source==='calendar'?1:0, status:source==='calendar'?'completed':'available',
    updatedAt:now, deadline:timed(source)?nextDay(localDate(now)):null,
    reward:{gold:0, lc:0, xp:0, passXp:0, items:[]}
  }
}
export function missionKey(m: Mission): string {
  let key:string[]
  if (m.source==='daily') key=[m.cycle,m.objective]
  else if (m.source==='calendar') key=[m.cycle]
  else if (m.source==='contract') key=[m.region,m.element,m.objective,m.stage]
  else if (m.source==='special') key=[m.objective]
  else key=[m.cycle,m.stage,m.title, m.source==='log'?m.species:'',m.source==='pass'&&m.premium?'premium':'']
  return JSON.stringify([m.profileId,m.source,...key.map(normalize)])
}

export function state(m: Mission, now=Date.now()): MissionStatus {
  if (m.claim || m.status==='claimed') return 'claimed'
  if (m.status==='expired') return 'expired'
  if (m.deadline != null && m.deadline<=now && !(m.source==='daily'&&m.status==='completed')) return 'expired'
  return m.status
}

export function isRegionalActive(m:Mission, now:number) {
  return m.source==='contract' && ['active','completed'].includes(state(m,now))
}

export function lockedReason(m:Mission, list:Mission[], context:MissionContext): string {
  const others = list.filter(x=>x.profileId===m.profileId && x.id!==m.id)
  const now=context.now??Date.now()
  if (m.premium && !m.premiumUnlocked) return 'Trilha premium ainda não confirmada.'
  if (m.source==='daily'){
    if (others.some(x=>x.source==='daily'&&x.objective===m.objective&&x.cycle<m.cycle&&state(x,now)==='completed')) return 'Resgate primeiro a diária anterior de '+objectives[m.objective].toLowerCase()+'.'
    if (m.difficulty==='Outland'&&context.level<200) return 'Outland requer nível 200 e a Provação dos Nove.'
  }
  if (m.source==='contract'){
    if (others.filter(x=>isRegionalActive(x,now)).length>=4) return 'Quatro contratos regionais ocupados. Entregue um antes de aceitar.'
    if(others.some(x=>isRegionalActive(x,now)&&x.objective===m.objective&&same(x.region,m.region)&&same(x.element,m.element))) return 'Conclua a etapa anterior desta trilha.'
  }
  return ''
}
export function validateMission(m:Mission,list:Mission[],ctx:MissionContext): string {
  if (m.profileId!==ctx.profileId) return 'Perfil divergente.'
  if (list.some(x=>x.id===m.id&&x.claim)) return 'Resgate já registrado.'
  if (!m.title.trim() || !m.cycle.trim() || !m.stage.trim()) return 'Confira nome, ciclo e etapa.'
  if (timed(m.source) && (!/^\d{4}-\d\d-\d\d$/.test(m.cycle) || m.deadline!==nextDay(m.cycle))) return 'Confira a data da diária em Brasília.'
  if ((m.source==='pass'||m.source==='event')&&!m.deadline) return 'Informe o prazo mostrado pelo jogo.'
  if(m.deadline!==null&&!Number.isFinite(m.deadline)) return 'Prazo inválido.'
  if(m.source==='contract'&&(!['Hoenn','Kanto','Johto'].includes(m.region)||!m.element)) return 'Escolha região e tipo do contrato.'
  if(m.source==='contract'&&!['I','II','III'].includes(m.stage)) return 'Confira a etapa do contrato.'
  if(['daily','contract','special'].includes(m.source)&&!['capture','defeat'].includes(m.objective))return 'Confira o objetivo no jogo.'
  if(m.source==='daily'&&m.status!=='available'&&!m.species.trim())return 'Informe a espécie sorteada no jogo.'
  if(![m.target,m.progress,m.reward.gold,m.reward.lc,m.reward.xp,m.reward.passXp].every(n=>Number.isSafeInteger(n)&&n>=0)||m.target<1||m.progress>m.target) return 'Revise a meta, o progresso e os valores da recompensa.'
  if(m.reward.items.some(i=>!i.name.trim() || !Number.isSafeInteger(i.qty)||i.qty<=0)) return 'Confira o item e a quantidade.'
  if(m.status==='available'&&m.progress!==0) return 'Marque a missão como ativa para registrar progresso.'
  if((m.status==='completed')!==(m.progress===m.target)) return 'Use Concluída somente ao atingir a meta no jogo.'
  const duplicate=list.find(x=>x.id!==m.id&&missionKey(x)===missionKey(m))
  if(duplicate) return duplicate.claim?'Recompensa já registrada neste ciclo.':'Já existe esta missão no ciclo. Edite o cartão salvo.'
  if(m.status!=='available') return lockedReason(m,list,ctx)
  return ''
}

export function claimMission(list:Mission[],id:string,ctx:MissionContext,posted:boolean):Mission[] {
  const now=ctx.now??Date.now()
  const m=list.find(x=>x.id===id&&x.profileId===ctx.profileId)
  if(!m||state(m,now)!=='completed'||(m.premium&&!m.premiumUnlocked))return list
  const key=missionKey(m)
  if (list.some(x=>x.claim?.key===key)) return list
  return list.map(x=>x===m?{...x, status:'claimed', claim:{key,at:now,level:ctx.level,posted}, updatedAt:now}:x)
}

const ballId=(name:string)=>normalize(name).replace(' da conta','').replace(/\s*ball$/,'')
const crafted = ['moon','tinker','sora','dusk','yume','tale','net','janguru','magu','fast','heavy']
export function countsFor(m:Mission, event:MissionEvent, now=Date.now()):boolean {
  if(state(m,now)!=='active'||((m.onlyOnline||m.source==='special')&&event.offline)||(m.premium&&!m.premiumUnlocked))return false
  if(m.source==='special'&&!event.shiny)return false
  if(m.source==='daily'&&m.difficulty==='Outland'&&(event.offline||!same(event.region,'Outland')))return false
  if(m.region&&!same(m.region,event.region))return false
  if(m.element&&!event.types.some(x=>same(m.element,x)))return false
  if(m.route&&!same(m.route,event.route))return false
  if(m.species&&!same(m.species,event.species))return false
  if(m.objective==='ball'){
    if(event.type!=='throw'||!event.ball)return false
    const actual=ballId(event.ball),required=ballId(m.ball)
    if(![...crafted,'poke','great','super','ultra','premier','legacy','infinite'].includes(actual))return false
    if(required==='engenheiro') return crafted.includes(actual)
    if(actual==='infinite'&&normalize(m.stage).includes('desafio'))return false
    return !required||actual===required||(actual==='infinite'&&['poke','super','ultra'].includes(required))
  }
  if(m.objective==='defeat'&&event.type==='capture')return m.source==='daily'||m.source==='pass'
  return m.objective===event.type
}


export const categories = ['Voltar à rota','Resgatar','Escolher antes de caçar','Avança aqui','Exige outra rota','Conferir no jogo','Resgatada','Expirada'] as const
export type Category = typeof categories[number]
export const elementOptions=['Água','Aço','Dragão','Elétrico','Fada','Fantasma','Fogo','Gelo','Inseto','Lutador','Normal','Pedra','Planta','Psíquico','Sombrio','Terra','Veneno','Voador']
export function currentRoute(ctx:MissionContext){
 const fairy=same(ctx.route,'Santuário Feérico')
 const mine=same(ctx.route,'Mina de Ferro')
 return {...ctx,region:ctx.region||((fairy||mine)?'Hoenn':''),species:ctx.species||(fairy?'Gardevoir':mine?'Mawile':''),types:ctx.types??(fairy?['Fada','Psíquico']:mine?['Aço','Fada']:[])}
}
export function group(m:Mission,ctx:MissionContext,list:Mission[]):Category{
 const now=ctx.now??Date.now(),st=state(m,now)
 if (m.detour&&(m.detour.returnAt<=now||st!=='active'))return 'Voltar à rota'
 if (st==='expired')return 'Expirada'
 if (st==='claimed')return 'Resgatada'
 if (m.premium&&!m.premiumUnlocked)return 'Conferir no jogo'
 if(st==='completed')return 'Resgatar'
 if(st==='available')return lockedReason(m,list,ctx)?'Conferir no jogo':'Escolher antes de caçar'
 const cur=currentRoute(ctx)
 if((cur.offline&&(m.onlyOnline||m.source==='special'||m.difficulty==='Outland'))||(m.region&&!cur.region)||(m.element&&!cur.types.length&&!m.route))return 'Conferir no jogo'
 if(m.difficulty==='Outland'&&!same(cur.region,'Outland'))return 'Exige outra rota'
 if((m.route&&!same(cur.route,m.route))||(m.region&&!same(m.region,cur.region))||(m.element&&cur.types.length&&!cur.types.some(t=>same(t,m.element)))||(m.species&&!same(cur.species,m.species)))return 'Exige outra rota'
 if((m.objective==='other'&&!m.route&&!m.species&&!m.element)||m.objective==='claim')return 'Conferir no jogo'
 return 'Avança aqui'
}
export function agenda(list:Mission[],ctx:MissionContext){
 return list.filter(m=>m.profileId===ctx.profileId).map(m=>({m,category:group(m,ctx,list)})).sort((a,b)=>
   categories.indexOf(a.category)-categories.indexOf(b.category)||
   (a.m.deadline??Infinity)-(b.m.deadline??Infinity)||
   b.m.progress/b.m.target-a.m.progress/a.m.target)
}
export function missionSummary(missions:Mission[],context:MissionContext){
 const tasks=agenda(missions,context).filter(t=>t.category!=='Expirada'&&t.category!=='Resgatada')
 const first=tasks[0]
 return {ready:tasks.filter(t=>t.category==='Resgatar').length,here:tasks.filter(t=>t.category==='Avança aqui').length,total:tasks.length,
   next:first?first.category+' · '+first.m.title:'Registre as missões do dia.'}
}
export function detour(input:DetourInput){
 const {minutes,travel,cost,currentPerHour,alternatePerHour,incrementalReward,chance,availableGold,minutesLeft}=input
 const stay=currentPerHour*minutes/60
 const away=alternatePerHour*(minutes-travel)/60-cost
 const weighted=away+(input.scoreAdjustment??0)
 const breakEven=incrementalReward>0?(stay-weighted)/incrementalReward*100:null
 const gain=chance===null?null:weighted+incrementalReward*chance/100-stay
 const valid=Object.values(input).every(n=>n===null||Number.isFinite(n))&&minutes>travel&&travel>=0&&cost>=0&&incrementalReward>=0&&(chance===null||chance>=0&&chance<=100)
 const reason=!valid?'Revise duração, deslocamento e valores.':
   minutesLeft!==null&&minutesLeft<minutes?'O prazo não cobre a ida, a missão e a volta.':
   availableGold<cost?'O gasto compromete a reserva.':
   gain===null?'Chance desconhecida. Mantenha o alvo até ter evidência.':
   gain<=1e-8?'Sem vantagem suficiente. Mantenha a rota.':'Desvio favorável. Retorne após concluir ou perder a vantagem.'
 return {stay,away,breakEven,gain,valid,go:valid&&(minutesLeft===null||minutesLeft>=minutes)&&availableGold>=cost&&gain!==null&&gain>1e-8,reason}
}
