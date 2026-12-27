import {it,expect} from 'vitest'
import {createProfile,validate} from './data'
import {applyBatch,changeCollection} from './Live'
import {startPilot,type Sample} from './liveEngine'
import {routingSignal} from './routePlanner'
const now=Date.now()-2000000
function base(){
 const p=createProfile('Mia')
 p.strategy.mode='economy'
 p.pilot=startPilot(p,now-1000)
 return changeCollection(p,'free',now-1000)
}
const sample=(n:number,patch:Partial<Sample>={}):Sample=>({
 at:now+n*1000,source:'brave',account:'Mia',active:true,route:'Mina de Ferro',pokemon:'Blaziken',
 level:152,bonuses:'VIP',kills:100+Math.floor(n/5),seconds:2000+n,xp:n*20,loot:100+6*n,care:10+n,capture:100+2*n,
 caught:0,ultra:null,hyper:null,revive:null,legacy:null,balance:900+3*n,xpRate:null,goldRate:999999,...patch
})
const batch=Array.from({length:61},(_,n)=>sample(n*10))
it('mede dez minutos pelo relógio do jogo e não credita dinheiro de novo',()=>{
 let p=applyBatch(base(),batch.slice(0,-1))
 expect(p.goldTests?.rows[3].rate).toBeNull()
 p=applyBatch(p,[batch[59],batch[60],batch[60]])
 expect(p.goldTests?.rows[3]).toMatchObject({net:1800,seconds:600,kills:120,rate:10800})
 expect(p.sessions).toHaveLength(0)
 expect(routingSignal(p,now+601000)?.economy?.rates[3]).toBe(10800)
 validate({version:2,profiles:[p],active:p.id})
})
it('exclui cidade, lacunas, troca de conta e volta do contador',()=>{
 const p=applyBatch(base(),[sample(0),sample(10),sample(20,{active:false}),sample(30),sample(40),sample(50,{account:'Outra'}),sample(200),sample(210,{seconds:1,kills:0})])
 expect(p.goldTests?.rows[3]).toMatchObject({net:60,seconds:20})
})
it('separa bônus e faixa, ignora taxa projetada e usa componentes líquidos',()=>{
 const a=applyBatch(base(),[sample(0),sample(10),sample(20,{bonuses:'Outro'}),sample(30,{level:251})])
 expect(a.goldTests?.rows[3].seconds).toBe(0)
 const b=applyBatch(base(),batch.map(x=>({...x,balance:null})))
 expect(b.goldTests?.rows[3].rate).toBe(10800)
 const c=applyBatch(base(),batch.map(x=>({...x,balance:null,care:null})))
 expect(c.goldTests?.rows[3].seconds).toBe(0)
})
it('não altera o Shiny e não compara saldos negativos com a rota errada',()=>{
 const p=base()
 p.strategy.mode='shiny'
 expect(applyBatch(p,batch).goldTests).toBeUndefined()
 const x=applyBatch(base(),batch.map(s=>({...s,balance:-s.seconds})))
 expect(x.goldTests?.rows[3].rate).toBe(-3600)
 const y=applyBatch(x,[sample(610,{route:'Encosta Vulcânica',pokemon:'Gengar'})])
 expect(y.goldTests?.rows[2].seconds).toBe(0)
})
