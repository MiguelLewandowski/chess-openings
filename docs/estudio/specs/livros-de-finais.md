# Livros de finais (e depois de meio-jogo) com o motor de lições

> Spec curta, 17/12/2026. Branch `feat/livro-finais-piloto`. Público: quem não programa.

## A ideia em uma frase

O motor que escreve as lições de abertura pode escrever livros de finais em série, porque nos
finais existe um "gabarito perfeito": a tablebase, um banco que já resolveu todas as posições
com até 7 peças e diz, para cada lance, se ele ganha, empata ou perde.

Pense na tablebase como o gabarito oficial da prova. A engine (Stockfish) é um aluno muito bom
que quase sempre acerta; a tablebase não "acha", ela sabe. Nos finais, quem corrige as lições
deixa de ser o aluno bom e passa a ser o gabarito.

## O que o app já aceitava (provado)

| Pergunta | Resposta | Prova |
|---|---|---|
| O importador aceita PGN que começa de uma posição (`[SetUp "1"]` + `[FEN ...]`)? | Sim | `pnpm lessons:import <teste>.pgn --check` deu "Formato OK" com uma lição e uma prática começando de FEN |
| A lição (teoria) e a prática podem começar fora da posição inicial? | Sim | `Exercise.initialFen` no `schema.prisma`; o curso "Fundamentos" já tem "A regra do quadrado" e "Rei e peão: a oposição" assim |
| A prática pode ser uma lista de tarefas com mais de uma resposta certa? | Sim, com um limite | Capítulo `"<lição> \| Prática: ..."`; cada variação do PGN é outra resposta aceita. O gerador só deixa o **último** passo ter várias respostas (ver Limites) |
| Cartões de revisão (SM-2) a partir de uma posição? | Sim no formato | Cartões são capítulos `"<lição> \| Crítica: ..."` com FEN; não testei cartão num livro |
| Entra nas revisões espaçadas? | Sim, se importar sem `--tutorial` | `Opening.isTutorial` falso = lições entram nas revisões |

Conclusão: **o app não precisou de nenhuma mudança.** O que faltava estava todo no
`tools/lesson-author`.

## O que faltava no lesson-author e o que foi feito

O caminho dos agentes de abertura (`autor-licoes` / `revisor-licoes`) é feito para repertório:
o dossiê sai do explorer da Lichess (o que amadores jogam), as lições partem da posição
inicial e os cartões nascem dos erros de amadores. Nada disso existe num final. Já o caminho
dos tutoriais (lição = demonstração + prática, partindo de um FEN) serve, mas era julgado pelo
Stockfish em centipeões, com margens de tolerância.

Feito neste PR (o mínimo para o piloto):

1. **Fonte nova: a tablebase** (`src/sources/tablebase.ts`). Consulta a API pública da Lichess
   (Syzygy, até 7 peças), guarda as respostas em cache no disco e traduz o resultado para "do
   ponto de vista de quem jogou". Vitória ou derrota que só valem passando da regra dos 50
   lances contam como empate, como numa partida de verdade.
2. **Verificador de livro** (`src/livro/check.ts`), com três regras:
   - nenhum lance da lição (demonstração, resposta do aluno ou do adversário) pode piorar o
     resultado de quem joga: vitória continua vitória, empate continua empate;
   - num passo marcado `best`, nenhum lance fora da lista de aceitos pode manter o resultado
     tão bem quanto os aceitos (numa vitória: tão rápido ou mais rápido). Senão o aluno que
     achou esse lance ouviria "errado";
   - posição sem resposta da tablebase é erro, não "passa por confiança". Lição com mais de 7
     peças vai para o Stockfish (as regras antigas dos tutoriais).
   Avisos que não reprovam: o adversário que não escolhe a defesa mais teimosa.
3. **Formato de livro em JSON** (`livros/*.json`, `src/livro/schema.ts`): mesma forma dos
   tutoriais, mas em dados, para um agente escrever sem mexer em código.
4. **Comando** `pnpm lessons:livro <livro.json>`: confere tabuleiro + tablebase e só escreve o
   PGN (`content/livros/<nome>.pgn`) se não houver nenhum problema. Com
   `--posicao "<FEN>"` mostra o "dossiê" de uma posição: cada lance com vitória/empate/derrota
   e a distância. É o que o autor consulta para escolher posições com lance único.
5. **Testes** (`src/__tests__/livro.test.ts`, 11 testes, sem rede: as respostas reais da
   tablebase ficam gravadas em `fixtures/tablebase.json`). Caso-ouro: aceitar `Kf5` na prática
   do quadrado (o rei sai do quadrado e o peão vira dama) é reprovado com "empate vira derrota".

## Limites conhecidos (e o que fazer)

- **Só o último passo da prática aceita mais de um lance.** No meio da prática, um lance fora da
  árvore conta como erro no app. Na Lucena, no 1º passo, `Rd4` ganha em 38 meios-lances e
  `Rd5`/`Rd3` ganham em 40: o verificador aceita a lição (o lance do livro é o mais rápido), mas
  o aluno que jogar `Rd5` vai ouvir "não é o lance". Conserto proposto (PR próprio, mexe no
  app): gravar no PGN uma lista de "também serve" por passo (lances que mantêm o resultado) e o
  app responder "também ganha, mas o caminho do livro é mais curto" sem contar erro.
- **Distância**: com até 5 peças a API dá a distância até o mate; com 6–7 peças só a distância
  até o próximo lance de peão ou captura. "Mais rápido" fica menos intuitivo nesses casos.
- **O texto não é conferido por código.** "O quadrado vai de g4 até c8" ou "é afogamento" é
  checado por um revisor independente (agente), como nas aberturas. Próximo passo barato:
  provas no JSON (`proof: { stalemate: true }` já existe; dá para criar `square: "g4"`).
- **API pública**: tem limite de uso; o cache em disco faz a segunda rodada sair de graça. Para
  produção em massa, dá para baixar as tabelas de 3–5 peças (cerca de 1 GB) e consultar local.

## Plano dos livros

### Livro 1: "Finais que todo mundo deveria conhecer" (~15 lições)

| # | Lição | Juiz | Situação |
|---|---|---|---|
| 1 | Mate de dama | tablebase | a fazer |
| 2 | Mate de torre | tablebase | a fazer |
| 3 | Mate de dois bispos (opcional) | tablebase | a fazer |
| 4 | O quadrado do peão | tablebase | **piloto pronto** |
| 5 | A oposição | tablebase | **piloto pronto** |
| 6 | Casas-chave | tablebase | a fazer |
| 7 | Rei e peão contra rei | tablebase | a fazer |
| 8 | O peão de torre empata | tablebase | a fazer |
| 9 | A posição de Lucena | tablebase | **piloto pronto** |
| 10 | A posição de Philidor | tablebase | a fazer |
| 11 | Dama contra peão na 7ª | tablebase | a fazer |
| 12 | Torre contra peão | tablebase | a fazer |
| 13 | Corrida de peões | tablebase | a fazer |
| 14 | Rompimento de peões | tablebase (até 7 peças) | a fazer |
| 15 | Bispo da cor errada | tablebase | a fazer |

### Livro 2: "Finais de torre clássicos" (~12 lições)

Lucena a fundo (as duas pontes), Philidor (a defesa da 3ª fileira), defesa pela retaguarda,
defesa do lado curto, torre atrás do peão passado (regra de Tarrasch), corte do rei pela
coluna, Vancura (peão de torre), rei ativo contra rei passivo, torre e dois peões contra
torre, torre contra peão (quando o rei chega). Quase tudo cabe em 5–6 peças: tablebase.

### Livro 3: "Finais de bispo e cavalo" (~12 lições)

Bispo bom contra bispo mau, bispos de cores opostas (empate típico), bispo contra cavalo com
peões nas duas alas, cavalo contra peão de torre, cavalo para parar um peão, bispo contra
peões ligados, dominação, mate de bispo e cavalo (avançado). Parte passa de 7 peças: nessas
o juiz é o Stockfish, com o risco de "quase sempre certo".

### Esboço: meio-jogo "Estruturas de peões"

Ligado às aberturas do catálogo: peão isolado de dama (IQP, via Caro-Kann Panov e Francesa
Tarrasch), estrutura Carlsbad (Caro-Kann das trocas: ataque de minoria), cadeia francesa
(Francesa avanço: f6 e c5 contra a cadeia), Londres (Stonewall e o plano Ce5), peões
pendurados. As posições saem de partidas de mestres (lances de partidas não têm direito
autoral; anotações de livro têm: **não copiar**). A verdade vem de duas fontes: o Stockfish
confere que o lance ensinado não entrega a posição, e o verificador confere que o plano
ensinado aconteceu na própria partida (ex.: "b4–b5" foi jogado nos 15 lances seguintes).

## Custo e tempo (medidos no piloto)

| Etapa | Medido no piloto (3 lições) |
|---|---|
| Verificador, primeira rodada (77 posições consultadas na tablebase) | 37 s, ~12 s por lição |
| Verificador com cache | 4,6 s para o livro inteiro |
| Revisão independente do texto (1 agente, as 3 lições) | 2 min 47 s, ~75 mil tokens, 4 chamadas de ferramenta; achou 2 erros factuais e 7 de clareza |
| Escrever as 3 lições (escolher posições com o dossiê + texto) | ~15 min de agente, ~5 min por lição [estimativa pelo relógio da sessão, não cronometrado] |

No plano Max não há custo por chamada; o gasto é tempo e cota de sessão. Projeção para os
3 livros (~39 lições, 36 a fazer): ~5 min de autor + ~1 min de revisor por lição, em lotes de
3 a 5 em paralelo, dá umas 4 a 6 horas de agente, sem contar o conserto dos "também serve".

Os 2 erros factuais que o revisor achou (e que o verificador não pega, porque são texto):
"o rei branco está na frente do peão" (estava atrás) e "o rei preto vai ter que ceder c8 ou
e8" (ele vai para uma dessas casas). Corrigidos antes do PR. Isso confirma que o revisor de
texto é obrigatório no fluxo.

Achado de produto no teste no navegador: na prática por tarefas, o app mostra o comentário da
**resposta do adversário** (a instrução seguinte) e troca o comentário do **último** lance pelo
cartão "Perfeito!". O texto que o livro escreve como retorno ao lance do aluno não fica na tela (2 s depois do
lance já é o da resposta; no último lance, o cartão de fim).
Vale também para o curso Fundamentos. Para os livros: a lição de cada passo precisa ir no
comentário da resposta, e o fecho precisa de um lugar no app (PR próprio).

## Riscos

1. Ensinar o lance "mais rápido" como único certo (limite acima): resolver antes de publicar
   os livros 1 e 2.
2. Lição de mais de 7 peças julgada só pelo Stockfish (livro 3 e meio-jogo).
3. Texto com casa ou fileira errada: depende do revisor; vale criar provas no JSON.
4. Reimportar um livro zera o progresso dos alunos nele: importar cada livro uma vez, inteiro.
