import {describe, expect, it} from 'vitest'
import {ingest, startPilot, stages, MAX_GAP_SECONDS, type Sample, type Pilot} from './liveEngine'
import {createProfile, validate} from './data'

const profile=createProfile('Principal')
const t0=Date.UTC(2026,11,26,3)
function sample(t:number,change:Partial<Sample>={}):Sample{
 return {
  at:t0+t*1000,source:'brave',account:'Principal',route:'Santuário Feérico',pokemon:'Gengar',level:145,
  active:true,seconds:1800+t,kills:300+Math.floor(t/10),caught:Math.floor(t/200),xp:120000+t*500,
  xpRate:1800000,goldRate:180000,balance:70000+50*t,loot:110000+t*60,care:30000+t*8,
  capture:10000+t*2,ultra:520+Math.floor(t/10),hyper:305+Math.floor(t/20),revive:33+Math.floor(t/60),
  legacy:null,bonuses:'VIP + EXP global',...change
 }
}
const start=()=>startPilot(profile,t0)
const apply=(s:Pilot,t:number,c:Partial<Sample>={})=>ingest(s,sample(t,c),profile)
function hour(state:Pilot,initial:number,patch:Partial<Sample>={}){
 const stage=stages[state.index]
 for(let t=initial;t<=initial+3600;t+=60)state=apply(state,t,{route:stage.route,pokemon:stage.pokemon,...patch})
 return state
}

describe('Seis horas de coleta local',()=>{
 it('usa o plano em três pares alternados e não gera nenhum dado para preencher o passado',()=>{
  expect(stages.map(s=>s.route)).toEqual(['Santuário Feérico','Mina de Ferro','Mina de Ferro','Santuário Feérico','Santuário Feérico','Mina de Ferro'])
  expect(stages.map(s=>s.pokemon)).toEqual(['Gengar','Blaziken','Blaziken','Gengar','Gengar','Blaziken'])
  expect(stages.map(s=>s.pair)).toEqual([1,1,2,2,3,3])
  const before=start()
  const p=apply(before,600)
  expect(before.last).toBeNull()
  expect(p.elapsed).toBe(0)
  expect(p.accumulated.kills).toBe(0)
  expect(p.sessions).toHaveLength(0)
  expect(p.stageStart).toBe(t0+600000)
 })
 it('guarda diferenças, nunca inventa valores de patrimônio, shiny ou estoque',()=>{
  const p=hour(start(),0)
  const s=p.sessions[0]
  expect(p).toMatchObject({enabled:true,index:1,elapsed:0,baseline:null})
  expect(s).toMatchObject({level:145,mode:'online',minutes:60,pause:0,start:0,end:360,caught:18,
   loot:216000,balance:180000,care:28800,capture:7200,xp:1800000,xpRate:1800000,gold:180000,
   ultra:360,hyper:180,revive:60,legacy:null,source:'extrato',verified:false,pair:1,
   lc:null,spent:null,seen:null,target:null,goalMax:null,gain:null,jackpot:null,brokeDelta:null,progress:null})
  expect(s.sourceKey).toMatch(/^live-/)
  expect(s.supplied).not.toBe(true)
 })
 it('mantém seis sessões não sobrepostas, com a mesma leitura na fronteira B-B e A-A',()=>{
  let p=start()
  let at=0
  for(let n=0;n<6;n++){
   if(n&&stages[n].route!==stages[n-1].route){
    p=apply(p,at+60,{active:false})
    at+=120
   }
   p=hour(p,at)
   expect(p.index).toBe(n+1)
   expect(p.sessions[n]).toMatchObject({...stages[n],end:360,date:new Date(t0+1000*at).toISOString(),pause:0})
   at+=3600
  }
  expect(p.enabled).toBe(false)
  expect(new Set(p.sessions.map(s=>s.id)).size).toBe(6)
  expect(p.sessions.reduce((a,s)=>a+s.minutes,0)).toBe(360)
  expect(apply(p,at+10)).toBe(p)
  expect(validate({version:2,active:profile.id,profiles:[{...profile,sessions:p.sessions}]})).toBeDefined()
 })
 it('retoma a partir de estado JSON sem duplicar intervalos nem relógios',()=>{
  const p=apply(apply(start(),0),60)
  const next=apply(JSON.parse(JSON.stringify(p)),120)
  expect(next.elapsed).toBe(120)
  expect(next.accumulated.kills).toBe(12)
  expect(apply(next,120)).toBe(next)
  expect(apply(next,80)).toBe(next)
  expect(apply({...next,enabled:false},150).elapsed).toBe(120)
 })
 it('aguarda a troca de rota sem contar outro trecho de Gardevoir',()=>{
  let p=hour(start(),0)
  p=apply(p,3630)
  expect(p).toMatchObject({elapsed:0,baseline:null,stageStart:null,index:1})
  expect(p.status).toContain('Mina de Ferro')
  expect(p.status).toContain('Blaziken')
 })
 it('nunca mistura jogadores nem perfis com o mesmo nome e IDs diferentes',()=>{
  const p=apply(start(),0)
  expect(apply(p,10,{account:'Outro'})).toBe(p)
  expect(apply(p,10,{account:''})).toBe(p)
  expect(ingest(p,sample(10),createProfile('Principal'))).toBe(p)
  expect(ingest(p,sample(10),{...profile,name:'Outra'})).toBe(p)
  expect(apply(p,10,{account:' PRINCIPAL ',source:'windows'}).elapsed).toBe(10)
 })
 it.each([
  ['em cidade',{active:false,route:'',pokemon:''}],
  ['outra rota',{route:'Mina de Ferro'}],
  ['outro Pokémon',{pokemon:'Aggron'}],
  ['tempo inválido',{seconds:NaN}],
  ['abates negativos',{kills:-1}],
  ['extrato incompatível',{caught:400}],
  ['nível ilegível',{level:0}],
 ] as [string,Partial<Sample>][])('interrompe em %s e só retoma nos dados seguintes confirmados',(_,patch)=>{
  const p=apply(apply(start(),0),60)
  const off=apply(p,120,patch)
  expect(off.elapsed).toBe(60)
  expect(off.baseline).toBeNull()
  const resumed=apply(apply(off,180),240)
  expect(resumed).toMatchObject({elapsed:120,gapSeconds:120,lostIntervals:1})
  expect(resumed.accumulated).toMatchObject({kills:12,balance:6000,ultra:12})
 })
 it('exclui a diferença além de 150 segundos, sem perder dados anteriores',()=>{
  const a=apply(apply(start(),0),MAX_GAP_SECONDS)
  expect(a.elapsed).toBe(150)
  const b=apply(a,301)
  expect(b.elapsed).toBe(150)
  expect(b.status).toContain('Lacuna')
  expect(apply(b,311)).toMatchObject({gapSeconds:151,elapsed:160,lostIntervals:1})
 })
 it('não conta relógio parado, relógio acelerado ou contador reiniciado',()=>{
  const p=apply(start(),0)
  expect(apply(p,60,{seconds:1800,kills:300}).elapsed).toBe(0)
  expect(apply(p,10,{seconds:2200}).elapsed).toBe(0)
  expect(apply(p,10,{kills:600}).elapsed).toBe(0)
  const resumed=apply(apply(p,10,{seconds:0,kills:0}),20,{seconds:10,kills:1})
  expect(resumed).toMatchObject({elapsed:10,accumulated:{kills:1},lostIntervals:1})
 })
 it('não completa um trecho com relógio correndo sem abates após a primeira batalha',()=>{
  let p=apply(apply(start(),0),10)
  for(let t=20;t<=3600;t+=10)p=apply(p,t,{kills:301,caught:0})
  expect(p.elapsed).toBe(10)
  expect(p.sessions).toHaveLength(0)
  expect(p.lostIntervals).toBeGreaterThan(0)
 })
 it('confirma intervalos sem abate intermediário quando um novo abate ocorre logo depois',()=>{
  const p=apply(apply(start(),0),10)
  const wait=apply(p,20,{kills:301})
  expect(wait.elapsed).toBe(10)
  expect(apply(wait,30)).toMatchObject({elapsed:30,accumulated:{kills:3}})
 })
 it('o limite de tolerância não se acumula entre leituras',()=>{
  let p=apply(start(),0)
  for(let t=1;t<=10;t++)p=apply(p,t,{kills:300+t,seconds:1800+2*t})
  expect(p.elapsed).toBeLessThanOrEqual(13)
 })
 it('preserva pausas do relógio de parede e não insere o trecho faltante',()=>{
  let p=apply(apply(start(),0),60)
  p=apply(p,120,{active:false})
  for(let t=180;t<=3720;t+=60)p=apply(p,t)
  expect(p.sessions[0]).toMatchObject({minutes:60,pause:2,end:360})
 })
 it('preserva a duração real quando o último intervalo extrapola a hora',()=>{
  let p=start()
  for(let t=0;t<=3590;t+=10)p=apply(p,t)
  p=apply(p,3610)
  expect(p.sessions[0].minutes).toBeCloseTo(3610/60)
  expect(p.sessions[0].end).toBe(361)
 })
 it('aceita saldo negativo e calcula a taxa sem usar o saldo histórico',()=>{
  let p=start()
  for(let t=0;t<=3600;t+=100)p=apply(p,t,{balance:50000-t*10,loot:null,care:null,capture:null})
  expect(p.sessions[0]).toMatchObject({gold:-36000,balance:-36000})
 })
 it('na tela compacta pondera taxas por segundos sem inventar totais ou progresso',()=>{
  let p=start()
  for(let t=0;t<=3600;t+=60)p=apply(p,t,{xp:null,balance:null,loot:null,care:null,capture:null,
   goldRate:t<=1200?90000:120000, xpRate:5200000,revive:null,bonuses:''})
  const s=p.sessions[0]
  expect(s).toMatchObject({gold:110000,xpRate:5200000,xp:null,balance:null,revive:null,gain:null,bonuses:''})
  expect(s.note).toContain('estimado')
 })
 it('se só houver loot e custos exatos, reconstrói saldo pela diferença',()=>{
  expect(hour(start(),0,{balance:null}).sessions[0]).toMatchObject({balance:180000,gold:180000})
 })
 it('não preenche campos ausentes e rejeita uma baixa de itens cumulativos',()=>{
  const p=apply(start(),0)
  expect(apply(p,60,{ultra:1}).lostIntervals).toBe(1)
  const next=apply(apply(p,60,{ultra:null}),120)
  expect(next.accumulated.ultra).toBeNull()
 })
 it.each([[150,151],[250,251]])('impede que a mudança %d → %d contamine o comparativo',(from,to)=>{
  let p=start()
  for(let t=0;t<=3600;t+=100)p=apply(p,t,{level:t<2400?from:to})
  expect(p.sessions[0]).toMatchObject({mode:'misto',reviveKind:'misto',level:from,verified:false})
 })
 it('mudança de bônus exige revisão mesmo quando o nível permanece',()=>{
  let p=start()
  for(let t=0;t<=3600;t+=100)p=apply(p,t,{bonuses:t<2400?'VIP':'VIP + Shiny'})
  expect(p.sessions[0]).toMatchObject({mode:'misto',verified:false})
 })
})

describe('Janelas em segundo plano registradas fora do piloto',()=>{
 it('não perde a referência se o mesmo quadro chegar repetidamente por mais de 150s',()=>{
  const first=apply(apply(start(),0),30)
  let p=first
  for(const t of [40,120,200,350,800,3640]){
   p=ingest(p,{...sample(30),at:t0+t*1000},profile)
   expect(p.baseline).toEqual(first.baseline)
   expect(p.recoveries).toHaveLength(0)
   expect(p.elapsed).toBe(30)
  }
  p=apply(JSON.parse(JSON.stringify(p)),3650)
  expect(p.recoveries).toHaveLength(1)
  expect(p.recoveries![0]).toMatchObject({
   from:t0+30000,to:t0+3650000,seconds:3620,kills:362,route:'Santuário Feérico',pokemon:'Gengar',
   xp:1810000,balance:181000
  })
  expect(p.sessions).toEqual([])
  expect(p.index).toBe(0)
  expect(p.elapsed).toBe(30)
  expect(p.accumulated).toEqual(first.accumulated)
  expect(p.baseline).toEqual(sample(3650))
 })
 it('período longo com avanço parcial guarda somente o que o relógio da caça contou',()=>{
  let p=apply(start(),0)
  p=ingest(p,{...sample(80),at:t0+600000,balance:69000},profile)
  expect(p.recoveries?.[0]).toMatchObject({from:t0,to:t0+600000,seconds:80,kills:8,balance:-1000})
  expect(p.elapsed).toBe(0)
  expect(p.accumulated.kills).toBe(0)
 })
 it('uma diferença recuperada não entra no próximo bloco nem é contada novamente',()=>{
  let p=apply(start(),0)
  p=apply(p,400)
  expect(apply(p,400)).toBe(p)
  p=apply(p,401,{...sample(400),at:t0+401000})
  expect(p.recoveries).toHaveLength(1)
  p=hour(p,400)
  expect(p.recoveries).toHaveLength(1)
  expect(p.sessions).toHaveLength(1)
  expect(p.sessions[0]).toMatchObject({minutes:60,end:360,xp:1800000,balance:180000})
  expect(p.sessions[0].pause).toBeCloseTo(400/60)
  expect(p.index).toBe(1)
 })
 it('mantém compatibilidade com v2.1 e não estima valores usando taxas horárias',()=>{
  const p=apply(start(),0)
  delete p.recoveries
  const next=apply(p,420,{balance:null,xp:null,xpRate:2500000,goldRate:125000,source:'windows'})
  expect(next.recoveries?.[0]).toMatchObject({balance:null,xp:null,kills:42})
  expect(next.elapsed).toBe(0)
  expect(p.recoveries).toBeUndefined()
 })
 it('pausa confirmada impede recuperar um intervalo qualificado somente por relógio',()=>{
  const p=apply(apply(start(),0),600,{active:false})
  const returned=apply(p,900)
  expect(returned.baseline).toEqual(sample(900))
  expect(returned.recoveries).toEqual([])
  expect(apply(returned,910)).toMatchObject({elapsed:10,accumulated:{kills:1}})
 })
 it.each([
  ['outra conta',{account:'secundaria'}],
  ['outra espécie',{pokemon:'Blaziken'}],
  ['outra rota',{route:'Mina de Ferro'}],
  ['nível regredindo',{level:144}],
  ['contador de recursos reiniciado',{care:1}],
  ['contador de XP reiniciado',{xp:0}],
  ['abates reiniciados',{kills:10}],
  ['tempo reiniciado',{seconds:10}],
  ['quantidade impossível de capturas',{caught:100}],
  ['avanço do relógio maior que o tempo real',{seconds:2500}],
  ['abates incompatíveis com a duração',{kills:1290}],
  ['tempo sem abate',{kills:300,caught:0}],
 ] as [string,Partial<Sample>][])('não recupera em caso de %s',(_,change)=>{
  const p=apply(apply(start(),0),600,change)
  expect(p.recoveries).toEqual([])
  expect(p.elapsed).toBe(0)
 })
 it('trata múltiplas lacunas sem sobrepor abates e corta o histórico mais antigo',()=>{
  let p=apply(start(),0)
  for(let i=1;i<=100;i++)p=apply(p,i*180)
  expect(p.recoveries).toHaveLength(96)
  const rows=p.recoveries!
  expect(rows[0].from).toBe(t0+4*180000)
  expect(rows.at(-1)!.to).toBe(t0+100*180000)
  expect(rows.every((r,i)=>i===0||rows[i-1].to===r.from)).toBe(true)
  expect(new Set(rows.map(r=>r.id)).size).toBe(96)
  expect(p.accumulated.kills).toBe(0)
  expect(p.index).toBe(0)
 })
})
