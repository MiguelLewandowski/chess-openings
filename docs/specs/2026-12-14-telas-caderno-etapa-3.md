# Telas logadas "caderno de estudo", etapa 3 de 4: a lição em papel liso

Data: 14/12/2026. Base: a fundação do caderno (etapa 1, PR #59). Direção: protótipos
`v3-sala-de-leitura` (página de livro), `v5-futurista-sobrio` (coluna de lances e atalhos) e
`v4-trilha` (celular com rodapé de ação). Pedido do Miguel: "implementa como recomendar, que fique
a melhor usabilidade e experiência pro usuário".

## Problema

A tela da lição funciona, mas parece painel de configurações: cartão branco com barra de
progresso, barra de avaliação sem legenda (um bloco preto e branco que o iniciante não sabe ler) e
"Armadilha" em vermelho, que parece mensagem de erro.

## Como os melhores fazem (e o que pegamos)

- **Livro de aberturas impresso**: o tabuleiro é um diagrama numerado com legenda ("Diagrama 7,
  depois de 4.Bd3") e o texto corre ao lado, com o lance em negrito antes do comentário.
  Pegamos a legenda e o lance grande acima do comentário.
- **Chessable (MoveTrainer)**: comentário ao lado do tabuleiro, linha de lances com o atual
  destacado, uma ação principal ("Próximo"). Pegamos a linha de lances e a ação única.
- **Lichess (estudos)**: setas do teclado andam pelos lances; a avaliação vem com número.
  Pegamos ← →, com a dica discreta na tela, sem disparar dentro de campos de texto.
- **Duolingo (lição no celular)**: botão grande preso embaixo, ao alcance do polegar.
  Pegamos o rodapé de ação no celular, preso só enquanto a página da lição está na tela, para
  nunca cobrir o fim do conteúdo.

## Tela

- **Desktop**: tabuleiro à esquerda como ilustração, com legenda em itálico
  ("Diagrama 7 · depois de 4.Bd3"); à direita a página em papel liso (`NotebookSheet ruled={false}`)
  com: cabeçalho (curso, lição, "lance 7 de 22" discreto), o lance atual grande, o comentário como
  texto de livro (serifa, 19–20 px, entrelinha 1,65), a linha de lances com o atual no marca-texto,
  os controles e a ação principal, a dica de atalho "← →" e os cartões da lição como nota de margem.
- **Celular (390)**: tabuleiro no topo, legenda, página abaixo; os controles ficam no fim da página
  e grudam no rodapé da tela (`sticky`) com botão grande de 48 px.
- **Armadilha**: carimbo em tinta da margem (`.nb-stamp`), nunca o vermelho de erro.
- **Feedback da prática**: acerto em tinta verde com ✓; erro com o lance tentado riscado e a frase
  "Não é esse lance", em tinta da margem, sem caixa vermelha. O anel do tabuleiro usa as mesmas
  tintas (verde e tinta da margem), sem o vermelho de alarme. `aria-live="polite"`.
- **Fim da lição** (prática concluída): "fecho do capítulo" na própria página: veredito, custo
  (erros/dicas), XP ganho escrito à mão, próxima revisão, próxima lição (ação principal), voltar ao
  painel, refazer e rever a linha.

## Barra de avaliação: decisão

**Sai a barra; entra a avaliação em palavras, na legenda do diagrama**: "Brancas um pouco melhores
(+0,6)", "Posição equilibrada (0,0)", "Pretas com vantagem decisiva (−3,1)", "Brancas dão mate em 3".
Por quê: a barra sem escala não diz nada ao iniciante (o público), e a frase ensina o que o número
quer dizer; o número fica entre parênteses para quem já lê. Ganha-se também a largura que a barra
tirava do tabuleiro. A regra de quando mostrar não muda (`showsEvalBar`): só na demonstração e com a
linha concluída, nunca durante a prática. Limites (em peões, do ponto de vista das brancas): até
0,3 equilibrada; até 1,0 um pouco melhor; até 2,5 claramente melhor; acima, vantagem decisiva.

## Lógica nova (pura, com Vitest)

`apps/web/src/lib/lesson-reader.ts`:
- `mainLine(moves)`: a linha principal (primeiro filho a cada lance).
- `linePosition(line, currentNodeId)`: lance atual e total ("lance 7 de 22").
- `lineMoves(line, initialFen, currentNodeId, mode, language)`: lances numerados para a linha;
  na prática os futuros vêm ocultos (não entregar a resposta).
- `evaluationWords(evaluation, locale)`: nível, lado e número formatado na língua (vírgula em pt/es).
- `isTypingTarget(target)`: o atalho não dispara em campo de texto nem com modificador.

## Fora de escopo

- "Minha nota" (precisa de backend).
- Clicar num lance da linha para pular até ele (precisa de ação nova na store; a state machine fica
  intacta nesta etapa).
- Demonstração da landing (`DemoSection`/`CoachConsole`) e página do curso (etapa 2).

## Não muda

GameStore (estados `idle | error | thinking | waiting | completed`, `mode watch | practice`), dicas,
contagem de erros, `ProgressTracker` e a pontuação no domínio. É só apresentação.
