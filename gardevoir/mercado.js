// Lê exclusivamente anúncios já renderizados no Mercado Global, sem abrir telas.
(()=>{
 'use strict';
 const visible=e=>!!e?.getClientRects().length&&getComputedStyle(e).visibility==='visible';
 const clean=s=>String(s||'').trim().replace(/\s+/g,' ');
 const single=(root,selector)=>{
  const list=[...root.querySelectorAll(selector)].filter(visible);
  return list.length===1?list[0]:null;
 };
 function readOffers(root,grouped=false){
  const seen=new Map();
  function add(name,node){
   if(!node)return;
   const species=clean(name).replace(/^(?:✦\s*)?(?:Shiny\s+)?/i,'').replace(/\s+Shiny$/i,'');
   if(!/^[\p{L}][\p{L}0-9.'’♀♂: -]{0,44}$/u.test(species))return;
   const amount=clean(node.textContent);
   const gold=/^\$\s*/.test(amount);
   const coin=node.matches('.is-coin')||node.matches('.mgg-mrow-price,.mgg-price > b')&&node.querySelector('img,.mkt-ico-img,[title*="Legacy Coin"]');
   if(gold&&coin||!gold&&!coin||node.matches('.is-cash')&&!gold)return;
   const digits=amount.replace(/^\$\s*/,'').replace(/\s*LC$/i,'');
   if(!/^(?:\d{1,3}(?:\.\d{3})+|\d+)$/.test(digits))return;
   const price=Number(digits.replaceAll('.',''));
   if(!Number.isSafeInteger(price)||price<=0)return;
   const currency=gold?'GOLD':'LC', key=species+'|'+currency;
   if(!seen.has(key)||price<seen.get(key).price)seen.set(key,{species,price,currency});
  }
  if(grouped){
   // O mínimo do grupo mistura variantes na vitrine padrão. Só ler com o filtro comprovado.
   const filter=single(root,'.mgl-monfilters select[data-mkshinysel]');
   if(filter?.value!=='only'||clean(filter.selectedOptions[0]?.textContent)!=='Só Shiny')return [];
   if(single(root,'input[data-mksearch]')?.value!=='')return [];
   const heads=single(root,'.mgg-thead');
   if(!heads||!clean(heads.textContent).includes('Menor preço'))return [];
   for(const row of root.querySelectorAll('.mgg-tbody button.mgg-row[data-mkgroup]')){
    if(visible(row))add(single(row,'.mgg-item > b')?.textContent,single(row,'.mgg-price > b'));
   }
   return [...seen.values()];
  }
  for(const card of root.querySelectorAll('.mgl-card')){
   if(!visible(card)||!single(card,'.mgl-card-flag.is-shiny'))continue;
   add(single(card,'.mgl-card-name')?.textContent,single(card,'.mgl-card-price .mkt-price'));
  }
  for(const panel of root.querySelectorAll('.mgg-panel:not([data-mkpanel-wait])')){
   const header=single(panel,'.mgg-head h3')?.cloneNode(true);
   if(!header)continue;
   header.querySelectorAll('.mgg-head-tier').forEach(n=>n.remove());
   for(const row of panel.querySelectorAll('.mgg-mrow.is-shiny[data-mkselect]')){
    if(visible(row))add(header.textContent,single(row,'.mgg-mrow-price'));
   }
  }
  // Quando existe só um anúncio, o mercado omite a lista e abre a ficha.
  // Exigir o marcador do Pokémon e ler o preço, nunca "faltam" ou a carteira.
  for(const detail of root.querySelectorAll('.mgg-body.is-mon.is-single .mgg-mondetail')){
   if(!visible(detail))continue;
   const name=clean(single(detail,'.mmd-head .mmd-name')?.textContent);
   if(!/✨$/.test(name))continue;
   add(name.slice(0,-1),single(detail,'.mmd-buy .mmd-price .mkt-price'));
  }
  return [...seen.values()];
 }
 let last='',busy=false,scanning=false;
 // Mundo isolado da própria extensão, sem mensagens da página ou acesso ao pareamento.
 globalThis.gardevoirMarket=Object.freeze({
  readOffers,
  pause(value){scanning=value;last=''}
 });
 async function read(){
  if(scanning||busy||!chrome.runtime?.id)return;
  busy=true;
  try{
   const root=single(document,'.mercado-global');
   if(!root){last='';return}
   const account=clean(single(document,'.gba-plate')?.getAttribute('aria-label')).split('. Seu perfil')[0].split('. Nível')[0];
   if(!account)return;
   const offers=readOffers(root);
   const fingerprint=JSON.stringify([account,offers]);
   if(!offers.length||fingerprint===last)return;
   for(let i=0;i<offers.length;i+=20){
    const response=await chrome.runtime.sendMessage({type:'strategy',account,offers:offers.slice(i,i+20)});
    if(!response?.ok)return;
   }
   last=fingerprint;
  }catch{/* Repetir somente a leitura no próximo pulso. */}
  finally{busy=false}
 }
 setInterval(read,3000);
})();
