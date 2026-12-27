import { brasilia, defaultTarget, elementOptions, fromBrasilia, localDate, missionKey, newMission, nextDay, normalize, timed } from './engine'
import { difficulties, type Mission, type Source } from './types'

function inferSource(text:string): Source {
 if (text.includes('legacy pass')||text.includes('passe')||text.includes('xp do pass'))return 'pass'
 if (/especime rarissimo|alvo reluzente|contrato shiny/.test(text))return 'special'
 if (/contrato|pesquisa de|cacada de/.test(text))return 'contract'
 if (/legacy log|avistamento|dominio/.test(text))return 'log'
 if (/jornada/.test(text))return 'journey'
 if (/calendario|recompensa diaria/.test(text))return 'calendar'
 if (/missao diaria|missao de (captura|abate)|diaria/.test(text))return 'daily'
 return 'event'
}
function integer(s?: string) {
 if(!s||!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(s))return undefined
 const n=Number(s.replaceAll('.',''))
 return Number.isSafeInteger(n)?n:undefined
}
function solo(lines:string[],pattern:RegExp) {
 const found=lines.map(s=>s.match(pattern)?.[1]?.trim()).filter((x):x is string=>!!x)
 return found.length===1&&found[0].length<=90?found[0]:''
}

/** Extraction produces a draft only. Never store an unstructured OCR dump. */
export function parseCard(raw:string, profileId:string, now=Date.now()):Mission {
 const lines=raw.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 const text=normalize(lines.join(' '))
 const source=inferSource(text)
 const m=newMission(profileId,source,now)
 const objective=/captur|especime rarissimo/.test(text)?'capture':/abate|derrot|alvo reluzente/.test(text)?'defeat':/usar|arremess|ball/.test(text)?'ball':null
 if(objective&&source!=='calendar'&&source!=='log'&&!(objective==='ball'&&['daily','contract','special'].includes(source)))m.objective=objective
 const known=text.includes('especime rarissimo')?'Espécime Raríssimo':text.includes('alvo reluzente')?'Alvo Reluzente':''
 m.title=solo(lines,/^(?:missão|título|nome|contrato|quest|desafio)\s*[:–-]\s*(.+)$/i)||known
 m.species=solo(lines,/^(?:espécie|alvo|pokémon)\s*[:–-]\s*(.+)$/i)
 m.route=solo(lines,/^(?:rota|local)\s*[:–-]\s*(.+)$/i)
 const stage=solo(lines,/^etapa\s*[:–-]?\s*(.+)$/i)
 if(stage)m.stage=stage.toUpperCase()
 const period=solo(lines,/^(?:temporada|ciclo)\s*[:–-]\s*(.+)$/i)
 if(period&&!timed(source))m.cycle=period
 const foundDate=text.match(/\b(\d\d)\/(\d\d)\/(\d{4})(?:\s+(\d\d:\d\d))?/)
 if (foundDate) {
  const date=foundDate[3]+'-'+foundDate[2]+'-'+foundDate[1]
  const at=fromBrasilia(date+'T'+(foundDate[4]||'00:00'))
  if(Number.isFinite(at)&&localDate(at)===date) {
    if(timed(source)){m.cycle=date;m.deadline=nextDay(date)}
    else if(foundDate[4]&&brasilia(at).endsWith(foundDate[4]))m.deadline=at
  }
 }
 if(source==='daily'){
  m.difficulty=difficulties.find(d=>text.includes(normalize(d)))||'Fácil'
  m.onlyOnline=m.difficulty==='Outland'
 }
 if(source==='contract'||source==='pass'){
  m.region=['Kanto','Johto','Hoenn','Sinnoh','Unova'].find(r=>text.includes(normalize(r)))||''
  m.element=elementOptions.find(t=>new RegExp('\\b'+normalize(t)+'\\b').test(text))||''
 }
 if(source==='pass'){
  m.premium=text.includes('premium')
  m.reward.passXp=integer(text.match(/([\d.]+)\s*xp do passe/)?.[1])??0
  if(m.objective==='ball')m.ball=['Ultra Ball','Legacy Ball','Super Ball','Premier Ball','Great Ball','Poké Ball'].find(n=>text.includes(normalize(n)))??''
 }
 // A card may also display paid rerolls. Only interpret an explicitly labeled prize as gold.
 m.reward.gold=integer(text.match(/(?:gold\s*[:+]?|(?:premio|recompensa)\s*:?\s*\$|\+\s*\$)\s*([\d.]+)/)?.[1])??0
 m.reward.lc=integer(text.match(/([\d.]+)\s*(?:legacy coins?|lc)\b/)?.[1])??0
 m.reward.xp=integer(text.match(/([\d.]+)\s*(?:xp|exp)\b(?! do passe)/)?.[1])??0
 const fractions=Array.from(text.replace(/\d{1,2}\/\d{1,2}\/\d{4}/g,'').matchAll(/([\d.]+)\s*\/\s*([\d.]+)/g))
 const done=fractions.length===1?integer(fractions[0][1]):undefined
 const total=fractions.length===1?integer(fractions[0][2]):undefined
 m.target=total??defaultTarget(m)
 if (done!==undefined&&done<=m.target) {
  m.progress=done
  m.status=done===m.target?'completed':'active'
 }else if(text.includes('resgatar')||text.includes('entregar')){m.status='completed';m.progress=m.target}
 return m
}

/** A repeat reading can suggest progress. Preserve previously reviewed rewards and identity. */
export function reviewCard(raw:string,profileId:string,list:Mission[],now=Date.now()) {
 const draft=parseCard(raw,profileId,now)
 const existing=list.find(x=>missionKey(x)===missionKey(draft))
 if(!existing||existing.claim||draft.status==='available'||existing.target!==draft.target||
    draft.progress<existing.progress||(draft.species&&normalize(existing.species)!==normalize(draft.species)))return draft
 return {...existing,progress:draft.progress,status:draft.status}
}
