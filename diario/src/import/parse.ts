/** Parsers never store an original print or a pasted report. All results are drafts. */
export type Drop = { name: string; count: number; gold: number | null }
export type ReviveKind = 'Revive' | 'Super Revive' | 'Hyper Revive' | 'misto'
export type Origin = 'session' | 'wealth' | 'stock' | 'missions' | 'shiny'
export function fold(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[−–—]/g,'-').replace(/[\s\u200b]+/g,' ').trim()
}

export function identify(raw: string): Origin {
  const s = fold(raw)
  if (/missao|missoes|contrato de caca|legacy pass|tarefa diaria|avistamento em|dever diario/.test(s) && !/saldo da cacada/.test(s)) return 'missions'
  if (/legacy log|brokes|bolas quebradas|encontros shiny/.test(s) && !/saldo da cacada/.test(s)) return 'shiny'
  if (/saldo da cacada|xp ganha|loot recolhido|pokemon derrotados|analisador/.test(s)) return 'session'
  if (/mercado global|menor preco|mediana de vendas|media vendida|anuncios|valor de mercado/.test(s)) return 'wealth'
  if (/mochila|inventario|estoque|ultra ball|hiper pocao|revive/.test(s)) return 'stock'
  return 'session'
}

// Brazilian grouping and decimal marks. Accept K/M abbreviations as estimates only.
export function amount(raw?: string): number | null {
  if (!raw) return null
  const src = fold(raw).replace(/\s/g, '').replace(/r?\$/, '')
  if (!/^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,3})?[km]?$/.test(src)) return null
  const scale = src.endsWith('m') ? 1e6 : src.endsWith('k') ? 1e3 : 1
  const value = Number(src.replace(/\./g, '').replace(',', '.').replace(/[km]$/, '')) * scale
  return Number.isFinite(value) && Math.abs(value) < Number.MAX_SAFE_INTEGER ? value : null
}

const integer = '(?:\\d{1,3}(?:\\.\\d{3})+|\\d+)(?![\\d.,])'
const value = '([+-]?\\s*(?:r?\\$\\s*)?[+-]?\\s*(?:\\d{1,3}(?:\\.\\d{3})+|\\d+)(?:,\\d{1,3})?(?:[km]\\b)?)(?![\\d.,])'
const revives = ['Revive','Super Revive','Hyper Revive'] as const

function duration(text: string): number | null {
  const clock = text.match(/\bsessao\s*[:·-]?\s*(\d+):(\d{2}):(\d{2})\b/)
    || text.match(/^(\d+):(\d{2}):(\d{2})\s+(?:proximo nivel|xp total|por hora)/)
  if (!clock || +clock[2] > 59 || +clock[3] > 59) return null
  const total = +clock[1] * 3600 + +clock[2] * 60 + +clock[3]
  return Number.isSafeInteger(total) && total > 0 ? total / 60 : null
}

function parseDrops(raw: string) {
  const text = raw.replace(/\s+/g,' ').trim()
  const segments = text.split(/loot recolhido\s*[R$ ]*[\d.,]+(?:[kK])?\b/i)
  if (segments.length < 2) return []
  const section = segments[segments.length-1]
    .replace(/^[^A-Za-zÀ-ž]+/, '')
    .split(/(?:Derrotados\s+\d|Hist[oó]rico da rota|Cura e revive|Capturas?\b|Contratos da hunt)/i)[0]
  const drops: Drop[] = []
  const matcher = /([\p{L}][\p{L}'’ -]{0,52}?)\s*[×xX]\s*([\d.]+)\s*(?:R?\$\s*([\d.,]+))?/gu
  for (const match of section.matchAll(matcher)) {
    const count = amount(match[2])
    if (count !== null && count > 0 && Number.isInteger(count)) {
      drops.push({ name: match[1].trim(), count, gold: amount(match[3]) })
    }
  }
  return drops
}

export function parseReport(raw: string) {
  const s = fold(raw)
  const read = (param: string) => amount(s.match(new RegExp('\\b'+param+'\\s*[:·]?\\s*'+value))?.[1])
  const overview = s.split(/(?:^|\s)capturas\s+\d+|loot recolhido\s*\$\s*[\d.]+\s*[▾▼]/)[0]
  const counts = (param:string) => amount(overview.match(new RegExp('\\b'+param+'\\s*[:·]?\\s*('+integer+')'))?.[1])
  const issues: string[] = []
  const supplyText = s.split(/(?:contratos da hunt|status da hunt)/)[0]
  const units = (label:string) => {
    const hit = supplyText.match(new RegExp('\\b'+label+'\\s*[x×]\\s*('+integer+')'))
    return amount(hit?.[1])
  }
  const reviveCounts=revives.map((name,i)=>units(i===0?'(?<!super )(?<!hyper )(?<!hiper )revive':i===2?'h[yi]per revive':fold(name)))
  const kinds = revives.filter((_,i)=>reviveCounts[i]!==null && Number(reviveCounts[i])>0)
  const reviveKind: ReviveKind | undefined = kinds.length > 1 ? 'misto' : kinds[0]
  const revive = reviveCounts.every(n=>n===null) ? null : reviveCounts.reduce<number>((t,n)=>t+(n??0),0)
  if (reviveKind==='misto') issues.push('Mais de uma faixa de Revive. Separe os trechos para comparar as rotas.')
  const minutes = duration(s)
  const kills = counts('pokemons? derrotados') ?? counts('derrotados') ?? amount(s.match(/⚔\s*([\d.]+)/)?.[1])
  const caught = counts('pokemons? capturados') ?? amount(s.match(/◓\s*([\d.]+)/)?.[1])
  const xp = read('xp ganha') ?? read('xp total')
  const xpRate = read('xp\\s*\\/\\s*h(?=\\s*[\\d.]+\\s+loot\\s*\\/)') ?? read('xp\\s*\\/\\s*h')
  const gold = read('saldo da cacada\\s*\\/\\s*h') ?? read('saldo da cacada(?=\\s*[+-]?\\s*\\$[\\d.,km]+\\/h)')
  // A compact line such as "Loot recolhido $127k/h" must never become a session total.
  const sessionOnly = s.replace(new RegExp(value+'\\s*\\/\\s*h\\b','g'), ' (taxa)')
  const total = (param:string) => amount(sessionOnly.match(new RegExp('\\b'+param+'(?!\\s*\\/)\\s*(?:i\\s*)?[:·]?\\s*'+value))?.[1])
  const balance=total('saldo da cacada')
  const loot=total('loot recolhido')
  const care=total('cura e revive')
  const capture=total('investido em captura') ?? total('captura')
  const absCare=care===null?null:Math.abs(care)
  const absCapture=capture===null?null:Math.abs(capture)
  const ultra=units('ultra ball'), legacy=units('legacy ball'), hyper=units('hiper pocao')
  const drops=parseDrops(raw)
  if(minutes===null) issues.push('Informe a duração da sessão. O tempo até o próximo nível não conta.')
  if(kills===null) issues.push('Falta o número de abates.')
  if(caught===null && /pokemons? capturados/.test(s)) issues.push('Quantidade de capturas ilegível. Verifique se há um zero no lugar da letra O.')
  if(ultra===null || hyper===null || revive===null) issues.push('Há suprimentos sem contagem. Confira as seções expandidas antes de estimar a autonomia.')
  if([loot,care,capture,balance].includes(null)) issues.push('Extrato incompleto. Confira os totais de loot, cura, captura e saldo.')
  if(loot!==null && absCare!==null && absCapture!==null && balance!==null && Math.abs(loot-absCare-absCapture-balance)>1)
    issues.push('O saldo está diferente de loot menos cura e captura. Revise os valores.')
  if(caught!==null && kills!==null && caught>kills) issues.push('Há mais capturas que abates.')
  if(s.match(/[\d.,][km]\b/)) issues.push('O texto contém números arredondados. Prefira os totais do extrato completo.')
  return {minutes,kills,caught,xp,xpRate,gold,balance,loot,care:absCare,capture:absCapture,ultra,legacy,hyper,revive,reviveKind,drops,issues}
}
