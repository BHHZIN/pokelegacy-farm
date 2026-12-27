export function shinyWindow(bonuses=''){
 const labels=bonuses.replaceAll(',','.').split('·').map(t=>t.trim())
 const multiplier=(re:RegExp)=>Number(labels.map(t=>re.exec(t)?.[1]).find(Boolean)??1)
 if(!labels.some(t=>/shiny/i.test(t)))return null
 const rate=multiplier(/^Shiny ([\d.]+)x$/i)*multiplier(/^([\d.]+)x Shiny GLOBAL$/i)*multiplier(/^Shiny evento ([\d.]+)x$/i)
 return Number.isFinite(rate)&&rate>=1?Math.ceil(400/rate):null
}
