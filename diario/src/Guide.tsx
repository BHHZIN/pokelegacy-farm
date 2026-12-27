import type {Page} from './Home'
import type {Profile} from './model'
import {ArrowRight, Radio, ChartNoAxesColumnIncreasing, CheckCircle2, Clock3, ShieldCheck} from 'lucide-react'
import {stages} from './liveEngine'
import {fmt} from './data'

export default function Guide({p,go}:{p:Profile;go:(dest:Page)=>void}) {
 const pilot=p.pilot
 const step=stages[pilot?.index??0]
 const cards:[Page,string,string,string][]=[
  ['profiles','1. Confira o perfil','Perfis e dados','Use o mesmo nome exibido no jogo. O seletor no rodapé da barra lateral muda de treinador. Somente o perfil escolhido coleta dados. O perfil inicial contém exemplos históricos.'],
  ['live','2. Comece a medir','Ao vivo','Use Iniciar piloto ou Retomar. Se aparecer Pausar, já está ligado. A primeira leitura é o ponto de partida. Só contam os intervalos em que avançam o tempo de caça e os abates do Pokémon e da rota esperados.'],
  ['stock','3. Confira a autonomia','Equipe e estoque','Em Conferir mochila, registre as quantidades atuais. Escolha uma sessão com gastos conhecidos. Primeiro limite estima quanto tempo falta até acabar um item ou restarem apenas 100 Ultra Balls. Reponha no jogo. Ao chegar ao nível 151, confira o Super Revive.'],
  ['missions','4. Aproveite a rota','Missões','Abra Fada de Hoenn ou Psíquico de Hoenn se esses contratos estiverem disponíveis no jogo. Registre o avanço e confira as diárias antes da virada de Brasília. Votos manuais mostra a espera estimada. O diário não aceita missões, vota ou resgata.'],
  ['routes','5. Revise os resultados','Rotas','No fim de cada hora, abra a sessão. Confira bônus, ganho de patrimônio, maior achado, XP e pontos de shiny. Só preencha 0 quando o valor for conhecido. Após seis trechos, o diário compara o ganho sem o maior achado de cada rota.'],
  ['shiny','6. Acompanhe a captura','Shinies','Em Nova leitura, informe os totais da espécie no Legacy Log. Se a ficha ainda não mostrar os brokes, deixe o campo vazio. Encontros e bolas quebradas são medidas diferentes.'],
  ['wealth','7. Atualize seu caixa','Patrimônio','Use Conferir saldo para ajustar os valores de referência. Em Movimento, associe custos, drops e vendas à sessão. Não adicione o saldo do Analisador se já registrou os itens separadamente.'],
  ['import','8. Preencha o que faltou','Importar','É opcional para a coleta. Cole texto do extrato, use Ler print ou Preencher. Se faltou sinal e você já salvou um intervalo, não importe a mesma sessão inteira por cima. Para migrar o diário antigo, escolha Diário antigo.']
 ]
 return <div className="stack">
  <section className="card stack">
   <div className="between"><h2><Radio/>Seu próximo passo</h2><span className="pill">{p.name} · Nível {p.level}</span></div>
   <p>{step?'Trecho '+((pilot?.index??0)+1)+'/6 · '+step.route+' com '+step.pokemon+'. '+(pilot?.enabled?'A medição está ligada. '+fmt(pilot.accumulated.kills)+' abates válidos neste trecho.':'Abra Ao vivo para iniciar ou retomar.'):'Piloto concluído. Revise os resultados em Rotas.'}</p>
   <div><button className="primary" onClick={()=>go(step?'live':'routes')}>{step?'Ver coleta':'Revisar piloto'} <ArrowRight/></button></div>
  </section>
  <section className="card stack"><h2>Uma extensão, várias estratégias</h2><p>Em Hoje ou Ao vivo, use Estratégia do perfil. Automático ajusta a análise com os sinais disponíveis. Equilibrada mantém 60/25/15. Economia, Shiny e Progressão aplicam um foco fixo. Personalizar abre os pesos e o prazo em Rotas. Cada perfil mantém a própria escolha.</p><p>A coleta livre guarda blocos de caça fora do piloto sem trocar o alvo do teste. Ela funciona enquanto o Diário estiver aberto e receber dados compatíveis. Pausar interrompe a coleta. Se você fechar sem pausar, o perfil ativo retoma a leitura ao reabrir. O programa não joga, não movimenta seu personagem nem altera o Brave.</p></section><section className="card stack"><h2><Clock3/>Enquanto você usa o PC</h2>
   <p>Deixe o Diário aberto. Pode minimizá-lo. No Brave, deixe o jogo em uma janela própria com a aba selecionada. Pode trabalhar em outra janela. Se usar outra aba na mesma janela, conecte a extensão. Ela só recebe números quando o jogo atualiza o painel.</p>
   <div className="inset stack">
    <div><b>Recebendo dados</b><p>Confira se “Abates do trecho” aumenta. “Última leitura” sozinha indica apenas comunicação.</p></div>
    <div><b>Jogo sem atualização ou aguardando sinal</b><p>Pode continuar trabalhando. Quando o jogo atualizar o Analisador, o Diário tentará recuperar o progresso confirmado. Abra “Retornos do segundo plano” em Ao vivo para conferir. O relógio do piloto inclui os retornos confirmados na etapa correta. Confira a coluna Nas 6 h.</p></div>
    <div><b>Aguardando rota</b><p>O primeiro trecho exige Gengar no Santuário Feérico. Depois de 1 h, use Blaziken na Mina de Ferro. Com 3 h, volte ao Santuário. Com 5 h, volte à Mina. Use o tempo validado pelo Diário. As trocas são manuais.</p></div>
   </div>
   <details><summary>Como conectar a extensão do Brave</summary><p>Carregue a pasta Gardevoir-Leitor no gerenciador de extensões do Brave. Recarregue a aba do jogo quando for seguro. No Diário, abra Ao vivo → Mostrar código. Digite os oito caracteres no ícone de Gardevoir e clique em Conectar. A origem da última leitura passará para Extensão Brave. Você só precisa parear uma vez por perfil do Brave. Use Revogar pareamentos apenas para invalidar o código e remover os acessos anteriores. A leitura do Windows não exige código.</p></details>
   <small>Não é preciso deixar a tela do Diário em primeiro plano. Se o navegador suspender o jogo, só o servidor pode confirmar o que rendeu na ausência. Estamina e suprimentos limitam a caça offline.</small>
  </section>
  <section className="card stack"><h2><ChartNoAxesColumnIncreasing/>Guia por tela</h2>
   {cards.map(([dest,title,action,text])=><div key={dest} className="itemRow"><div className="between"><h3>{title}</h3><button className="textLink" onClick={()=>go(dest)}>{action} <ArrowRight/></button></div><p>{text}</p></div>)}
  </section>
  <div className="card stack"><h2><ShieldCheck/>Salve seu histórico</h2><p>O Diário salva localmente. Antes de uma atualização, use Perfis e dados → Exportar JSON para salvar uma cópia. O arquivo não inclui imagens. O descarte de prints do Diário não apaga seus arquivos originais.</p><div><button onClick={()=>go('profiles')}><CheckCircle2/>Abrir perfis e dados</button></div></div>
 </div>
}
