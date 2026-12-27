import { describe,expect,it } from 'vitest'
import { amount, parseReport, identify } from './parse'
import { buildDraft, patchForSession, reviewFields } from './draft'
import { parseLegacy, legacyKeys, similarSession } from './legacy'
import { cropRegion, expired, REVIEW_MS } from './ocr'

const report='SESSÃO 00:01:44 PRÓXIMO NÍVEL 00:07:25 XP TOTAL 235k XP/H 8M ⚔ 14 ◓ 0 ⚡ 23% Por hora 8M XP/h ▾ XP/h 8.094.635 Loot/h $522.226 Cura e revive/h -$65.503 Loot líquido/h $456.722 Captura/h -$43.325 Saldo da caçada/h $413.396 Sessão $13.282 ▾ Pokémon derrotados 14 Pokémon capturados 0 XP ganha 235.410 Loot recolhido $15.187 Cura e revive -$1.905 Loot líquido i $13.282 Investido em captura i -$1.260 Saldo da caçada $12.022 Capturas 0 ▸ Cura e revive -$1.905 ▾ Hiper Poção x21 -$1.155 Revive x3 -$750 Captura -$1.260 ▾ Ultra Ball x14 -$1.260 Loot recolhido $15.187 ▾ Mind Crystal x35 $8.750 Heart Stone x2 $5.000 Comb x5 $500 Future Orb x29 $449 Rubber Ball x529 $264 Enchanted Gem x447 $223 Derrotados 14 ▸'

describe('Analisador',()=>{
  it('distingue valores totais de taxas exibidas e preserva segundos',()=>{
    const p=parseReport(report)
    expect(p).toMatchObject({gold:413396,xpRate:8094635,loot:15187,care:1905,capture:1260,balance:12022,xp:235410,kills:14,caught:0,ultra:14,hyper:21,revive:3,reviveKind:'Revive'})
    expect(p.minutes).toBeCloseTo(104/60)
    expect(p.drops).toHaveLength(6)
    expect(p.drops[0]).toEqual({name:'Mind Crystal',count:35,gold:8750})
    const record=patchForSession(buildDraft(145,p),p.drops,p.minutes)
    expect(record.minutes).toBe(p.minutes)
    expect(record.items?.[5]).toEqual({name:'Enchanted Gem',qty:447})
    expect(record.gold).toBe(p.gold)
  })
  it('lê contador negativo e números compactos sem inventar totais',()=>{
    expect(parseReport('00:10:00 PRÓXIMO NÍVEL 00:02:00 XP TOTAL 16k XP/H 5,2M Loot recolhido $127k/h Cura e revive -$19k/h Investido em captura -$20k/h Saldo da caçada -$7,8k/h'))
      .toMatchObject({minutes:10,loot:null,capture:null,care:null,balance:null,gold:-7800,xpRate:5200000})
    expect(amount('−$3.141.592,25')).toBe(-3141592.25)
    expect(amount('1.89.2')).toBeNull()
    expect(amount('3,1M')).toBe(3100000)
    expect(amount('5.6')).toBeNull()
  })
  it('deixa em branco dados cortados e não usa o tempo até o próximo nível',()=>{
    const p=parseReport('PRÓXIMO NÍVEL 00:14:11 XP ganha 12.000 Cura e revive $0')
    expect(p).toMatchObject({minutes:null,care:0,ultra:null,legacy:null,capture:null,loot:null,kills:null,revive:null,caught:null})
    expect(parseReport('SESSÃO 00:60:15').minutes).toBeNull()
    expect(parseReport('Captura/h -$18.000').capture).toBeNull()
  })
  it('separa faixas de Revive e reconhece uma mistura',()=>{
    expect(parseReport('Super Revive ×18')).toMatchObject({revive:18,reviveKind:'Super Revive'})
    expect(parseReport('Hyper Revive x4 Revive x2 Super Revive x1')).toMatchObject({revive:7,reviveKind:'misto'})
  })
  it('bloqueia divergências de valores, números negativos de itens e contagem inválida',()=>{
    const p=parseReport(report)
    const fields={...buildDraft(145,p),target:'15',balance:'50.000',revive:'-2'}
    expect(Object.keys(reviewFields(fields).errors)).toEqual(expect.arrayContaining(['balance','target','revive']))
    expect(()=>patchForSession(fields,[])).toThrow()
    expect(reviewFields({...fields,start:'80'}).errors.end).toBeTruthy()
    expect(patchForSession({...buildDraft(145,p),balance:'',gold:''},[]).balance).toBe(12022)
  })
  it('sugere o formulário de revisão adequado',()=>{
    expect(identify(report)).toBe('session')
    expect(identify('Legacy Log · Encontros shiny')).toBe('shiny')
    expect(identify('Mochila Hiper Poção')).toBe('stock')
    expect(identify('Mercado global')).toBe('wealth')
    expect(identify('Missões do Passe')).toBe('missions')
  })
})

describe('migração',()=>{
  const valid={date:'29/02/2024',account:'Principal',route:'Mina de Ferro',note:'A',minutes:20,start:400,end:480,target:null,seen:0,gold:-34,lc:12,spent:4}
  it('preserva o rótulo de cada perfil, ausência de hora, nível e XP e unidades históricas',()=>{
    const p=parseLegacy(JSON.stringify([valid,{...valid,account:'Perfil 2'},{...valid,date:'29/02/2026'},{...valid,end:30},{...valid,target:100}]))
    expect(p.profiles).toEqual(['Principal','Perfil 2'])
    expect(p.problems).toHaveLength(3)
    expect(p.rows[0].session).toMatchObject({gold:-34,lc:12,spent:4,date:'2024-02-29',target:null,level:null,xp:null,seen:0,mode:'desconhecido'})
    expect(()=>parseLegacy('{}')).toThrow()
    expect(()=>parseLegacy('{')).toThrow()
  })
  it('detecta reimportação e distingue ocorrências idênticas',async()=>{
    const first=parseLegacy(JSON.stringify([valid,valid])).rows
    const keys=await legacyKeys(first)
    expect(keys[0]).not.toEqual(keys[1])
    expect(await legacyKeys(first)).toEqual(keys)
    expect(similarSession(first[0].session,first[1].session)).toBe(true)
  })
})

describe('privacidade de imagens',()=>{
  it('expira a partir do prazo absoluto mesmo após suspensão',()=>{
    const limit=123+REVIEW_MS
    expect(expired(limit,limit-1)).toBe(false)
    expect(expired(limit,limit)).toBe(true)
    expect(expired(limit,123+16*60*1000)).toBe(true)
    expect(expired(null,limit)).toBe(false)
  })
  it('recorta somente a região escolhida em qualquer direção sem sair da imagem',()=>{
    expect(cropRegion(0.75,0.5,-1,1.3)).toEqual({x:0,y:0.5,w:0.75,h:0.5})
  })
})
