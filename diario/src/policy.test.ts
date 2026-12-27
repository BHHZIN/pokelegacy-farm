import {it,expect} from 'vitest'
import {createProfile,initial,validate} from './data'
import {startPilot,type Sample} from './liveEngine'
import {recommendation,collecting,activeWeights} from './policy'
import {applyBatch,changeCollection} from './Live'
import {localDate} from './economy/types'
import type {Profile} from './model'
const t=Date.now()
function trainer(){
 const p=createProfile('Teste',true)
 return {...p,pilot:startPilot(p,t)} as Profile
}
function sample(sec:number, patch:Partial<Sample>={}):Sample{
 return {account:'Teste',at:t+1000*sec,source:'brave',route:'Santuário Feérico',pokemon:'Gengar',level:145,active:true,seconds:1000+sec,kills:100+Math.floor(sec/6),xpRate:4500000,goldRate:220000,xp:null,caught:null,loot:null,care:null,capture:null,balance:null,ultra:null,legacy:null,hyper:null,revive:null,bonuses:'Shiny 2,00x · 2,00x EXP GLOBAL · Shiny evento 2x',...patch}
}
const second={route:'Mina de Ferro',pokemon:'Blaziken'}
it('aplica bônus automaticamente e expira se os contadores param',()=>{
 const p=applyBatch(trainer(),[sample(0),sample(10)])
 expect(recommendation(p,t+10001).weights).toEqual([50,35,15])
 expect(recommendation(p,t+120000).weights).toEqual([60,25,15])
 const paused=changeCollection(p,'stop')
 expect(recommendation(paused,t+11000).weights).toEqual([60,25,15])
 expect(collecting(paused)).toBe(false)
})
it('prioriza reserva ou prejuízo e permite fixar e restaurar o automático',()=>{
 const p=applyBatch(trainer(),[sample(0),sample(10,{goldRate:-1000})])
 expect(recommendation(p,t+10001).weights).toEqual([70,20,10])
 p.strategy.mode='progress'
 expect(recommendation(p,t+10001).weights).toEqual([50,25,25])
 p.strategy.mode='auto'
 p.economy.ledger=[{id:'A',kind:'start',date:localDate(),changes:[],gold:1000,lc:0,note:''}]
 expect(recommendation(p,t+10001).why).toContain('reserva')
})
it('preserva regras personalizadas legadas e não mistura perfis',()=>{
 const p=initial().profiles[0]
 expect(activeWeights({...p.strategy,weights:[70,20,10],until:'2099-01-01',reason:'Teste'})).toEqual([70,20,10])
 const a=trainer()
 expect(applyBatch(a,[sample(1,{account:'Outro'})])).toBe(a)
 expect(()=>validate({version:2,profiles:[a],active:a.id})).not.toThrow()
})
it('mantém o piloto e fecha a sessão livre sem dupla contagem',()=>{
 const p=applyBatch(trainer(),[sample(0),sample(60),sample(65,second),sample(125,second),sample(130),sample(190)])
 expect(p.pilot?.elapsed).toBe(120)
 expect(p.sessions[0].minutes).toBe(1)
 expect(p.sessions[0].route).toBe('Mina de Ferro')
 expect(p.sessions[0].pair).toBeNull()
 expect(p.continuous).toBeUndefined()
 expect(applyBatch(p,[sample(125,second)])).toBe(p)
})
it('ao terminar a primeira hora ignora o excedente até a nova referência e mede a rota livre',()=>{
 const readings=Array.from({length:63},(_,i)=>sample(i*60))
 const p=applyBatch(trainer(),readings)
 expect(p.pilot?.index).toBe(1)
 expect(p.pilot?.elapsed).toBe(0)
 expect(p.continuous?.elapsed).toBe(60)
 expect(p.sessions[0].pair).toBe(1)
 expect(p.sessions[0].end).toBe(600)
 const s=changeCollection(p,'stop',t+3720000)
 expect(s.sessions[0].pair).toBeNull()
 expect(s.sessions[0].end).toBe(10)
 expect(s.sessions[1].pair).toBe(1)
 expect(collecting(s)).toBe(false)
 expect(applyBatch(s,[sample(3850,second)])).toBe(s)
 expect(changeCollection(s,'start',t+3870000).pilot?.index).toBe(1)
})
it('a sexta hora encerra só o piloto quando o acompanhamento livre está ligado',()=>{
 const p=trainer()
 const completed={...p,pilot:{...p.pilot!,enabled:false,index:6}}
 expect(collecting(completed)).toBe(true)
 const q=applyBatch(completed,[sample(0),sample(60)])
 expect(q.continuous?.elapsed).toBe(60)
 const s=changeCollection(q,'stop',t+61000)
 expect(collecting(s)).toBe(false)
 expect(collecting(changeCollection(s,'start',t+70000))).toBe(true)
 expect(collecting({...completed,followRoutes:false})).toBe(false)
})
it('preferência do leitor Windows é persistente e as coletas são independentes',()=>{
 const p=changeCollection(trainer(),'toggle')
 expect(p.nativeReader).toBe(false)
 const result=applyBatch(changeCollection(p,'follow'),[sample(0,second),sample(60,second)])
 expect(result.continuous).toBeUndefined()
 expect(result.pilot?.elapsed).toBe(0)
})

it('coleta livre na mesma rota preserva o teste e recupera uma única vez',()=>{
 const p=applyBatch(trainer(),[sample(0,{xp:0}),sample(60,{xp:100})])
 const free=changeCollection(p,'free')
 expect(collecting(free)).toBe(true)
 expect(free.pilot?.enabled).toBe(false)
 const late=sample(600,{xp:900})
 const a=applyBatch(free,[late,late,sample(660,{xp:1000})])
 expect(a.pilot?.elapsed).toBe(p.pilot?.elapsed)
 expect(a.pilot?.recoveries?.at(-1)?.xp).toBe(800)
 expect(a.continuous?.elapsed).toBe(60)
 expect(applyBatch(a,[late])).toBe(a)
 const stop=changeCollection(a,'stop')
 expect(collecting(stop)).toBe(false)
 expect(changeCollection(stop,'start').pilot?.enabled).toBe(false)
 expect(collecting(changeCollection(stop,'start'))).toBe(true)
 expect(changeCollection(stop,'reset').freeOnly).toBe(false)
})
