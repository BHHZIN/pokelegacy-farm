import {GoldBoard} from './GoldBoard'
import type {Profile,ViewProps} from './model'
import {routeTable,routingSignal} from './routePlanner'
import {recommendation} from './policy'
import {fmt} from './data'
import {stamp} from './observations'

export function RouteBoard({p,update}:{p:Profile;update:ViewProps['update']}){
 const now=Date.now(),signal=routingSignal(p,now),mode=recommendation(p,now)
 const rows=routeTable(p,now).sort((a,b)=>(b.score??-1)-(a.score??-1))
 const active=p.autoRoutes!==false
 const sync=p.contracts&&p.contracts.at<=now&&now-p.contracts.at<150000
 const status=!active?'Somente desvios de missão':!signal?'Aguardando avanço na coleta livre':
  !sync?'Aguardando Gardevoir':rows[1].score==null?'Medindo rotas para comparar':'Notas enviadas ao Gardevoir'
 const testing=mode.mode==='economy'
 return <>{testing&&<GoldBoard p={p}/>}<section className="card stack">
  <div className="between"><h2>Escolha de rota</h2>
   <button aria-pressed={active} onClick={()=>update({autoRoutes:!active})}>{active?'Desativar escolha por nota':'Ativar escolha por nota'}</button></div>
  <div className="row"><b>{status}</b><span className="pill">{mode.label} · {mode.weights.join(' / ')}</span>
  {p.contracts&&<small>Contratos lidos em {stamp(p.contracts.at)}</small>}</div>
  {!testing&&<><div className="between"><b>{signal?.emergency?.loss?'Prejuízo confirmado':'Proteção contra prejuízo'}</b>
   <button aria-pressed={p.emergencyEnabled!==false} onClick={()=>update({emergencyEnabled:p.emergencyEnabled===false})}>{p.emergencyEnabled===false?'Ativar emergência':'Desativar emergência'}</button></div>
  <small>Na coleta livre, após 5 min medidos e 10 abates com saldo negativo, a emergência pode antecipar a troca. Usa trechos recentes de até duas horas com os mesmos bônus. Prioriza lucro observado, depois testes com missão ou material. Sem lucro conhecido após os testes, prefere a menor perda. Os contratos continuam ativos.</small></>}
  <div className="scroll"><table><thead><tr><th>Rota e equipe</th><th>Tempo</th><th>Gold líquido/h</th><th>Teste · gold/h</th><th>Shiny · gold</th><th>Brokes</th><th>Bolas/h</th><th>Missão</th><th>Nota</th></tr></thead>
   <tbody>{rows.map(x=><tr key={x.name}><td><b>{x.name}</b><small>{x.lead}{x.index===signal?.route?' · atual':''}</small></td>
    <td>{fmt(x.minutes,1)} min</td><td>{x.rate==null?'—':fmt(x.rate)}</td>
    <td>{x.trialRate==null?'—':fmt(x.trialRate)}<small>{fmt(x.trialMinutes,1)} min</small></td>
    <td>{x.species}<small>{x.price==null?'Sem preço recente':fmt(x.price)}</small></td>
    <td>{x.progress==null?'—':fmt(100*x.progress,1)+'%'}</td><td>{x.frequency==null?'—':fmt(x.frequency,1)}</td><td>{!sync?'—':x.goal?'Ativa':'Sem alvo'}</td>
    <td><b>{x.score==null?'Em coleta':fmt(x.score,1)}</b></td></tr>)}</tbody></table></div>
  {testing?<small>O histórico abaixo ajuda a ordenar os testes. A comparação de Economia usa o saldo real da rodada acima. Os contratos continuam ativos.</small>:<small>Fora da emergência, após 30 min na base, o Gardevoir compara as notas a cada 15 min. Uma troca exige vantagem de 15%. Missões mantêm a janela de até 15 min após 45 min na base. Mantenha contratos e desvios ligados na extensão.</small>}
  <details><summary>Como a nota é calculada</summary><p>Usamos o saldo do Analisador dividido pela duração observada nos últimos sete dias. Exigimos 15 min com a mesma equipe, bônus e faixa de Revive. As vendas da cidade ficam fora da nota para não repetir o loot.</p>
  <p>O componente shiny compara anúncios em gold de até 24 horas e progresso até o MAX. Com pelo menos uma hora de rastreio em duas rotas, também considera a frequência de bolas lançadas por espécie. Preço não é receita e brokes não são probabilidade. A última parcela da nota considera objetivos ativos. Os resultados orientam a escolha entre equipes disponíveis.</p></details>
 </section></>
}
