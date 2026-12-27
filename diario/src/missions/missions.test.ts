import { describe, it, expect } from 'vitest'
import type { Mission, MissionEvent, MissionContext } from './types'
import { agenda, brasilia, claimMission, countsFor, detour, group, lockedReason, missionKey, missionSummary, newMission, state, validateMission, xpFraction } from './engine'
import { parseCard, reviewCard } from './parse'
import { createEconomy } from '../economy/types'
import { creditReward, summarize } from '../economy/core'

const now=Date.parse('2026-12-26T02:59:00.000Z')
const ctx:MissionContext={profileId:'a',gold:500000,level:145,reserve:395000,route:'Santuário Feérico',species:'Gardevoir',now}
const event:MissionEvent={type:'defeat',species:'Gardevoir',region:'Hoenn',route:ctx.route,types:['Psíquico','Fada']}
function task(patch:Partial<Mission>={}):Mission {
 return {...newMission('a','contract',now),status:'active',title:'Fada de Hoenn',element:'Fada',...patch}
}
const daily=(kind:'capture'|'defeat'='defeat',at=now):Mission=>({...newMission('a','daily',at),title:'Diária de '+kind,species:'Gardevoir',objective:kind,status:'active'})
const pending=(m:Mission):Mission=>({...m,status:'completed',progress:m.target})

describe('Tempo, prioridade e créditos por perfil',()=>{
 it('vira na meia-noite de Brasília e preserva a diária concluída',()=>{
  expect(brasilia(now)).toBe('2026-12-25T23:59')
  const midnight=now+60000
  const a=daily(), cal=newMission('a','calendar',now), done=pending(a)
  expect(state(a,midnight-1)).toBe('active')
  expect(state(a,midnight)).toBe('expired')
  expect(state(cal,midnight)).toBe('expired')
  expect(state(done,midnight)).toBe('completed')
  expect(lockedReason(daily('defeat',midnight),[done],{...ctx,now:midnight})).toMatch(/anterior/)
  expect(lockedReason(daily('capture',midnight),[done],{...ctx,now:midnight})).toBe('')
 })
 it('calcula a faixa de XP da diária pelo nível no resgate',()=>{
  expect(xpFraction(299)).toBe(.35)
  expect(xpFraction(300)).toBe(.15)
  const m=pending(daily())
  const saved=claimMission([m],m.id,{...ctx,level:300},false)
  expect(saved[0].claim?.level).toEqual(300)
 })
 it('separa perfil, ciclo e objetivo e evita crédito duplicado',()=>{
  const m=pending(daily()), duplicate={...m,id:'copy'}
  const claimed=claimMission([m],m.id,ctx,true)
  expect(claimMission(claimed,m.id,ctx,true)).toBe(claimed)
  expect(validateMission(duplicate,claimed,ctx)).toMatch(/registrada/)
  expect(missionKey(m)).not.toBe(missionKey({...m,profileId:'b'}))
  expect(missionKey(m)).not.toBe(missionKey(daily('defeat',now+100000)))
  expect(missionKey(m)).not.toBe(missionKey(daily('capture')))
  expect(claimMission([m],m.id,{...ctx,profileId:'b'},true)[0].status).toBe('completed')
 })
 it('um prêmio vinculado entra uma única vez e não vira receita nem bônus ativado',()=>{
  const r={id:missionKey(daily()),name:'Bilhete',gold:20,items:[{qty:1,bound:true,name:'Bilhete Shiny'}]}
  const e=creditReward(createEconomy(false),r)
  expect(creditReward(e,r)).toBe(e)
  expect(summarize(e,145).gold).toBe(20)
  expect(summarize(e,145).total).toBe(20)
  expect(e.assets.find(t=>t.name.includes('Bilhete Shiny'))?.bound).toBe(true)
 })
 it('não antecipa prêmios de Passe Premium',()=>{
  const m=pending(task({source:'pass',premium:true,premiumUnlocked:false}))
  expect(group(m,ctx,[m])).toBe('Conferir no jogo')
  expect(claimMission([m],m.id,ctx,true)[0].claim).toBeUndefined()
 })
 it('separa perfis e prioriza resgates antes das tarefas do Santuário',()=>{
  const m=task(), d=pending(daily())
  const all=[m,d,task({element:'Fogo'}),task({profileId:'b'})]
  expect(agenda(all,ctx)[0].m.id).toBe(d.id)
  expect(missionSummary(all,ctx)).toMatchObject({ready:1,total:3,here:1})
 })
 it('identifica retorno quando o tempo do desvio acabou',()=>{
  const m=task({detour:{startedAt:now-10000,returnAt:now,originalRoute:'Mina de Ferro'}})
  expect(group(m,ctx,[m])).toBe('Voltar à rota')
 })
})
describe('Compatibilidade no jogo',()=>{
 it('abate não capturado avança as duas trilhas sem somar uma captura',()=>{
  const a=task(),b=task({element:'Psíquico'}), c=task({objective:'capture'})
  expect([a,b,c].map(m=>countsFor(m,event,now))).toEqual([true,true,false])
  expect([a,b,c,daily()].map(m=>countsFor(m,{...event,type:'capture'},now))).toEqual([false,false,true,true])
  expect(countsFor(a,{...event,region:'Unova'},now)).toBe(false)
  expect(countsFor({...a,status:'available'},event,now)).toBe(false)
 })
 it('restringe shiny especial ao jogo aberto e contrato regional às quatro vagas',()=>{
  const m=task({source:'special'})
  expect(countsFor(m,{...event,shiny:true},now)).toBe(true)
  expect(countsFor(m,{...event,offline:true,shiny:true},now)).toBe(false)
  expect(lockedReason(task(),[task(),task(),task(),task()],ctx)).toMatch(/Quatro/)
  expect(lockedReason(m,[task(),task(),task(),task()],ctx)).toBe('')
 })
 it('a bola usada sem sucesso conta para o Passe, exceto Master',()=>{
  const m=task({source:'pass',objective:'ball',ball:'Ultra Ball'})
  expect(countsFor(m,{...event,type:'throw',ball:'Ultra Ball'},now)).toBe(true)
  expect(countsFor(m,{...event,type:'throw',ball:'Infinite Ball'},now)).toBe(true)
  expect(countsFor({...m,ball:''},{...event,type:'throw',ball:'Master Ball'},now)).toBe(false)
  expect(countsFor(m,{...event,type:'capture'},now)).toBe(false)
 })
})
describe('Revisão do cartão',()=>{
 it('reconhece ciclo, etapa e progresso sem duplicar uma importação',()=>{
  const raw='Contrato: Psíquico de Hoenn\nEtapa II\nAbate 145 / 500\n12.345 XP'
  const a=parseCard(raw,'a',now),b=parseCard(raw,'a',now)
  expect(a).toMatchObject({source:'contract',stage:'II',element:'Psíquico',progress:145,target:500,status:'active',reward:{xp:12345}})
  expect(validateMission(b,[a],ctx)).toMatch(/Já existe/)
  expect(JSON.stringify(a)).not.toContain(raw)
 })
 it('lê XP do Passe separadamente e recusa progresso ambíguo',()=>{
  const raw='Legacy Pass\nTemporada: 3\nObjetivo: Usar Ultra Ball\n1.000 XP do Passe\n3/10\n2/5'
  const a=parseCard(raw,'a',now)
  expect(a).toMatchObject({source:'pass',cycle:'3',ball:'Ultra Ball',progress:0,reward:{xp:0,passXp:1000}})
 })
 it('sugere progresso sem duplicar a missão ou substituir o prêmio já revisado',()=>{
  const m=task({progress:1})
  m.reward.gold=1234
  const draft=reviewCard('Contrato: Fada de Hoenn\nEtapa I\nAbates 41 / 150',ctx.profileId,[m],now)
  expect(draft.id).toBe(m.id)
  expect(draft.progress).toBe(41)
  expect(draft.reward.gold).toBe(1234)
  expect(m.progress).toBe(1)
 })
 it('não interpreta o custo de sorteio como prêmio de missão',()=>{
  const m=parseCard('Missão diária\nAbate\nTrocar $500.000\nDifícil\nEspécie: Gardevoir\n25/12/2026\n34/800',ctx.profileId,now)
  expect(m).toMatchObject({cycle:'2026-12-25',target:800,progress:34,reward:{gold:0}})
 })
})
describe('Viabilidade do desvio no mesmo intervalo',()=>{
 const input={currentPerHour:300000,alternatePerHour:225000,minutes:10,travel:2,cost:0,incrementalReward:25000,chance:100,availableGold:105000,minutesLeft:10}
 it('recomenda ganho acima do equilíbrio, não recomenda empate ou chance desconhecida',()=>{
  expect(detour(input)).toMatchObject({gain:5000,go:true,breakEven:80})
  expect(detour({...input,chance:80})).toMatchObject({gain:0,go:false})
  expect(detour({...input,chance:null})).toMatchObject({gain:null,breakEven:80,go:false})
 })
 it('prioriza prazo e capital e recusa valores inválidos',()=>{
  expect(detour({...input,minutesLeft:9}).go).toBe(false)
  expect(detour({...input,cost:1000,availableGold:500}).go).toBe(false)
  expect(detour({...input,travel:10}).valid).toBe(false)
  expect(detour({...input,scoreAdjustment:-6000}).go).toBe(false)
 })
})
