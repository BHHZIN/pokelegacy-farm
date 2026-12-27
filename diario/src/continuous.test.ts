import { describe, expect, it } from 'vitest'
import { createProfile, validate } from './data'
import { follow, finish, type Continuous } from './continuous'
import type {Sample} from './liveEngine'

const profile=createProfile('Mia')
const start=Date.UTC(2026,11,26,2)
const sample=(t:number,patch:Partial<Sample>={}):Sample=>({
  at:start+t*1000,source:'brave',account:'Mia',active:true,route:'Vale',pokemon:'Teste',level:145,
  bonuses:'VIP',kills:250+Math.floor(t/10),seconds:5000+t,xp:10_000+t*30,loot:10000+100*t,
  care:1200+8*t,capture:300+2*t,ultra:200+Math.floor(t/10),hyper:170+Math.floor(t/20),
  revive:150+Math.floor(t/60),legacy:null,caught:6+Math.floor(t/120),
  balance:8500+t*90,goldRate:123456,xpRate:654321,...patch
})
const add=(c:Continuous|undefined,t:number,patch:Partial<Sample>={},eligible=true)=>
  follow(c,sample(t,patch),profile,eligible)
const ref=()=>add(undefined,0).state
const minute=()=>add(ref(),60).state
describe('Coleta livre de leituras reais',()=>{
 it('começa no primeiro sinal e registra somente o avanço confirmado',()=>{
  expect(ref()).toMatchObject({elapsed:0,kills:0})
  expect(finish(ref(),profile)).toBeUndefined()
  expect(finish(add(ref(),59).state,profile)).toBeUndefined()
  const c=minute(),row=finish(c,profile)!
  expect(row).toMatchObject({minutes:1,end:6,level:145,pair:null,verified:false,
    date:new Date(start).toISOString(),xp:1800,loot:6000,care:480,capture:120,balance:5400,
    revive:1,legacy:null,ultra:6,hyper:3,caught:0,gold:324000,xpRate:108000,
    gain:null,jackpot:null,progress:null,brokeDelta:null,lc:null,spent:null})
  expect(row.id).toBe(row.sourceKey)
  expect(row.id).toMatch(/^free-/)
  const p={...profile,sessions:[row]}
  expect(finish(c,p)).toBeUndefined()
  expect(validate({version:2,profiles:[p],active:p.id})).toBeDefined()
 })
 it('não acumula atraso congelado, sem abate ou sem mudança de relógio',()=>{
  const previous=minute()
  const frozen=add(previous,100,{...sample(60),at:start+100_000})
  expect(frozen.state.elapsed).toBe(60)
  expect(frozen.state.baseline).toBe(previous.baseline)
  expect(frozen.state.last?.at).toBe(start+100_000)
  const noKills=add(frozen.state,110,{kills:256})
  expect(noKills.state.elapsed).toBe(60)
  expect(finish(noKills.state,profile)?.xp).toBe(1800)
  expect(add(noKills.state,220).session?.minutes).toBe(1)
 })
 it('não atravessa uma pausa ou reentrada no piloto',()=>{
  for (const stop of [add(minute(),90,{active:false}),add(minute(),90,{},false)]){
   expect(stop.session?.minutes).toBe(1)
   expect(stop.state.baseline).toBeNull()
   const next=add(stop.state,120)
   expect(next.state.elapsed).toBe(0)
   expect(next.session).toBeUndefined()
  }
 })
 it.each([
  ['outro Pokémon',{pokemon:'B'}],['rota',{route:'B'}],['bônus',{bonuses:'VIP + loot'}],
  ['faixa',{level:151}],['tempo menor',{seconds:30}],['abates menores',{kills:42,caught:null}],
  ['salto de relógio',{seconds:5350}],['salto de abates',{kills:7000}],
  ['reinício de XP',{xp:0}],['revive caiu',{revive:20}],['capturas incoerentes',{caught:22}],
 ] as [string,Partial<Sample>][])('fecha o registro anterior ao detectar %s',(_,patch)=>{
  const out=add(minute(),120,patch)
  expect(out.session).toMatchObject({route:'Vale',pokemon:'Teste',level:145,reviveKind:'Revive',minutes:1,end:6})
  expect(out.state.elapsed).toBe(0)
  expect(add(out.state,120,patch).session).toBeUndefined()
 })
 it('não rejeita transição de fonte ou aumento de nível dentro da faixa',()=>{
  const x=add(minute(),120,{account:' MIA ',level:146,source:'windows'})
  expect(x.state.elapsed).toBe(120)
  expect(x.session).toBeUndefined()
 })
 it('recomeça na próxima leitura íntegra após dado inválido',()=>{
  const x=add(minute(),100,{xp:NaN})
  expect(x.state.baseline).toBeNull()
  expect(x.session?.minutes).toBe(1)
  expect(add(x.state,130).state.elapsed).toBe(0)
 })
 it('não credita uma lacuna superior a 150s',()=>{
  expect(add(minute(),210).state.elapsed).toBe(210)
  const after=add(minute(),211)
  expect(after.session?.minutes).toBe(1)
  expect(after.state.elapsed).toBe(0)
  expect(add(after.state,271).state.elapsed).toBe(60)
 })
 it('não mistura perfis nem duplica amostras',()=>{
  const old=minute()
  expect(add(old,40).state).toBe(old)
  expect(add(old,60).state).toBe(old)
  expect(add(old,80,{account:'Novo'}).state).toBe(old)
  const sameName=createProfile('Mia')
  expect(finish(old,sameName)).toBeUndefined()
  expect(follow(old,sample(80),sameName,true).state.elapsed).toBe(0)
 })
 it('fecha horas sucessivas sem sobrepor abates e retoma o estado em JSON',()=>{
  const rows=[]
  let c=ref()
  for(let n=1;n<=120;n++){
   const {state,session}=add(JSON.parse(JSON.stringify(c)),n*60)
   if(session)rows.push(session)
   c=state
  }
  expect(c.elapsed).toBe(0)
  expect(rows.map(x=>[x.minutes,x.end])).toEqual([[60,360],[60,360]])
  expect(new Set(rows.map(s=>s.sourceKey)).size).toBe(2)
  expect(finish(c,profile)).toBeUndefined()
 })
 it('preserva valores indisponíveis do extrato compacto sem inventar saldo',()=>{
  const compact={balance:null,xp:null,care:null,capture:null,loot:null}
  const a=add(undefined,0,compact)
  const b=add(a.state,20,{...compact,goldRate:-2000})
  const c=add(b.state,60,{...compact,goldRate:4000})
  const row=finish(c.state,profile)
  expect(row).toMatchObject({gold:2000,xpRate:654321,balance:null,xp:null})
  expect(row?.note).toContain('estimado')
  expect(finish(add(b.state,60,{...compact,goldRate:null}).state,profile)?.gold).toBeNull()
 })
 it('pode somar o saldo pelos três totais, inclusive quando negativo',()=>{
  const x=add(ref(),60,{balance:null,care:8400})
  expect(finish(x.state,profile)?.balance).toBe(-1320)
 })
})
