import { describe, expect, it, vi } from 'vitest'
import { createProfile, diffSession, initial, isSimilar, load, save, validate } from './data'
import { newSession, type Profile, type Session } from './model'
import { activeWeights, byRoute, evaluate, rates, records, scores, readiness } from './strategy'

const goals = [100_000, 1, 1_000_000, 10]
function pilot(a = 90, b = 90) {
  const p = createProfile('Principal')
  // Uma sessão por hora, invertendo a ordem de saída no segundo par.
  const add = (pair: number, candidate: boolean, score: number) => {
    const route = candidate ? p.strategy.candidate : p.strategy.baseRoute
    p.sessions.push(newSession(p, {
      date: new Date(Date.UTC(2026, 11, 26, p.sessions.length)).toISOString(),
      route, pair, pokemon: candidate ? 'Blaziken' : 'Gengar 2/5',
      verified: true, bonuses: 'VIP', level: 145, mode: 'online',
      minutes: 60, start: 0, end: 400, gain: 1_000 * score, jackpot: 0,
      brokeDelta: score, goalMax: 10_000, xp: 10_000 * score, progress: score / 10,
    }))
  }
  add(1, false, 100); add(1, true, 100)
  add(2, true, a); add(2, false, 75)
  add(3, false, 75); add(3, true, b)
  return p
}

describe('Pesos e notas por hora', () => {
  it('aplica ajustes temporários com motivo até o fim do último dia', () => {
    const strategy = { ...pilot().strategy, weights: [50, 35, 15], until: '2026-12-28', reason: 'Evento' }
    expect(activeWeights(strategy, '2026-12-28')).toEqual([50, 35, 15])
    expect(activeWeights(strategy, '2026-12-29')).toEqual([60, 25, 15])
    expect(activeWeights({ ...strategy, reason: '  ' }, '2026-12-27')).toEqual([60, 25, 15])
  })

  it('desconta o maior achado, usa o tempo com as paradas e divide a progressão em duas partes', () => {
    const p = pilot()
    const s = { ...p.sessions[0], minutes: 45, pause: 15, gain: 125_000,
      jackpot: 25_000, xp: 2_000_000, progress: 0 }
    expect(rates(p, s)).toMatchObject({ low: 100_000, full: 125_000, pct: 1 })
    expect(scores(p, s, goals, [60, 25, 15])).toMatchObject({
      low: 100, full: 115, eco: 60, shiny: 25, power: 15,
    })
    expect(scores(p, { ...s, progress: null }, goals, [60, 25, 15])).toBeNull()
  })

  it('preserva a decisão ao mudar a unidade de gold ou adicionar uma terceira rota', () => {
    const p = pilot()
    const old = evaluate(p)
    p.sessions.forEach(s => { s.gain = s.gain! / 1000 })
    p.sessions.push({ ...p.sessions[0], route: 'Outra', id: 'outra', gain: 999_999 })
    const next = evaluate(p)
    expect(next.results.map(r => r.advantage)).toEqual(old.results.map(r => r.advantage))
    expect(next.yes).toEqual(old.yes)
  })

  it('prioriza movimentos vinculados e não substitui uma cotação ausente por lucro manual', () => {
    const p = pilot()
    const s = p.sessions[0]
    p.economy.ledger.push({
      id: '1', sessionId: s.id, kind: 'drop', date: '2026-12-26', note: '',
      gold: 40, lc: 0, changes: [{ name: 'Sem cotação', qty: 1 }],
    })
    expect(rates(p, s)).toMatchObject({ ledger: true, low: null, high: null })
    expect(evaluate(p).ok).toBe(false)
    p.economy.ledger[0].changes = []
    expect(rates(p, s)).toMatchObject({ ledger: true, low: 40, high: 40 })
  })

  it('remove cada extremo da faixa de preço do raro quando há baixa liquidez', () => {
    const p = pilot()
    const s = p.sessions[0]
    p.economy.ledger.push({
      id: 'raro', sessionId: s.id, kind: 'drop', date: '2026-12-26', note: '',
      gold: 0, lc: 0, rare: true, changes: [{ name: 'Objeto raro', qty: 1 }],
    }, {
      id: 'restante', sessionId: s.id, kind: 'drop', date: '2026-12-26', note: '',
      gold: 100, lc: 0, changes: [],
    })
    p.economy.quotes.push({
      name: 'Objeto raro', price: 50, currency: 'gold', volume: 1,
      date: '2026-12-26', source: 'Oferta', floor: 10, comparable: false,
    })
    expect(rates(p, s)).toMatchObject({ full: 110, low: 100, high: 100 })
  })
})

describe('Piloto de três pares', () => {
  it('congela a média da primeira dupla para os dois testes sem alterar a configuração', () => {
    const p = pilot()
    p.sessions[0].gain = 90_000
    p.sessions[1].gain = 110_000
    const v = evaluate(p)
    expect(v.goals).toEqual(goals)
    expect(p.strategy.goals).toEqual([0, 0, 0, 0])
    expect(v.ok).toBe(true)
    expect(v.results.map(r => r.win)).toEqual([false, true, true])
    expect(v.yes).toBe(true)
    expect(v.message).toContain(p.strategy.candidate)
  })

  it('exige os 20% em cada teste, e não apenas na média', () => {
    const p = pilot(91, 89)
    const v = evaluate(p)
    expect(v.ok).toBe(true)
    expect(v.results.map(r => r.win)).toEqual([false, true, false])
    expect(v.yes).toBe(false)
    expect(v.message).toContain(p.strategy.baseRoute)
  })

  it('não recomenda a alternativa se o salto depender do jackpot', () => {
    const p = pilot()
    for (const s of [p.sessions[2], p.sessions[5]]) s.jackpot = 50_000
    expect(evaluate(p)).toMatchObject({ ok: true, yes: false })
  })

  it('preserva metas manuais mesmo quando a calibragem shiny foi zero', () => {
    const p = pilot()
    p.sessions[0].brokeDelta = p.sessions[1].brokeDelta = 0
    expect(evaluate(p).ok).toBe(false)
    p.strategy.goals[1] = 1
    expect(evaluate(p)).toMatchObject({ ok: true, yes: true, goals })
  })

  const cases: Array<[string, (p: Profile) => void]> = [
    ['dados ausentes', p => { p.sessions[2].gain = null }],
    ['referência nula', p => { Object.assign(p.sessions[3], { gain: 0, xp: 0, brokeDelta: 0, progress: 0 }) }],
    ['mudança de equipe', p => { p.sessions[5].pokemon = 'Gengar 3/5' }],
    ['mudança de alvo', p => { p.sessions[5].goalMax = 9100 }],
    ['faixa de Revive diferente', p => { p.sessions[2].level = 151 }],
    ['faixa mista', p => { p.sessions[5].reviveKind = 'misto' }],
    ['bônus diferente entre pares', p => { p.sessions[2].bonuses = p.sessions[3].bonuses = 'Novo' }],
    ['modo incompatível', p => { p.sessions[2].mode = 'offline' }],
    ['duração incorreta', p => { p.sessions[5].minutes = 59 }],
    ['horário sem hora', p => { p.sessions[3].date = '2026-12-26' }],
    ['sem confirmação', p => { p.sessions[2].verified = false }],
    ['sobreposição dentro do par', p => { p.sessions[2].pause = 1 }],
    ['sobreposição entre pares', p => { p.sessions[1].pause = 1 }],
    ['rota ausente', p => { p.sessions.pop() }],
    ['duplicação de rota no par', p => { p.sessions.push({ ...p.sessions[4], id: 'extra' }) }],
    ['registro acumulado', p => { p.sessions[2].cumulative = true }],
    ['exemplo inicial', p => { p.sessions[3].source = 'exemplo' }],
  ]
  it.each(cases)('marca como inconclusivo em caso de %s', (_, change) => {
    const p = pilot()
    change(p)
    const v = evaluate(p)
    expect(v.ok).toBe(false)
    expect(v.yes).toBe(false)
    expect(v.results.some(r => !!r.problem)).toBe(true)
  })
})

function readings(): [Session, Session] {
  const p = pilot()
  const first = { ...p.sessions[0], cumulative: true, minutes: 10, end: 36, xp: 600,
    balance: 1000, care: 100, ultra: 9, lc: null, items: [{ name: 'A', qty: 4 }] }
  const later = { ...first, id: 'later', minutes: 30, end: 60, xp: 1600, balance: 950,
    care: 300, ultra: 13, lc: 10, items: [{ name: 'A', qty: 10 }, { name: 'B', qty: 1 }] }
  return [first, later]
}

describe('Leituras acumuladas e histórico', () => {
  it('transforma totais em deltas, preserva o desconhecido e permite saldo negativo', () => {
    const [a,b] = readings()
    const s = diffSession(b,a)
    expect(s).toMatchObject({
      start: 36, end: 60, minutes: 20, xp: 1000, xpRate: 3000, balance: -50,
      care: 200, ultra: 4, lc: null, gold: -150, cumulative: false,
      verified: false, pair: null, gain: null, jackpot: null, progress: null,
      items: [{ name: 'A', qty: 6 }, { name: 'B', qty: 1 }],
    })
    expect(a.end).toBe(36)
    expect(b.xp).toBe(1600)
  })

  it('não reaproveita o começo nem as pausas do primeiro trecho', () => {
    const [a,b] = readings()
    a.pause = 2
    b.pause = 6
    const s = diffSession(b,a)
    expect(s.pause).toBe(4)
    expect(Date.parse(s.date)).toBe(Date.parse(a.date) + 12 * 60000)
  })

  it('bloqueia contadores reiniciados e condições incompatíveis', () => {
    const [a,b] = readings()
    const patches: Partial<Session>[] = [
      { xp: 500 }, { ultra: 8 }, { end: 1 }, { minutes: 9 }, { start: 1 },
      { route: 'Outra' }, { level: 151 }, { reviveKind: 'Super Revive' },
      { mode: 'offline' }, { pokemon: 'Aron' }, { bonuses: 'Dobro' },
    ]
    for (const patch of patches) expect(() => diffSession({ ...b, ...patch }, a)).toThrow()
  })

  it('detecta reinício na contagem de um mesmo item', () => {
    const [a,b] = readings()
    b.items = [{ name: 'A', qty: 2 }]
    expect(() => diffSession(b,a)).toThrow()
  })

  it('pondera pelo tempo com as paradas e exclui registros acumulados do agregado', () => {
    const p = pilot()
    const [a,b] = readings()
    p.sessions = [a, b, { ...diffSession(b,a), id:'a', pause: 10 },
      { ...p.sessions[0], id:'b', minutes: 30, gold: 1000, xp:null, xpRate:2000 }]
    expect(records(p)).toHaveLength(2)
    expect(byRoute(p)[0]).toMatchObject({ count: 2, min: 60, rate: 450, xpRate: 2000 })
    expect(isSimilar(a,{...a,id:'c'})).toBe(true)
    expect(isSimilar(a,b)).toBe(false)
  })
})

describe('Validação da cópia local', () => {
  it('só sugere expandir com reserva, três sessões abastecidas e saldo positivo',()=>{
    const p=pilot()
    expect(readiness(p)).toContain('Recomponha')
    p.economy.ledger=initial().profiles[0].economy.ledger
    expect(readiness(p)).toContain('Confirme')
    p.sessions.forEach(s=>s.supplied=true)
    expect(readiness(p)).toContain('Critérios atingidos')
    p.sessions[2].supplied=false
    expect(readiness(p)).toContain('Confirme')
  })
  it('preserva uma revisão anterior e rejeita gravações concorrentes na prévia', async () => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    })
    try {
      const d = initial()
      expect(await load()).toMatchObject({ revision: 0, data: null })
      expect(await save(d, 0)).toBe(1)
      const prev = d.profiles[0].name
      d.profiles[0].name = 'Atualizado'
      expect(await save(d, 1)).toBe(2)
      await expect(save(d, 1)).rejects.toThrow()
      expect((await load()).data?.profiles[0].name).toBe('Atualizado')
      expect((await load(1)).data?.profiles[0].name).toBe(prev)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('rejeita um perfil ativo inexistente ou mais de quatro perfis', () => {
    const d = initial()
    d.profiles.push(...['2','3','4'].map(name => createProfile(name)))
    expect(validate(d)).toBe(d)
    d.profiles.push(createProfile('5'))
    expect(() => validate(d)).toThrow()
    d.profiles.pop()
    d.active = 'perfil-desconhecido'
    expect(() => validate(d)).toThrow()
  })
  it('rejeita pesos fora dos limites mesmo somando cem e recusa IDs de sessão repetidos', () => {
    const d = initial()
    const p = d.profiles[0]
    p.strategy.weights = [50,35,15]
    expect(validate(d)).toBe(d)
    p.strategy.weights = [49,36,15]
    expect(() => validate(d)).toThrow()
    p.strategy.weights = [60,25,15]
    p.sessions.push({...p.sessions[0]})
    expect(() => validate(d)).toThrow()
  })
})
