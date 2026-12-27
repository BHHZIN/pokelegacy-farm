import {it,expect} from 'vitest'
import {createProfile,validate} from './data'
import {coverage} from './economy/core'
import {activeHunt,withHud,consumptionFromBag,walletView,targetReading,routeContext} from './observations'
import {withWallet,applyBatch,changeCollection} from './Live'
import {newSession} from './model'
import {totals} from './retro'
import {readLog} from './Shiny'
import {byRoute} from './strategy'
import {startPilot,type Sample} from './liveEngine'
const at=new Date(2026,11,26,21,30).getTime(),account='Local'
const stock={clock:'21:29:57',ultra:1605,hyper:639,revive:866,reviveName:'Super Revive'}
const hud={at,account,gold:600000,stock,trackers:[{species:'Gardevoir',points:162,limit:9100}]}
it('prioriza a leitura mais recente do mesmo perfil e não soma saldo histórico',()=>{
 const p=createProfile(account,true)
 const a=withWallet(p,600000,at-5000)
 expect(walletView(a).amount).toBe(600000)
 expect(withWallet(a,1,at-6000)).toBe(a)
 expect(withHud(a,{...hud,account:'Outro'})).toBe(a)
 const b=withHud(a,{...hud,gold:0})
 expect(walletView(b).amount).toBe(0)
 expect(targetReading(b)?.points).toBe(162)
 expect(walletView(withWallet(b,123,at+3000)).amount).toBe(123)
 expect(b.economy.ledger).toEqual(p.economy.ledger)
 validate({version:2,active:b.id,profiles:[b]})
})
it('usa o estoque do Helper e não conta recompras como consumo negativo',()=>{
 const p=withHud(createProfile(account,true),hud)
 const same=withHud(p,{...hud,at:at+15000})
 expect(same.bagPrevious).toBeUndefined()
 const b=withHud(same,{...hud,at:at+180000,stock:{...stock,clock:'21:32:57',hyper:609,ultra:2500}})
 b.level=151
 const recent=consumptionFromBag(b,at+180000)!
 expect(recent.hyper).toBe(30)
 expect(recent.ultra).toBeNull()
 expect(coverage(b.economy,b.level,recent,4,b.bag,true).rows.map(x=>x.qty)).toEqual([2500,609,866,null])
 expect(consumptionFromBag(b,at+2000000)).toBeUndefined()
})
it('mostra a sessão ativa e trata pausas e leituras repetidas',()=>{
 const p=createProfile(account)
 p.pilot=startPilot(p,at)
 const s:Sample={at,account,active:true,source:'brave',route:'Mina de Ferro',level:151,pokemon:'Blaziken',seconds:60,kills:10,xp:1000,bonuses:'',balance:100,xpRate:null,goldRate:null,capture:null,care:null,loot:null,caught:null,legacy:null,ultra:null,hyper:null,revive:null}
 const a=applyBatch(changeCollection(p,'free',at),[s,{...s,at:at+70000,kills:20,seconds:130,xp:3000}])
 expect(activeHunt(a,at+70000)?.xp).toBe(3000)
 expect(routeContext(a,at+70000)).toEqual({route:'Mina de Ferro',species:'Mawile'})
 expect(activeHunt(a,at+170000)?.stale).toBe(true)
 expect(totals(a).kills).toBe(10)
 const b=applyBatch(a,[{...s,active:false,at:at+80000,seconds:0,kills:0}])
 expect(activeHunt(b,at+80000)).toBeNull()
 expect(totals(b).kills).toBe(10)
})
it('exclui sementes e estimativas do extrato e inclui retornos independentes',()=>{
 const p=createProfile(account,true)
 expect(byRoute(p)).toEqual([])
 p.sessions.push(newSession(p,{source:'extrato',sourceKey:'recovery-a',minutes:10,balance:300,gold:99999}),newSession(p,{minutes:20,source:'extrato',gold:35000,balance:null}))
 expect(byRoute(p)[0]).toMatchObject({rate:1800,min:10})
})
it('separa o alvo manual do nome identificado no rastreador',()=>{
 expect(readLog('Shiny Mudkip 6 / 400brokes · 3 bolas','Gardevoir')).toMatchObject({species:'Mudkip',points:6,limit:400})
 expect(readLog('6 / 400 brokes','Gardevoir').species).toBe('')
})
import {parseListings} from './ShinyLab'
it('separa falhas, repetições, saltos e possíveis capturas',()=>{
 const read=(i:number,points:number,balls:number)=>({...hud,at:at+i*10000,trackers:[{species:'Mudkip',limit:400,points,balls}]})
 let p=withHud(createProfile(account,true),read(0,2,1))
 p=withHud(p,read(1,2,1))
 expect(p.trials?.length??0).toBe(0)
 p=withHud(p,read(2,4,2))
 p=withHud(p,read(3,6,4))
 p=withHud(p,read(4,0,5))
 expect(p.trials?.map(t=>t.result)).toEqual(['zeragem','lacuna','falha'])
})
it('anúncios exigem moeda e respeitam milhares',()=>{
 expect(parseListings('Shiny Mudkip 150.000 gold',at)[0]?.price).toBe(150000)
 expect(parseListings('Mudkip 150',at)).toEqual([null])
})
