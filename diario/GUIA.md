# Diário de Caça para Windows

O Diário organiza sessões de PokeLegacy, compara rotas e estima se o saldo cobre os próximos suprimentos. Usa os dados fornecidos e os contadores visíveis do Analisador durante o piloto. Não há login, acesso ao servidor do jogo, cliques automáticos ou negociação pelo aplicativo.

## Economia · teste automático de rotas

Selecione **Economia** em **Hoje** ou **Ao vivo** com a coleta livre e as viagens habilitadas. Em **Rotas**, o quadro de rentabilidade mostra o tempo medido, os abates, o saldo líquido e a taxa por hora. A primeira medição é da rota atual, se reconhecida. A extensão só considera rotas cadastradas com o Pokémon em equipe e descarta destinos acima do nível sem evidência anterior de lucro. Os controles de região, espécie, nível recomendado, modo gratuito e equipe continuam valendo.

Aguarde 10 minutos de caça observada por rota, mais o tempo até a próxima leitura segura. Pausas, tempo na cidade, intervalos sem saldo e leituras repetidas não contam. O saldo é o do Analisador após cura e captura, sem somar de novo as vendas e sem estimar o valor dos shinies. O histórico ajuda a ordenar os testes. A decisão usa o saldo por hora desta rodada. A pontuação ponderada e a emergência de cinco minutos dos outros modos não interrompem a amostra.

O controlador compara primeiro até três candidatas, continua procurando se todas derem prejuízo ou se houver histórico melhor e fica com o maior resultado medido. Sem alternativa positiva, prefere a menor perda. Pode reservar visitas para diárias, contratos e objetivos ativos. As medições são renovadas após duas horas ou mudança de bônus ou faixa de Revive. Sair do modo Economia encerra a rodada. Não é necessário recarregar a aba para mudar de modo.

## Missões e estratégia no jogo

Com a estratégia Shiny, a espécie indicada no perfil define a base quando há uma rota conhecida. Um alvo da rotina Caçar shiny ativada manualmente tem prioridade. Para Gardevoir, a base é o Santuário Feérico em Hoenn com Gengar. O Diário separa as missões de abate e captura do Passe. Missões difíceis já aceitas continuam na dificuldade escolhida. Quando o jogo indicar destinos compatíveis, o controlador intercala os objetivos com a base, com visitas de até 15 minutos e ao menos 30 minutos entre os inícios. Meditite no Dojo de Hoenn e Scizor no Núcleo Metálico de Johto são destinos compatíveis. O progresso vem do contador da missão no jogo. Não use o total de abates da rota como progresso do objetivo.

Em **Missões de hoje**, use os cartões **Abate** e **Captura**. Escolha Fácil, Médio ou Difícil no cartão desejado, confira a quantidade informada pelo jogo e só então pressione **Confirmar abate** ou **Confirmar captura**. Cancelar preserva a vaga. A dificuldade dura até meia-noite em Brasília. O jogo sorteia o alvo após confirmar. A tela mostra a espécie, a contagem, o progresso e as rotas disponíveis. Pausar interrompe o acompanhamento sem abandonar a missão. **Atualizar do jogo** pede uma leitura no próximo ciclo seguro e não escolhe dificuldade. A agenda manual fica separada abaixo dos contratos e do Passe.

**Diárias do Passe** e **Contratos de caça** têm controles separados. A leitura dos objetivos é refeita periodicamente. A faixa no topo do log mostra a estratégia e os pesos de economia, shiny e progressão até com o painel recolhido. Mudanças aparecem no histórico e a faixa sinaliza se a informação estiver desatualizada.

Rotas compatíveis podem receber desvios de até 15 minutos, com intervalo de 30 minutos entre inícios de desvios diários. O Pico dos Lutadores, Kanto 138, atende a pedidos de Lutador. O Gardevoir confere a equipe e o modo automático antes de viajar. Resgates de diárias e do Passe, tarefas sem rota conhecida e troca de Poké Ball para tarefas de uso específico continuam manuais. Para impedir essas leituras no jogo, use o controle local de missões. O registro da agenda manual permanece separado.

## Estratégia e rotinas · Diário 2.17.0 e Gardevoir 3.8.0

Em **Hoje → Rotinas automáticas**, ative ou pause cada objetivo. O painel **Estratégia do perfil** e a seção **Ao vivo** usam o mesmo perfil. Após carregar a versão 3.8.0 uma vez, as trocas são recebidas automaticamente. O indicador **Recebido** mostra o horário da confirmação da extensão. Se aparecer **Aguardando**, confira se a conta está pareada, a coleta livre está ativa e o controlador mostra Ativo. Não reinicie o piloto para sincronizar.

A estratégia muda o peso das notas e a prioridade relativa entre tarefas. Em Economia, a recuperação de caixa ganha prioridade. Em Shiny, o alvo ativo ganha prioridade. Progressão favorece missões e materiais. Automático ajusta os pesos conforme a situação. Os controles do jogo continuam valendo. A troca de destino espera um momento seguro, uma equipe compatível e uma leitura recente. A emergência por prejuízo e a reposição continuam protegendo a caça. Pausar um objetivo não desliga a caça nativa.

- **Contratos de caça** entrega contratos e aceita as etapas gratuitas previstas. Pausar não abandona contratos.
- **Diárias do Passe** confere a aba Diárias e mostra o andamento. A rotina prioriza tipos, espécies e regiões de caça reconhecidos nas rotas configuradas. Tarefas como PvP, compras, votos e resgates permanecem manuais. O painel reinicia a lista na virada do dia de Brasília.
- **Preparar Gengar** mantém os requisitos específicos do 3/5. Em **Preparar outro Pokémon**, informe o exemplar, até dois itens com os nomes exatos da mochila, quantidades, rotas e a taxa. Confira no jogo onde os materiais caem. Salve e ative a rotina. O Diário exige os materiais e a taxa além da reserva. Ao atingir os requisitos, registra Done, sem consumir itens.
- **Caçar shiny** usa um alvo das seis rotas conhecidas e espera a confirmação de captura na aba Shinies antes de encerrar. Escolher o alvo não muda a bola configurada no Helper.
- **Recuperar reserva** procura rotas com saldo medido positivo e termina com o caixa observado suficiente para o nível. A rotina não cria compras ou vendas adicionais.

As decisões novas ficam em **Últimas trocas de rota**. A comunicação usa a mesma ponte local do Diário e não precisa de nova permissão ou novo pareamento.

## Emergência por prejuízo e objetivo do Gengar

Em **Rotas**, a emergência pode ser desligada sem desativar as missões. Na coleta livre com o Diário conectado e as opções de contratos e rotas habilitadas, o Gardevoir continua conferindo os contratos. O Diário calcula o saldo líquido por duração em trechos recentes da mesma conta, rota, equipe, faixa de Revive e bônus. Exclui exemplos, taxas projetadas, cidade e contadores repetidos. Usa trechos inteiros iniciados nas últimas duas horas, do mais recente para trás até reunir pelo menos cinco minutos. A nota normal continua exigindo 15 minutos.

Com cinco minutos comparáveis, pelo menos dez abates e saldo negativo, a emergência pode sair antes da janela normal. Procura uma alternativa positiva já medida ou uma rota a testar, com prioridade para contratos e materiais faltantes. Uma troca nova tem um período mínimo de cinco minutos. Quando todas as rotas acessíveis dão prejuízo, só troca por uma redução de pelo menos 5% na perda estimada. Os testes voltam a ficar disponíveis quando as amostras expiram ou os bônus mudam. O saldo do Analisador não inclui o valor futuro de um Pokémon capturado. O caixa é conferido à parte.

**Hoje → Preparar Gengar 3/5** usa as contagens da mochila principal do jogo. A meta do perfil é separar 34 Darkness Stones, 34 Venom Stones e 1.200.000 gold além da reserva. A Torre Assombrada em Kanto, nível recomendado 95, é opção para coletar as pedras. A rota principal ou outro destino com rendimento confirmado contribui para a meta de caixa. O Gardevoir consulta a mochila sem usar itens e o Diário marca **Done** quando os recursos forem confirmados juntos. Não desperta o Pokémon, não negocia pedras e não envia aviso. Se uma busca estiver filtrando a mochila, limpe a busca durante a próxima consulta manual.

Do nível 151 ao 250 o Helper usa Super Revive de 1.500 gold. O lote de 1.000 custa 1.500.000 gold. A Hiper Poção selecionada custa 55 gold, a Ultra Ball custa 90. A reserva de 1.645.000 gold já contempla um lote de cada no nível 152. Mudança de preço ou de configuração do Helper impede compra sem conferência.

## Objetivos de agora e varredura do Mercado Global

Na tela **Hoje**, confira o alvo shiny e os brokes, os tipos de contrato ativos informados pela extensão, a meta da equipe, a reserva, os suprimentos e a medição de lucro por rota. Selecione **Atualizar preços shiny** para abrir o quadro e pesquisar uma espécie. O atalho mostra os dados da última leitura, sem interromper a caça nem solicitar uma viagem.

Depois da compra confirmada de suprimentos no Mercado Local, o Gardevoir 3.4 consulta o Diário 2.13 pareado. Se estiver disponível, abre o Mercado Global na mesma visita à cidade, seleciona Pokémon e Só Shiny, confere um preço com uma ficha individual e percorre os resultados em Carregar mais. Cada cotação é o menor preço anunciado por espécie e moeda. Uma espécie com anúncios nas duas moedas conta duas vezes. Não há conversão de LC em gold, compra de Pokémon, criação de proposta ou venda no Mercado Global.

O limite de consulta é de um minuto, sujeito ao tempo de resposta do jogo e à limitação dos temporizadores do Brave. Se a vitrine não responder ou o filtro não puder ser confirmado, a extensão tenta fechar a janela e retomar a rota. Em leitura parcial, os preços antigos ainda disponíveis mantêm horário próprio. Uma leitura completa deixa de exibir ofertas automáticas ausentes, sem apagar o histórico manual. Intervenção manual, divergência de conta ou operação pendente continuam interrompendo o ciclo. A venda avulsa de sobras não inicia varredura. Se precisar conferir os preços sem esperar pela próxima reposição, use **Consultar preços e voltar** no painel do Gardevoir durante a caça. O personagem pausa a sessão para ir à cidade e volta à mesma rota sem passar pelo NPC.

## Escolha de rota · Diário 2.13 e Gardevoir 3.8.0

Em **Rotas → Escolha de rota**, confira a nota e o horário da leitura dos contratos. **Desativar escolha por nota** mantém os desvios tradicionais de missão. Para impedir todas as viagens entre rotas, desligue os desvios na extensão. A pausa do Diário para a coleta, mas não desliga o Gardevoir. Use **Parar** no painel do jogo para interromper a automação externa.

- Na coleta livre, com contratos e rotas ligados, a extensão verifica as missões aproximadamente a cada minuto. O Diário calcula as notas. O Gardevoir confere objetivo, disponibilidade do Pokémon, região, nível recomendado e modo automático antes de trocar. Fora das oito rotas cadastradas não escolhe destinos.
- A nota combina saldo do Analisador por hora, oportunidade shiny e missão ativa. Os pesos seguem a estratégia do perfil. Para o saldo, compara extratos online de até sete dias com o mesmo Pokémon, faixa de Revive e bônus atuais. Soma os saldos e divide pelas horas observadas. São necessários 15 min por rota. Vendas do NPC, patrimônio e taxas estimadas ficam fora dessa conta.
- Após 30 min na base, uma mudança por desempenho exige nota pelo menos 15% superior. O intervalo de avaliação é de 15 min. Após 45 min, um contrato pendente em outra rota tem prioridade para um desvio de até 15 min. Sem missões compatíveis, a extensão pode medir uma rota ainda sem amostra. Ao terminar o desvio, pode reavaliar a base. Os tempos dependem das verificações do painel e do relógio local.
- Em **Patrimônio → Mercado shiny**, a leitura é automática para cartões, linhas e fichas de anúncio único de shinies visíveis no Mercado Global. Na listagem agrupada, expanda a espécie. Não abra o mercado no meio de uma compra da extensão. Fora da reposição, o leitor só observa o painel aberto. A última observação guarda o menor anúncio visível por espécie e moeda. LC fica separada de gold. Para a nota, é preciso preço em gold de até 24 horas para pelo menos duas rotas elegíveis. Anúncio não comprova venda.
- O progresso do rastreador é um indicador de proximidade do MAX. Após uma hora rastreada em pelo menos duas rotas comparáveis, o Diário considera também bolas lançadas por hora para a espécie. Esse indicador não mede a probabilidade de captura.

## Rotina com a extensão fixa

1. Use o mesmo **Diario-de-Caca.exe** gerado pelo build do desktop. A coleta que estava ligada volta ao reabrir o aplicativo. Se preferir encerrar, clique em **Ao vivo → Pausar** antes de fechar. Não abra duas instâncias.
2. Para escolher rotas e observar o Mercado Global use uma única instalação do Gardevoir-Leitor 3.8.0 pareada com o Diário 2.17.0. Preserve o vínculo existente.
3. Em **Ao vivo → Estratégia do perfil**, deixe **Automático**. Se quiser, mude para um foco fixo em um clique. Não precisa reconectar a extensão nem reiniciar o piloto. A estratégia muda os pesos da análise e da escolha de rota.
4. Em caso de perda de sinal, confira a origem em Última leitura e o avanço de abates. Se o jogo ou Brave parar de atualizar a aba, não há contadores novos para medir. Os dados de uma ausência longa, quando recuperáveis, ficam à parte.

O modo automático usa 60% economia, 25% shiny e 15% progressão como base. Se o saldo confirmado estiver abaixo da reserva ou o Analisador mostrar prejuízo, protege a economia. Sem confirmação de saldo, também prioriza economia perto da mudança de Revive. Com leituras recentes e oportunidade de shiny, privilegia shiny. Em seguida considera os eventos de loot ou XP. Os pesos variam até dez pontos percentuais e são aplicados à mesma simulação em Rotas e Missões.

- **Equilibrada** mantém 60/25/15, **Economia** usa 70/20/10, **Shiny** usa 50/35/15 e **Progressão** usa 50/25/25. A ordem é economia, shiny e progressão.
- **Personalizar** abre os pesos com prazo e motivo. Ao terminar um ajuste personalizado, os pesos voltam à base. Clique em Automático para reativar as prioridades dinâmicas.
- **Coleta livre** é ligada por padrão durante a medição. Fora da rota ou da equipe da etapa, o Diário registra a sessão separadamente. O registro aparece em Rotas a cada hora ou quando se encerra um trecho válido de pelo menos um minuto. Esses trechos não avançam as seis horas. Quando as seis horas terminam, a coleta livre pode continuar. Para impedir, desmarque “Continuar registrando outras rotas e após as seis horas”.
- O vínculo fica em pareamento.sqlite nos dados locais do aplicativo e no armazenamento local da extensão. Não compartilhe a pasta de dados do app. A exportação JSON dos perfis não inclui o código. Para invalidá-lo use Ao vivo → Conexão local → Revogar pareamentos. É preciso reconectar após revogar, desconectar, apagar o armazenamento da extensão ou mudar de computador.

## Piloto de seis horas • versão 2.5

Use **Diario-de-Caca.exe** ou o instalador gerado pelo Tauri, sem abrir duas cópias ao mesmo tempo. A tela **Ao vivo** acompanha o perfil ativo. O apelido deve corresponder ao nome do treinador. Use Iniciar piloto ou Retomar e mantenha o diário aberto. A primeira medição é a referência. O cronômetro do teste só avança quando o tempo e os abates do Analisador avançam na rota esperada. Nenhuma sessão passada é convertida em tempo novo.

### Conexão

Você pode trabalhar em outro programa e minimizar o Diário. A seção **Como usar** tem atalhos para todas as telas. Para medir a caça, entre em **Ao vivo**. Se aparecer **Pausar**, a coleta já está ligada. Não clique em **Reiniciar** para retomar uma coleta existente.

- **Windows, sem extensão.** Deixe o PokeLegacy na aba selecionada de uma janela própria do Brave. Pode cobrir ou minimizar a janela. O leitor só aceita a página do jogo se o Windows ainda confirmar o documento e o endereço. Não rouba o foco.
- **Extensão.** Indicada para usar outra aba na mesma janela. Tem prioridade quando manda dados. Se o sinal parar, o Diário tenta a leitura do Windows, se habilitada.
- **Como saber se está funcionando.** O horário “Última leitura” registra a conexão. Olhe o tempo validado e “Abates do trecho” para ver progresso de verdade. Não some os abates acumulados antes do teste.
- **Se os contadores congelarem.** A coleta aguarda novas leituras sem exigir interação. O jogo pode calcular a ausência apenas ao voltar e depende da estamina e dos suprimentos. A diferença positiva de tempo e abates de uma lacuna superior a 150 s é contabilizada em **Retornos do segundo plano** quando os contadores, a rota e a equipe continuam compatíveis. O painel mostra até 96 intervalos, sem repetir a XP ou os abates. Uma pausa explícita, mudança de Pokémon, troca de rota ou salto incompatível invalida essa recuperação.
- **Modo discreto.** O argumento --discreto inicia a janela do próprio Diário minimizada. As leituras chegam à base local independentemente da atualização da interface. Ao restaurar, o Diário processa os lotes pendentes. Não encerre o aplicativo nem desligue o computador se quiser que ele continue registrando.

Consulte a [regra do Analisador e da caça offline](https://wiki.pokelegacyonline.com.br/docs/wiki/cacada.html). O Diário não mantém a aba do jogo acordada e não altera o que o servidor credita.

Para conectar pelo Brave, use a pasta gardevoir do repositório. Em brave://extensions/ ative o modo do desenvolvedor e use Carregar sem compactação nessa pasta. Se já carregou a pasta original gardevoir com a versão nova, use Recarregar nessa instalação, sem instalar uma segunda cópia. Confirme a versão 3.8.0 da extensão. Recarregue a aba do jogo quando for seguro. Em Ao vivo, clique em Mostrar código. Cole os oito caracteres no ícone da extensão e pressione Conectar. O código permanece válido neste Windows. Use Mostrar código só ao conectar pela primeira vez em um perfil do Brave. Revogar pareamentos invalida o vínculo em todos os perfis e exige digitar a nova chave. Não o compartilhe. Uma versão antiga que executa ações no jogo deve ficar desligada.

A troca de dados ocorre apenas em 127.0.0.1, porta 34761. A ponte local recebe medições, saldo, objetivos ativos e ofertas observadas e devolve notas ao Gardevoir pareado. A automação opcional da extensão pode viajar, cumprir contratos e realizar compras e vendas definitivas no NPC. O uso de automação externa pode resultar em punição no jogo. As medições brutas ficam no SQLite local, com limpeza das amostras anteriores a 72 horas ao receber novas leituras. A versão exportada inclui o progresso do piloto e seus resumos, sem o código de pareamento.

### Ordem e verificação

| Tempo ativo do piloto | Rota e Pokémon |
| --- | --- |
| 0–1 h | Santuário Feérico · Gengar |
| 1–3 h | Mina de Ferro · Blaziken |
| 3–5 h | Santuário Feérico · Gengar |
| 5–6 h | Mina de Ferro · Blaziken |

Cada trecho tem aproximadamente 60 minutos. As mudanças de rota e equipe são feitas no jogo pelo jogador. Os blocos consecutivos da mesma rota iniciam automaticamente. Ao faltar sinal por mais de 150 segundos, mudar o contador ou pausar, o aplicativo exige nova referência antes de voltar a contar. As horas de espera não avançam a coleta. Fechar, suspender ou minimizar a janela do jogo pode interromper a leitura. Ao reiniciar o teste os trechos anteriores deixam de fazer parte do piloto, mas permanecem no histórico.

Expanda o extrato completo e os grupos de cura e captura antes da primeira leitura e mantenha-os abertos para maior precisão. No modo compacto, taxas são estimadas e podem refletir o início da caça anterior ao teste. Campos não visíveis podem ficar em branco. Estoque da mochila, itens, mudanças patrimoniais, missões e brokes não são inferidos de um painel incompleto. Ao fim dos trechos, revise os dados em Rotas e informe os valores ausentes. O saldo inicial da tela Hoje é histórico. Atualize o caixa e confira a reserva de suprimentos antes de se ausentar.

## Retornos em segundo plano

Veja **Ao vivo → Retornos do segundo plano**. A partir da versão 2.5, cada diferença coerente de uma ausência longa ganha um registro em **Rotas → Histórico**, marcado como **Retorno**. Essa linha e o resumo de Ao vivo representam o mesmo ganho. Não lance a diferença de novo. A XP recuperada é parcial se algum extrato não tiver totais exatos.

O relógio das seis horas soma uma única vez o avanço confirmado pelo jogo para a rota e o Pokémon da etapa atual. Veja a coluna Nas 6 h. Se a etapa seguinte usar a mesma rota, o saldo de tempo pode completá-la. A troca de rota interrompe o crédito e preserva os ganhos no retorno original. Os trechos mistos são sinalizados para evitar comparações enviesadas. Se o Brave suspender o Analisador, mantenha o Diário aberto. Ele precisa que o jogo publique novos contadores para confirmar o avanço. Não zere o Analisador antes de voltar. Leituras incompatíveis, reinício da sessão ou mudança de rota impedem calcular a diferença com segurança.

## Começar

1. Execute o instalador do Diário de Caça e abra o aplicativo pelo menu Iniciar. O Windows precisa do Microsoft Edge WebView2 Runtime. Quem usa o pacote pronto não precisa instalar Node.js ou Rust.
2. Em **Perfis e dados**, confira o treinador, o nível, a rota e o alvo shiny. No desktop o perfil inicial está vazio. O modo de demonstração usa exemplos. Para trabalhar do zero, use **Novo perfil**. Cada perfil tem seu próprio histórico. O limite do Diário é de quatro.
3. Em **Patrimônio → Conferir saldo**, informe o gold e as Legacy Coins (LC) que você tem agora. Em **Equipe e estoque → Conferir mochila**, confira a quantidade de cada suprimento. Deixe em branco o que não conferiu. Digite zero para um item esgotado.
4. Em **Importar**, registre a primeira sessão do perfil. Em **Hoje**, confira o resumo e alterne o gráfico entre gold/h e XP/h. O gráfico usa a duração da caça e as pausas. O saldo do Analisador estima o valor do loot, mesmo que os itens continuem na mochila.

**Antes de trocar de perfil ou sair**, conclua sua revisão. Rascunhos, imagens e texto bruto ficam apenas na tela em uso.

## Importar e conferir dados

| Entrada | Como usar |
| --- | --- |
| Colar texto | No Analisador, abra o extrato completo e expanda cura e revive, captura e loot. Copie o conteúdo e selecione **Extrair e revisar**. |
| Ler print | Selecione, arraste ou cole com Ctrl+V um PNG, JPEG ou WebP de até 15 MB e 25 megapixels. Arraste sobre a prévia para recortar o painel. Clique em **Ler imagem**. |
| Preencher | Use o formulário para registrar uma sessão sem extrato. Informe início local, rota, duração, pausas e contadores. |
| Diário antigo | Selecione o `cacas.json` exportado pelo diário HTML. Escolha um perfil de origem por vez, confira o destino e as linhas parecidas e importe somente as desejadas. |

O campo **Revisar em** encaminha a leitura para uma sessão, missão, ficha de shiny, cotação ou estoque. Confira o destino sugerido antes de prosseguir. A leitura de imagem (OCR) usa o modelo de português incluído no aplicativo e funciona offline. Recortes com fontes pequenas ou baixo contraste podem precisar de correção. Verifique sobretudo pontos de milhar, vírgulas, horas, sinais e o possível erro entre a letra O e o número zero.

A cópia temporária da imagem sai da memória ao encerrar a revisão, sair da tela, descartá-la ou atingir o limite de 15 minutos após a primeira tentativa de leitura. O Diário verifica o vencimento ao retomar a janela. A limpeza não exclui o arquivo original nem altera a área de transferência. Sem a prévia, ainda é possível ajustar os campos ou importar outra imagem.

Ao revisar um extrato, corrija data, equipe, nível, modo e bônus. Use a duração em **SESSÃO**, não a estimativa do próximo nível. Informe despesas como valores positivos. O saldo pode ser negativo. Em campos de texto do extrato, use o formato `1.234,50`. Deixe em branco os valores ausentes.

Um exemplo histórico de 1 min 44 s tem 15.187 de loot, 1.905 de cura e 1.260 de captura. O saldo é de 12.022 gold. A taxa de 413.396 gold/h exibida pelo jogo pode diferir da divisão pela duração arredondada. Conferir o saldo não equivale a creditar gold na carteira.

### Evitar duplicatas

- Uma leitura reimportada não deve gerar nova receita. Verifique as linhas parecidas antes de confirmar. Um registro antigo pode não ter horário, XP ou nível.
- Se os contadores acumulam desde o início da mesma caça, marque **Leitura acumulada** em cada registro. Em **Rotas → Calcular intervalo**, escolha a leitura inicial e a final, salve a diferença e revise as pausas e o horário do trecho. De 36 para 60 abates, o intervalo acrescenta 24.
- Separe intervalos após reinício de contadores, mudança de nível, bônus, modo, Pokémon ou faixa de Revive. Quando faltar uma leitura de fronteira, mantenha o trecho como misto e fora do piloto.

## Planejar a próxima saída

**Missões.** Use **Nova missão**, **Colar cartão** ou envie uma leitura pela tela de importação. Confira o objetivo, a região, a etapa, o modo e o prazo. Acompanhe as tarefas compatíveis e os resgates pendentes no horário de Brasília. Um abate sem captura de Gardevoir pode avançar contratos ativos de Psíquico e Fada em Hoenn. A diária de captura segue outra regra. Resgate no jogo e use **Registrar resgate** apenas após confirmar o prêmio. Se a carteira já inclui o valor, não o lance de novo.

**Desvio temporário.** Em **Simular desvio**, inclua ida e volta na duração. Use o prêmio adicional e uma chance de conclusão justificável. Se ficar rende 50 mil e sair rende 30 mil mais um prêmio de 25 mil, uma chance de 80% apenas empata. Preserve a rota nesse caso. Registre o retorno quando voltar. O desvio fica fora do teste de troca permanente.

**Shiny.** Em **Nova leitura**, use os contadores da espécie, separados por perfil. Avistamentos não são pontos da garantia. Registre os brokes mostrados pelo Legacy Log e vincule a leitura ao trecho. Se houve uma captura ou a ficha está incompleta, revise a diferença manualmente em Rotas. Para Gardevoir, o limite de referência é 9.100 pontos. Cada falha com Legacy soma dois e uma falha com Ultra soma um. Confira no próprio Poke Helper a bola de shiny e a ordem de reserva.

**Estoque e equipe.** Use uma amostra recente na mesma rota. A autonomia depende dos consumos registrados e deixa uma margem de 100 Ultra Balls. O plano sugere lotes de 1.000 e trata Legacy Balls separadamente. A reserva de gold aumenta progressivamente nos cinco níveis anteriores à mudança de Revive. Confira as quantidades da nova faixa mesmo que sobrem unidades da antiga.

| Nível | Revive compatível | Reserva de referência em gold |
| --- | --- | ---: |
| Até 145 | Revive | 395.000 |
| 146 a 150 | Revive | +250.000 por nível, até 1.645.000 |
| 151 a 245 | Super Revive | 1.645.000 |
| 246 a 250 | Super Revive | +300.000 por nível, até 3.145.000 |
| 251 em diante | Hyper Revive | 3.145.000 |

Use **Fabricar ou comprar** para comparar taxa, materiais e energia. Em **Despertar do Gengar**, verifique o estágio e o preço das pedras que faltam para uma tentativa. Não conte como disponível o dinheiro que depende de vendas futuras.

## Controlar o patrimônio

- Em **Movimento**, registre compras, vendas, capturas e consumos já realizados. Identifique cada exemplar, por exemplo Gengar #2. Vincule o loot e os custos ao trecho correto. Não acrescente de novo o saldo estimado pelo Analisador.
- Em **Cotações**, informe moeda, fonte, data, volume e comparabilidade. Cadastre também o preço de 1 LC em gold. Uma oferta isolada ou um ativo de pouco giro deixam o resultado incerto. O Diário usa a referência mais recente do ativo nas sessões comparadas.
- O valor de uso dos suprimentos não é dinheiro em caixa. Itens vinculados à conta não têm valor de revenda. Marcar algo como protegido no Diário não aciona o cadeado do jogo.
- Uma venda que credita 90 LC líquidas por um ativo já avaliado em 80 LC aumenta o patrimônio em 10 LC. Aporte, transferência, correção e prêmio pontual devem ficar separados do rendimento recorrente.

## Comparar duas rotas

1. Em **Rotas → Editar condições**, escolha a rota de referência e a alternativa. Os pesos iniciais são 60% economia, 25% shiny e 15% progressão. Para mover até dez pontos percentuais, informe motivo e validade.
2. Registre três pares de uma hora por rota, seis sessões ao todo. Alterne a ordem. Compare trechos sem sobreposição, com bônus, modo e faixa de Revive compatíveis. Mantenha o mesmo Pokémon e estágio em cada rota durante o piloto.
3. No histórico, abra cada sessão. Informe o par, ganho patrimonial líquido, maior achado excepcional, pontos shiny ganhos, limite da espécie e avanço da melhoria da equipe. Marque a conferência dos dados. Use zero se tiver certeza de que o ganho foi nulo. Os movimentos vinculados têm prioridade sobre o valor patrimonial manual.
4. O primeiro par calibra as metas. Se a média não for positiva, defina uma meta positiva manualmente. As duas comparações seguintes usam a mesma régua. Para trocar de alvo, a nota conservadora da alternativa deve superar em pelo menos 20% o teto da rota atual nos dois testes, sem o maior achado raro.
5. Se a referência for 75, duas notas 90 atingem o critério. Com 91 e 89, mantenha a rota. Uma comparação incompleta pede dados adicionais. Os registros históricos iniciais não servem para preencher o piloto.

## Salvar e recuperar

No aplicativo Windows, o banco SQLite fica em `%APPDATA%\local.pokelegacy.diariodecaca\diario.sqlite`. O banco mantém até 20 revisões locais. O histórico de revisões não substitui uma cópia externa. Use **Perfis → Exportar JSON** antes de atualizar, excluir ou restaurar perfis. O arquivo `diario-caca-…json` vai para a pasta Downloads e inclui todos os perfis, sem prints. Mantenha-o em local privado.

Para recuperar, escolha **Versão anterior** ou **Importar cópia**. Confira os perfis e as contagens e só então use **Restaurar todos os perfis**. A restauração substitui a versão atual de todos os perfis. Para antigos arquivos `cacas.json`, use **Importar → Diário antigo**.

Se o Diário avisar que outra janela alterou os dados, evite sobrescrever a versão mais recente. Feche a outra janela e reabra o histórico antes de tentar salvar de novo. A prévia no navegador utiliza armazenamento separado do SQLite e não sincroniza automaticamente com o aplicativo instalado.

## Votos manuais

Em **Missões → Votos manuais**, anote o site, o tipo de pacote confirmado, o dia do ciclo e o horário de Brasília. A tela Hoje estima o próximo horário enquanto o diário estiver aberto. O TopIdle tem intervalo de 12 horas, e os pacotes do jogo exigem pelo menos 11h30 entre eles. A Central de Votos do PokeLegacy confirma a disponibilidade de cada site. O registro local não envia votos.

O [ranking de 30 dias](https://wiki.pokelegacyonline.com.br/docs/wiki/ranking.html) premia o primeiro colocado com 1.000 Legacy Coins. Os [14 pacotes do ciclo completo](https://wiki.pokelegacyonline.com.br/docs/wiki/recompensa-diaria.html) rendem um Bilhete Shiny adicional. O aplicativo não presume receita de votação.

## Diagnóstico e teste

O executável portátil funciona sem instalador em Windows x64 com WebView2. Para uma verificação opcional, inicie o executável com o parâmetro "--diagnostico". Ele usa um banco temporário separado, valida uma gravação e uma leitura, reconhece uma imagem gerada localmente e encerra. O código de saída 0 indica sucesso, 1 indica erro no banco, 2 ou 3 erro de OCR e 11 tempo esgotado.

Para reproduzir os testes de interface com o código-fonte, compile com "npm run build". Defina a variável de ambiente CHROME_HEADLESS com o caminho de um Chromium Headless Shell compatível e execute "node scripts/interface.mjs". O teste usa um contexto temporário e permite apenas a prévia local.

## Executar pelo código-fonte

Para desenvolvimento no Windows, instale Node.js 22.12 ou mais recente, npm, Rust estável com Cargo, ferramentas de compilação C++ do Visual Studio com Windows SDK e WebView2. Use PowerShell na pasta `diario`, que contém `package.json`. Se o PowerShell restringir `npm.ps1`, use `npm.cmd` no lugar de `npm`.

```powershell
npm ci
node scripts/ocr.mjs
npm test
npm run tauri -- dev
```

Feche a janela de desenvolvimento antes de gerar o pacote. A primeira compilação pode precisar de internet para obter dependências. O script de OCR copia os modelos e arquivos de processamento locais. Os comandos de desenvolvimento e build também o executam automaticamente.

```powershell
npm run desktop
Set-Location src-tauri
cargo test --release
Set-Location ..
```

Procure o instalador NSIS em `src-tauri\target\release\bundle\nsis\` quando a pasta de destino do Cargo não tiver sido redirecionada. Para abrir somente a interface de prévia, execute `npm run dev`. Os testes automatizados utilizam dados de referência e uma imagem sintética. Eles não medem o desempenho real das rotas no servidor.







## Brokes e mercado shiny · 2.10

Em Shinies, o rastreador visível alimenta a análise durante a coleta. Uma variação de uma bola em até 60 segundos, na mesma conta, espécie e MAX, com avanço de um ou dois pontos, indica falha. Confira cada zeragem com o histórico do jogo antes de confirmar a captura. Leituras iguais não criam tentativas. Na ausência de contadores, pode haver perdas. Compare faixas com cautela, pois não há identificação da bola por tentativa nem detecção confiável de capturas de zero para zero.

Em Patrimônio → Mercado shiny, cole uma linha por anúncio, por exemplo “Shiny Mudkip 150.000 gold” (valor fictício). O quadro também inclui cotações com o prefixo Shiny. Os anúncios lançados aqui não movimentam caixa nem reavaliam automaticamente o inventário.
