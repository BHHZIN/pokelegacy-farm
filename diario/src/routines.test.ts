import {expect,it} from 'vitest'
import {createProfile,validate} from './data'
import {applyReport,dailyToday,recipeKey,routineConfig,validRecipe} from './routines'
import {withExchange} from './routePlanner'
const now=Date.now()
it('preserva o perfil pausado e altera a assinatura ao mudar a estratégia',()=>{
 const p=createProfile('Ana',true)
 p.prepareGengar=false
 p.strategy.mode='shiny'
 const a=routineConfig(p,now)
 expect(a).toMatchObject({contracts:true,gengar:'off',shiny:null,cash:false,daily:false})
 p.strategy.mode='economy'
 expect(routineConfig(p,now).id).not.toBe(a.id)
 p.routines={contracts:false,daily:true}
 expect(routineConfig(p,now)).toMatchObject({contracts:false,daily:true})
})
it('a diária não carrega o progresso de ontem e só usa rotas pendentes',()=>{
 const p=createProfile('Ana')
 p.routines={daily:true}
 const x=applyReport(p,{daily:{at:now,rows:[{title:'Fogo',done:false,mask:4,progress:'2/3'},{title:'Fada',done:true,mask:1,progress:'3/3'}]}})
 expect(routineConfig(x,now).dailyMask).toBe(4)
 expect(dailyToday(x,now+86400000)).toBeNull()
})
it('só termina receita correspondente, com reserva e os dois materiais',()=>{
 const p=createProfile('Ana')
 const recipe={name:'Outro',item:'Stone A',item2:'Stone B',qty:5,qty2:8,route:0,route2:2,fee:5000}
 p.routines={recipe,other:true}
 expect(validRecipe({...recipe,route:5})).toBe(true)
 expect(validRecipe({...recipe,route:8})).toBe(false)
 const supplies={at:now,goal:recipeKey(recipe),first:5,second:8,gold:400000}
 expect(applyReport(p,{supplies:{...supplies,goal:'diferente'}},now).routines?.otherDone).toBeUndefined()
 const partial=applyReport(p,{supplies:{...supplies,second:4}},now)
 expect(routineConfig(partial,now).other?.route).toBe(2)
 const ready=applyReport(p,{supplies},now)
 expect(ready.routines?.otherDone).toBe(now)
 expect(ready.routines?.other).toBe(false)
 expect(ready.economy).toBe(p.economy)
 validate({version:2,active:p.id,profiles:[ready]})
})
it('registra a base anterior quando chega um retorno sem duplicar o evento',()=>{
 const p=createProfile('Ana')
 const decision={at:now,reason:'return' as const,destination:2}
 p.decision={at:now-1,reason:'least',destination:2}
 const x=withExchange(p,[],null,null,null,decision)
 expect(withExchange(x,[],null,null,null,decision).history?.map(d=>d.reason)).toEqual(['return','least'])
})
it('reserva encerra só com saldo do jogo e shiny requer captura confirmada',()=>{
 const p=createProfile('Ana')
 p.routines={cash:true,target:1,shiny:true,since:now-1}
 p.hud={at:now,account:'Ana',trackers:[],gold:395000}
 p.trials=[{account:'Ana',at:now,species:'Tauros',before:1,after:0,limit:400,balls:1,result:'zeragem'}]
 const x=applyReport(p,{},now)
 expect(x.routines).toMatchObject({cash:false,shiny:true})
 p.trials[0].result='captura'
 expect(applyReport(x,{},now).routines?.shinyDone).toBe(now)
})
import {dateBR,huntSettings} from './routines'
it('a autorização de dificuldade expira à meia-noite em Brasília, sem reativar pausas',()=>{
 const p=createProfile('Ana')
 const at=Date.parse('2026-12-27T02:59:30Z')
 p.routines={huntDaily:{day:dateBR(at),kill:'hard',capture:'off'}}
 expect(huntSettings(p,at).kill).toBe('hard')
 expect(huntSettings(p,at+60000)).toMatchObject({kill:'watch',capture:'off'})
 const x=applyReport(p,{huntDaily:{at,rows:[
  {kind:'kill',title:'Fogo',done:false,progress:'2/40',mask:4},
  {kind:'capture',title:'Normal',done:false,progress:'1/3',mask:2}
 ]}},at)
 expect(routineConfig(x,at).huntMask).toBe(4)
 expect(routineConfig(x,at+60000).huntMask).toBe(0)
 validate({version:2,active:x.id,profiles:[x]})
})

it('a estratégia Shiny segue Gardevoir e respeita alvo explícito ou pausa',()=>{
 const p=createProfile('Ana')
 p.strategy.mode='shiny'
 expect(routineConfig(p).shinyBase).toBe(0)
 p.routines={shiny:true,since:now,target:3}
 expect(routineConfig(p).shinyBase).toBe(3)
 p.routines.shiny=false
 expect(routineConfig(p).shinyBase).toBeNull()
})
