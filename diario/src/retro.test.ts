import {it,expect} from 'vitest'
import {createProfile,validate} from './data'
import {startPilot,type Sample} from './liveEngine'
import {applyBatch} from './Live'
import {totals,mergeReturns} from './retro'
const t=1798261638096
const a:Sample={account:'Teste',route:'Santuário Feérico',pokemon:'Gengar',level:146,active:true,source:'brave',at:t,seconds:11609,kills:945,xp:16297789,caught:3,balance:445397,loot:697382,care:168825,capture:83160,ultra:null,hyper:null,legacy:null,revive:null,xpRate:5100000,goldRate:142000,bonuses:'VIP'}
const b={...a,at:t+325589,seconds:11934,kills:964,xp:16618978,balance:449390,loot:705875,care:171615,capture:84870}
const init=()=>{const p=createProfile('Teste');p.pilot=startPilot(p,t-10000);return p}
it('retorno de 19 abates e 321.189 XP entra uma vez mesmo em lotes sobrepostos e após reabrir',()=>{
 const p=applyBatch(init(),[{...a,seconds:11606,at:t-7724},a,{...a,source:'windows',at:t+172000},{...a,at:t+319000},b])
 expect(p.sessions[0]).toMatchObject({start:945,end:964,xp:321189,balance:3993,pair:null})
 expect(p.sessions[0].minutes*60).toBeCloseTo(325)
 const q=applyBatch(JSON.parse(JSON.stringify(p)),[a,b,{...b,at:b.at+3000,source:'windows'},{...b,at:b.at+9000,seconds:11943,kills:965,xp:16636134}])
 expect(q.pilot?.elapsed).toBe(334)
 expect(q.pilot?.accumulated.xp).toBe(17156)
 expect(totals(q)).toMatchObject({xp:321189,returns:19,kills:20})
 expect(mergeReturns(q,q.pilot!,q.pilot!.recoveries!).sessions).toHaveLength(1)
 validate({version:2,profiles:[q],active:q.id})
})
it('exclui pausas, trocas e reinícios',()=>{
 for(const x of [{active:false},{pokemon:'Aron'},{route:'Mina de Ferro'},{kills:5},{xp:100},{account:'outra'}])expect(applyBatch(init(),[a,{...b,...x}]).sessions).toHaveLength(0)
})
it('recupera fora do piloto sem avançar o cronômetro controlado',()=>{
 const p=applyBatch(init(),[a,b].map(s=>({...s,route:'Mina de Ferro',pokemon:'Blaziken'})))
 expect(totals(p)).toMatchObject({returns:19,xp:321189})
 expect(p.pilot?.elapsed).toBe(0)
})

import {creditTime} from './liveEngine'
it('migra os 968s históricos uma vez sem tocar em XP e abates',()=>{
 const p=init().pilot!
 p.stageStart=t;p.elapsed=1291;p.last={...a,at:t+3000000};p.gapSeconds=1709
 p.recoveries=[482,325,161].map((seconds,i)=>({id:'recovery-'+p.profileId+'-'+p.startedAt+'-'+i,seconds,from:t+i*600000,to:t+i*600000+seconds*1000,kills:10,xp:null,balance:null,route:a.route,pokemon:a.pokemon}))
 const done=creditTime(p)
 expect(done.elapsed).toBe(2259)
 expect(done.retro).toBe(968)
 expect(done.gapSeconds).toBe(741)
 expect(creditTime(JSON.parse(JSON.stringify(done)))).toEqual(done)
})
it('fecha a etapa e não leva o excedente para a Mina',()=>{
 const p=init()
 const q=applyBatch(p,[a,{...b,at:t+4000000,seconds:a.seconds+4000}])
 expect(q.pilot?.index).toBe(1)
 expect(q.pilot?.elapsed).toBe(0)
 expect(q.pilot?.recoveries?.[0].credited).toBe(3600)
 expect(q.sessions.length).toBe(1)
 expect(totals(q).kills).toBe(19)
 validate({version:2,profiles:[q],active:q.id})
})
it('sobreposição ou referência de outra rota não ganha segundos',()=>{
 const p=applyBatch(init(),[a,b]).pilot!
 const r=p.recoveries![0]
 const q=creditTime({...p,recoveries:[r,{...r,id:r.id+'2',credited:undefined}]})
 expect(q.elapsed).toBe(325)
 expect(q.recoveries?.[1].credited).toBe(0)
})
it('continua contando na segunda hora seguida da Mina após retorno atravessar a primeira',()=>{
 const p=init()
 p.pilot!.index=1
 const m={...a,route:'Mina de Ferro',pokemon:'Blaziken'}
 const r={...m,at:t+4000000,seconds:m.seconds+4000,kills:1200,xp:20000000}
 const q=applyBatch(p,[m,r,{...r,at:r.at+10000,seconds:r.seconds+10,kills:1201,xp:20001000}])
 expect(q.pilot?.index).toBe(2)
 expect(q.pilot?.elapsed).toBe(410)
 expect(q.pilot?.retro).toBe(400)
 expect(q.pilot?.accumulated.kills).toBe(1)
})
