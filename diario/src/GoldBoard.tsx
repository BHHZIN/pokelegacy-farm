import type {Profile} from './model'
import {fmt} from './data'
import {stamp} from './observations'
import {destinations,routingSignal} from './routePlanner'
import {duration} from './goldTests'
const clock=(s:number)=>Math.floor(s/60)+'min '+String(s%60).padStart(2,'0')+'s'
export function GoldBoard({p}:{p:Profile}){
 const run=p.goldTests,signal=routingSignal(p),eco=signal?.economy
 const measured=run?.rows.map((x,i)=>({...x,...destinations[i],i})).filter(x=>x.seconds>0)
  .sort((a,b)=>(b.rate??-Infinity)-(a.rate??-Infinity))??[]
 const best=measured.find(x=>x.rate!=null)
 return <section className="card stack">
  <div className="between"><h2>Teste de rentabilidade</h2><span className="pill">Economia · 10 min por rota</span></div>
  {eco&&signal?<div className="stack"><div className="between"><b>{destinations[signal.route].name}</b>
   <span>{clock(eco.elapsed)} · {fmt(eco.gold)} gold líquidos</span></div>
   <progress style={{width:'100%',accentColor:'var(--accent)'}} aria-label="Tempo de teste" value={Math.min(eco.elapsed,duration)} max={duration}/>
   <small>{eco.elapsed>=duration?'Amostra concluída. O Gardevoir avalia a próxima rota no ciclo seguro.':'Faltam '+clock(duration-eco.elapsed)+' de caça com abates e saldo confirmado.'}</small></div>:
   <p>{p.autoRoutes===false?'Ative a escolha por nota para iniciar.':'Aguardando avanço na coleta livre, com os bônus e o saldo do Analisador visíveis.'}</p>}
  {best&&<b>{best.rate!>0?'Melhor saldo até agora':best.rate===0?'Melhor resultado até agora':'Menor perda até agora'} · {best.name} · {fmt(best.rate)} gold/h</b>}
  {!!measured.length&&<div className="scroll"><table>
   <thead><tr><th>Rota</th><th>Pokémon</th><th>Tempo medido</th><th>Abates</th><th>Saldo</th><th>Gold/h</th></tr></thead>
   <tbody>{measured.map(x=><tr key={x.i}><td>{x.name}</td><td>{x.lead}</td><td>{clock(x.seconds)}</td><td>{fmt(x.kills)}</td><td>{fmt(x.net)}</td><td>{x.rate==null?'Medindo':fmt(x.rate)}</td></tr>)}</tbody>
  </table></div>}
  <small>{run?'Rodada iniciada em '+stamp(run.start)+'. ':''}Compara até três rotas primeiro. Se nenhuma der lucro, testa as demais disponíveis. A cada duas horas ou mudança de bônus ou faixa de Revive, começa uma nova rodada. Não soma vendas da cidade nem preços de shinies.</small>
 </section>
}
