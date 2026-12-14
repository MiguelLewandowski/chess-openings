# Quiz de estilo: avaliação das perguntas de tabuleiro

Data: 14/12/2026. Engine: Stockfish 19 local (6 threads, hash 512 MB), profundidade 24.
Os números estão em peões, do ponto de vista de quem joga (positivo = bom para quem tem a vez).

## A regra

Um quiz de estilo não pode ter resposta certa. Numa pergunta de tabuleiro, as quatro opções
precisam ser lances jogáveis e de avaliação parecida: **todas a no máximo 0,4 peão da melhor**,
nenhuma perdendo material nem caindo num golpe. Cada opção representa um dos quatro estilos
(Atacante, Arquiteto, Guardião, Equilibrista), e a ordem na tela é embaralhada por pergunta.

## Antes: por que as perguntas antigas induziam a resposta

| Pergunta antiga | Lance do mestre | Avaliação dele | Pior opção | Diferença |
|---|---|---|---|---|
| Morphy, Paris 1858 | 10.Nxb5 | +5,90 | 10.Bd3: −0,03 | **5,9 peões** (d24) |
| Byrne x Fischer, 1956 | 11...Na4 | +2,68 | 11...Bxf3: −0,18 | **2,9 peões** (d18) |
| Karpov x Unzicker, 1974 | 24.Ba7 | +0,85 | 24.Bh6: −0,15 | **1,0 peão** (d20) |

Duas delas eram o "lance brilhante" famoso: quem conhecia a partida ou achava o golpe escolhia
o certo, não o próprio estilo. Essas três posições continuam **só nas cartas de estilo** (onde o
lance famoso é a graça), fora do quiz.

## Depois: as quatro posições novas

Partidas reais de campeões mundiais, tiradas do banco de mestres da Lichess e reproduzidas com
chess.js. Escolhidas por varredura: em cada lance do campeão entre os lances 12 e 32, o Stockfish
(multiPV 6) procurou posições com quatro ou mais lances a até 0,35 peão do melhor, com o lance
do mestre entre eles; depois cada candidata foi conferida à mão (lances de tipos diferentes) e
reavaliada a profundidade 24 com `searchmoves` (a avaliação de cada opção separada).

### 1. Karpov x Kasparov, Campeonato Mundial, Lyon 1990 (13ª jogada das brancas)

FEN `r2q1rk1/1p4bp/p1npb1p1/3Npp1n/2P1P3/3BBP2/PP1Q2PP/2KR2NR w - - 2 13`

| Opção | Estilo | Avaliação |
|---|---|---|
| 13.exf5 | Atacante | +0,68 |
| 13.Bb6 (Karpov) | Arquiteto | +0,74 |
| 13.Kb1 | Guardião | +0,74 |
| 13.Ne2 | Equilibrista | +0,90 |

Melhor lance da engine (multiPV): 13.Bg5 +0,83. Maior diferença entre as opções: **0,22**.

### 2. Timman x Petrosian, Interzonal do Rio de Janeiro 1979 (18ª jogada das pretas)

FEN `r1bq1rk1/6bp/pn1p4/1p1Ppp1n/1P6/1BN1BP2/P2QN1PP/2R2RK1 b - - 3 18`

| Opção | Estilo | Avaliação |
|---|---|---|
| 18...f4 | Atacante | −0,27 |
| 18...Nc4 | Arquiteto | −0,12 |
| 18...Nf6 (Petrosian) | Guardião | −0,22 |
| 18...Bd7 | Equilibrista | −0,12 |

Melhor lance da engine: 18...Bd7 −0,11. Maior diferença entre as opções: **0,15**.

### 3. Kasparov x Kramnik, Linares 2003 (14ª jogada das brancas)

FEN `r2qr1k1/1b1nbppp/p1pp1n2/1p2p3/4P3/P2P1N1P/BPP2PP1/R1BQRNK1 w - - 0 14`

| Opção | Estilo | Avaliação |
|---|---|---|
| 14.g4 | Atacante | +0,18 |
| 14.Ng3 (Kasparov) | Arquiteto | +0,21 |
| 14.Bd2 | Guardião | +0,35 |
| 14.c3 | Equilibrista | +0,24 |

Melhor lance da engine (multiPV): 14.c3 / 14.Bg5 / 14.Ng3 +0,20. Maior diferença: **0,17**.

### 4. Anand x Carlsen, Final do Grand Slam, Bilbao 2010 (14ª jogada das pretas)

FEN `r2qrbk1/1bpn1ppp/p2p1n2/1p2p3/P2PP3/2PB1N1P/1P1N1PP1/R1BQR1K1 b - - 2 14`

| Opção | Estilo | Avaliação |
|---|---|---|
| 14...d5 | Atacante | −0,31 |
| 14...c5 | Arquiteto | −0,26 |
| 14...c6 (Carlsen) | Guardião | −0,29 |
| 14...exd4 | Equilibrista | −0,23 |

Melhor lance da engine: 14...g6 −0,19. Maior diferença entre as opções: **0,08**
(0,12 contra o melhor lance).

### Resumo

| Posição | Maior diferença entre opções | Distância da pior opção ao melhor lance |
|---|---|---|
| Karpov x Kasparov 1990 | 0,22 | 0,22 |
| Timman x Petrosian 1979 | 0,15 | 0,16 |
| Kasparov x Kramnik 2003 | 0,17 | 0,17 |
| Anand x Carlsen 2010 | 0,08 | 0,12 |

Todas dentro de 0,4 peão. As diferenças são do tamanho do ruído da própria engine (o mesmo
lance varia uns 0,1 a 0,15 entre uma busca e outra: 13.Ne2 deu +0,69 no multiPV e +0,90
avaliado sozinho).

## Como conferir

1. Cole a FEN na análise da Lichess (lichess.org/analysis) ou num Stockfish local.
2. Deixe a engine chegar à profundidade 24 com 5 linhas e compare os lances da tabela.
3. A legalidade dos lances, a FEN, o lado a jogar e o número do lance são conferidos por teste
   (`apps/web/src/lib/__tests__/style-quiz-moves.test.ts`, com chess.js).

A Lichess Cloud Eval não tinha essas posições em cache (a API não devolveu avaliação), por isso a
fonte é o Stockfish local.

## As perguntas sem tabuleiro

Oito perguntas de gosto, cada uma com uma opção por estilo, escritas para que nenhuma pareça a
"certa" (sem "depende", que soa sempre como a mais sensata): a vitória que você mostraria, dois
minutos no relógio, a peça preferida, o gambito, a oferta de empate, o que dá prazer numa
partida, o final que você queria ter e o que estudar depois de uma derrota.
