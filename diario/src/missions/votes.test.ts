import { describe, expect, it } from 'vitest'
import type { Profile } from '../model'
import { checkVote as validateVote, votePlan, voteSummary } from './ManualVotes'
import { fromBrasilia } from './engine'

type Vote=NonNullable<Profile['votes']>[number]
const at=(day:number,time:string)=>fromBrasilia('2026-12-'+day+'T'+time)
const checkVote=(rows:Vote[],v:Vote,now=at(26,'12:00'))=>validateVote(rows,v,now)
const vote=(day:number,t:string,kind:Vote['kind']='primeiro',site:Vote['site']='TopIdle',cycle=4):Vote=>({
 id:day+t+kind+site, time:new Date(at(day,t)).toISOString(),site,kind,cycle,
})
const first=vote(20,'08:00')
const second=vote(20,'19:30','segundo','IdleRank')

describe('Votos manuais sem integração externa',()=>{
 it('não pressupõe disponibilidade ou dia do ciclo sem registros',()=>{
  expect(voteSummary(undefined,at(20,'08:00'))).toMatch(/Confira a Central/)
  expect(votePlan([],at(20,'08:00')).cycle).toBeNull()
 })
 it('separa a espera de 11h30 entre pacotes das 12h do TopIdle',()=>{
  const plan=votePlan([first],at(20,'08:10'))
  expect(plan).toMatchObject({second:true,game:at(20,'19:30'),topAt:at(20,'20:00'),cycle:4})
  expect(checkVote([first],vote(20,'19:29','segundo','IdleRank'))).toMatch(/intervalo/)
  expect(checkVote([first],vote(20,'19:30','segundo'))).toMatch(/TopIdle/)
  expect(checkVote([first],second)).toBe('')
 })
 it('não presume a espera do IdleRank e compartilha dois pacotes entre os sites',()=>{
  const rows=[second,first]
  expect(votePlan(rows,at(20,'22:00'))).toMatchObject({game:at(21,'07:00'),paidToday:2,cycle:5})
  expect(checkVote(rows,vote(20,'22:00','segundo','IdleRank'))).toMatch(/extra/)
  expect(checkVote(rows,vote(20,'22:00','extra','IdleRank'))).toBe('')
 })
 it('na virada de Brasília não dá segundo pacote de ontem',()=>{
  const late=vote(20,'13:00')
  expect(votePlan([late],at(20,'13:01'))).toMatchObject({second:false,game:at(21,'01:00'),cycle:5,topMissed:true})
  expect(votePlan([late],at(21,'00:00')).paidToday).toBe(0)
  expect(checkVote([late],vote(21,'00:45','primeiro','IdleRank',5))).toMatch(/intervalo/)
 })
 it('distingue meio-dia no TopIdle da janela possível pelo jogo',()=>{
  const plan=votePlan([vote(20,'12:00')],at(20,'13:00'))
  expect(plan).toMatchObject({second:true,topMissed:true,topAt:at(21,'00:00'),game:at(20,'23:30')})
 })
 it('extras não renovam a Bênção nem avançam o ciclo',()=>{
  const extra=vote(20,'20:00','extra')
  const plan=votePlan([extra,first,second],at(20,'20:12'))
  expect(plan).toMatchObject({cycle:5,blessingUntil:at(20,'20:30'),nextTop:at(21,'08:00')})
 })
 it('o dia sete volta ao primeiro mesmo faltando dias',()=>{
  const seventh=vote(20,'18:00','primeiro','TopIdle',7)
  expect(votePlan([seventh],at(25,'10:00')).cycle).toBe(1)
  expect(checkVote([seventh],vote(25,'10:00','primeiro','TopIdle',1))).toBe('')
 })
 it('recusa registro repetido, data futura e segundo pacote sem o primeiro',()=>{
  expect(checkVote([first],first)).toMatch(/histórico/)
  expect(checkVote([],first,at(20,'07:59'))).toMatch(/ocorrido/)
  expect(checkVote([],second)).toMatch(/primeiro/)
 })
})
