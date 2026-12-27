import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createProfile } from '../data'
import type { Profile } from '../model'
import { newMission } from './engine'
import MissionsView from './MissionsView'
import { MissionEditor } from './MissionEditor'
import { DetourView } from './DetourView'
const noop=()=>{}
const render=(profile:Profile)=>renderToStaticMarkup(<MissionsView profile={profile} update={noop} clearIncoming={noop} notify={noop} forward={noop} saveSessions={noop}/>)
describe('Interface de missões',()=>{
 it('mostra atalhos sem afirmar progresso na conta',()=>{
  const p=createProfile('Principal',true)
  expect(render(p)).toContain('Organize a primeira sessão')
  expect(render(p)).toContain('Fada de Hoenn')
 })
 it('apresenta progresso conjunto da mesma espécie e resgate separado',()=>{
  const p=createProfile('Principal',true)
  p.missions=['Fada','Psíquico'].map(element=>({...newMission(p.id,'contract'),element,title:element+' de Hoenn',status:'active'}))
  p.missions.push({...newMission(p.id,'calendar'),title:'Calendário do dia'})
  const html=render(p)
  expect(html).toContain('Fada de Hoenn + Psíquico de Hoenn')
  expect(html).toContain('Registrar resgate')
  const ctx={profileId:p.id,level:145,gold:2500000,reserve:395000,route:p.route}
  expect(renderToStaticMarkup(<MissionEditor ctx={ctx} imported={false} initial={p.missions[0]} list={p.missions} close={noop} save={noop}/>)).toContain('Editar missão')
  expect(renderToStaticMarkup(<DetourView ctx={ctx} weights={p.strategy.weights} hourlyGoal={0} m={p.missions[0]} start={noop} close={noop}/>)).toContain('Desvio temporário')
 })
})


it('apresenta a quantidade da oferta e o alvo ativo lado a lado, sem confundir com agenda',()=>{
 const p=createProfile('Ana')
 p.report={huntDaily:{at:Date.now(),rows:[
  {kind:'kill',title:'Abate · Escolha a dificuldade',progress:'',mask:0,done:false,options:{easy:{amount:120,locked:false}}},
  {kind:'capture',title:'Captura · Capture 3 Magmar',progress:'1/3',mask:4,done:false}
 ]}}
 const html=render(p)
 expect(html).toContain('120 abates')
 expect(html).toContain('Capture 3 Magmar')
 expect(html).toContain('Encosta Vulcânica')
 expect(html).toContain('Pausar captura')
 expect(html).not.toContain('Sem rota automática identificada')
 expect(html).not.toContain('ms-counter')
})
