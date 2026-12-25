# lesson-author — geração de lições com IA (POC)

Ferramenta **offline** que transforma um estudo da Lichess (o esqueleto do repertório) num
rascunho de curso anotado: comentários em português para cada lance, setas e casas
destacadas, o plano do capítulo e **cartões de treino** (posições críticas e armadilhas) que
viram itens próprios da repetição espaçada no app.

> **"Por que não X?" está desligado nesta versão.** As lições comentam só a linha que o aluno
> joga; explicar alternativas deixava o texto longo demais e às vezes enganoso (a "refutação"
> incluía lances da própria engine pelo nosso lado). Para religar, suba `maxAlternatives` em
> `DEFAULT_ENRICH` (`src/enrich.ts`) e devolva a regra do `whyNot` ao `AUTHOR_SYSTEM_PROMPT`.

Ela roda na sua máquina, não na API: é demorada, custa dinheiro e tem você no meio do
processo. O app só importa o resultado depois que você revisa.

## A ideia central: a IA não é a fonte da verdade

O treinador antigo (Gemini) recebia só o lance (`g6`) e alucinava, porque tinha que imaginar
o tabuleiro. Aqui a IA é só a **redatora**. A verdade vem de fontes que não alucinam:

| Fonte | O que dá | Como |
|---|---|---|
| **Você** | O repertório e as ideias | O estudo da Lichess |
| **chess.js** | Fatos do tabuleiro: casas que cada peça controla, peças penduradas, estrutura | Calculado |
| **Engine** | Avaliação, melhores linhas, refutações | Stockfish local e/ou avaliação em nuvem da Lichess |
| **Explorer da Lichess** | O que mestres e jogadores do nível do curso jogam (a `faixa:` do repertório, padrão 1200-1400), com aproveitamento | API com token |

Tudo isso vira um **dossiê** por capítulo. O Claude escreve o capítulo inteiro de uma vez
(coerência de plano entre os lances), com saída estruturada. Cada afirmação sobre o tabuleiro
("o Cf3 controla d4") vem separada do texto, e um **verificador em código** confere:

- todo lance citado existe no dossiê daquele lance (linha, engine, explorer, alternativas);
- toda peça citada está na casa dita; toda casa "controlada" é mesmo alcançada;
- "ataca"/"defende" apontam para peça inimiga/própria de verdade;
- avaliações batem com a engine; "por que não X" (quando ligado) só onde a engine confirma que X é pior;
- a pergunta de um cartão não entrega a resposta; nada de citar engine ou números.

O que falhar volta para o Claude corrigir (na mesma conversa, com a lista de erros). O que
ainda falhar depois das rodadas sai marcado **`[REVISAR: motivo]`** no PGN. Um segundo
modelo faz uma revisão independente e também marca os erros que achar. **O app se recusa a
importar um estudo que ainda tenha alguma marca `[REVISAR`.**

## Configuração (uma vez)

Crie `tools/lesson-author/.env` (ou use o `.env` da raiz):

```env
ANTHROPIC_API_KEY=sk-ant-...           # console.anthropic.com
LICHESS_TOKEN=lip_...                  # lichess.org/account/oauth/token (sem escopos)
STOCKFISH_PATH=C:\stockfish\stockfish-windows-x86-64-avx2.exe
```

- **`ANTHROPIC_API_KEY`**: obrigatória para gerar (não para `--dry-run`).
- **`LICHESS_TOKEN`**: o explorer da Lichess exige token desde 2025. Sem ele não há
  estatísticas de partidas nem cartões (os cartões dependem dos dados de amadores).
- **`STOCKFISH_PATH`**: opcional, mas recomendado. A avaliação em nuvem da Lichess cobre
  bem a teoria popular; as posições depois de um erro de amador (armadilhas) muitas vezes só
  o Stockfish local consegue avaliar. Baixe em stockfishchess.org.

## Escrevendo o repertório sem a Lichess (`.txt`)

O jeito mais rápido é digitar as linhas como você as sabe de cabeça, num arquivo `.txt`:

```text
# Abertura do Bispo
cor: brancas

## Berlinense: 3...c6
1.e4 e5 2.Bc4 Cf6 3.d3 c6 4.Cf3 d5 5.Bb3 {mantemos o bispo na diagonal a2–g8}
1.e4 e5 2.Bc4 Cf6 3.d3 c6 4.Cf3 d5 5.Bb3 Bd6 6.Cc3
```

- `#` é o nome da abertura; `cor:` é o lado do aluno (`brancas` ou `pretas`).
- Cada `##` é um capítulo (vira uma lição no app).
- A primeira linha de um capítulo é a principal; as outras viram variantes a partir de onde
  divergem. Notação portuguesa ou inglesa; números de lance opcionais; `{comentário}` opcional
  depois do lance.
- Todo lance é conferido pelo chess.js: um erro de digitação para tudo com a linha e o lance,
  antes de qualquer chamada paga.

Exemplo pronto: [`repertorios/abertura-do-bispo.txt`](repertorios/abertura-do-bispo.txt).

## Gerando o repertório automaticamente (`lessons:draft`)

Em vez de escrever as linhas de cabeça, o `lessons:draft` monta o `.txt` a partir de dados:

```powershell
pnpm lessons:draft --inicio "1.e4 e5 2.Bc4" --nome "Abertura do Bispo" --licoes 14 --rating 1200-1400 --base tools\lesson-author\repertorios\abertura-do-bispo.txt
```

- **Orçamento, não cortes:** você diz quantas decisões o aluno vai aprender (`--orcamento`, padrão
  84). O programa responde sempre à posição que mais aparece nas partidas da faixa `--rating`
  (explorer da Lichess), somando as ordens de lances que chegam nela. É o que mais rende em lances
  de livro por partida para aquele número de decisões.
- **Nossos lances:** primeiro os do `--base` (uma base que responde de dois jeitos à mesma posição é
  erro); depois o `--esquema` ("Bf4 e3 Cf3 Bd3"), enquanto custar até 0,75 e não nos deixar pior;
  depois o melhor da engine, preferindo o mais jogado por mestres entre os que estão a até 0,30.
  Com vantagem de 1,20 ou mais, sempre o melhor da engine.
- **Onde a linha principal para:** quando não há troca pendente, o rei rocou (ou pode rocar, com três
  peças menores fora), a avaliação não é pior que -0,30, a resposta mais comum não é uma cilada e
  nenhuma resposta comum exige um lance único. Teto no lance 12. Uma punição vai até o material ganho
  resistir a dois lances do adversário. O motivo da parada fica escrito acima da linha.
  Se ela para com o roque livre e rocar custa até 0,30 contra uma resposta comum, termina no roque.
- **`--estilo tatico`:** entre os nossos lances a até 0,50 do melhor (`--tolerancia-cp`), escolhe
  o que mais faz os adversários da faixa errarem de verdade: para cada candidato, a perda média
  das respostas reais (frequência do explorer × quanto a engine pune cada uma), com um bônus
  pequeno para xeques e capturas. A linha ganha o comentário `// escolha tática: ...` com o
  número, para você revisar. Combina bem com `--erro-cp 80` (mais linhas de punição).
- **`--estilo equilibrado`:** o lance dos mestres, como no sólido, trocado pelo tático só quando
  ele rende pelo menos `--ganho-minimo-cp` (padrão 40) a mais de perda média do adversário.
  São os três caminhos que o aluno escolhe no app: posicional (`solido`), equilibrado e tático.
- **Capítulos:** a árvore é dividida pelos desvios do adversário até chegar a `--licoes`; respostas
  que se resolvem em um ou dois lances ficam juntas numa lição. Nomes da base de aberturas da Lichess.
- **Lição 1:** mostra a cara da abertura. É a linha que joga mais lances do `--esquema` (entre iguais, a
  mais comum) e segue até o roque; sem esquema, a linha mais comum. Nunca é uma armadilha.
- **Ordem:** da lição 2 em diante, vem primeiro o que mais ajuda (alcance da posição × o que os
  jogadores perdem nela). As lições que levam o aluno à segunda decisão em 80% das partidas saem marcadas com
  `modulo: começo rápido`: no app, ficam abertas a todos.
- **Promessa:** `promessa: <uma frase>`, embaixo do título da lição, diz o que o aluno leva dela (até 90
  letras; mais que isso é recusado). Vai para o PGN como `[Promise "..."]`. PGN sem a marca não apaga a
  promessa do banco; `[Promise ""]` apaga.
- No topo do arquivo saem a cobertura nas cinco faixas, quantas linhas acabam com o roque e o que ficou
  sem resposta. Mudou o arquivo? `pnpm lessons:coverage <arquivo.txt>` mede de novo.
- Nenhuma IA escolhe lances; cada linha vem comentada (`//`) com frequência e avaliação para
  você revisar. Precisa de `LICHESS_TOKEN`; Stockfish local é muito recomendado.

`pnpm lessons:draft --help` lista as opções (profundidade, frequência mínima etc.).

### Skill do Claude Code: `/gerar-repertorio`

A skill conduz o processo inteiro — escolhe os parâmetros, roda o `lessons:draft`, revisa o
rascunho como treinador (coerência do sistema, armadilhas, nomes em português), valida com
`--dry-run` e mostra o custo, sem rodar a geração paga sem a sua aprovação. Ela fica em
`.claude/skills/gerar-repertorio/` (pasta local, fora do git); a cópia versionada está em
[`skill/gerar-repertorio/SKILL.md`](skill/gerar-repertorio/SKILL.md) — para instalar numa
máquina nova, copie a pasta para `.claude/skills/`.

## Gerando as lições sem a API da Anthropic (`--agente`)

Quem escreve passa a ser um agente do Claude Code, não uma chamada paga. O resto do pipeline é
o mesmo: dossiê, verificador em código, revisão independente e PGN com `[REVISAR` no que
não passou.

```bash
pnpm lessons:generate --source tools/lesson-author/repertorios/<arquivo>.txt --agente out/lesson-author/<slug>-agente
```

1. A primeira rodada grava na pasta `INSTRUCOES-AUTOR.md` e `INSTRUCOES-REVISOR.md` (geradas
   de `src/author/prompt.ts`, as mesmas regras do modo API, com o JSON Schema), um
   `capNN.dossie.json` por capítulo e o `estado.json`.
2. O agente `autor-licoes` escreve `capNN.anotacao.json` e roda o mesmo comando com
   `--chapters N`: o verificador grava o que está errado em `capNN.problemas.md`, e ele corrige.
3. O agente `revisor-licoes` grava `capNN.revisao.json`. Uma revisão mais antiga que a anotação
   é ignorada. Erros da revisão voltam para o autor; o que sobrar sai marcado `[REVISAR`.
4. Capítulo sem anotação sai com todos os lances marcados, então o app recusa importar.

Estados no `estado.json`: `pendente` → `json-invalido` / `com-problemas` → `aguardando-revisao`
→ `revisao-com-erros` / `pronto`.

Depois, confira o xadrez e o formato (o importador recusa curso sem conferência; ver abaixo):

```bash
pnpm lessons:audit out/lesson-author/<slug>-agente/<slug>.pgn
pnpm lessons:import out/lesson-author/<slug>-agente/<slug>.pgn --check
```

A skill **`/gerar-licoes`** conduz tudo: rascunho tático, autores em paralelo, revisão,
`--check` e entrega, sem importar no banco por conta própria. Os dois agentes rodam em
`claude-opus-5-5` (autor com esforço `xhigh`, revisor `high`). As cópias versionadas ficam em
[`agents/`](agents/) e [`skill/gerar-licoes/`](skill/gerar-licoes/SKILL.md); para instalar,
copie para `.claude/agents/` e `.claude/skills/`.

## Fluxo completo (para cada abertura)

1. **Monte o esqueleto** num `.txt` (acima) ou num estudo da Lichess. Um estudo por repertório e por cor (a orientação do
   estudo diz a cor do aluno). Um capítulo por linha/variante, com os lances e, se quiser,
   anotações curtas suas. Deixe o estudo público ou não listado.
2. **Simule primeiro** (grátis, sem IA) para ver dossiês, cartões e custo estimado:

   ```bash
   pnpm lessons:generate --source tools/lesson-author/repertorios/abertura-do-bispo.txt --dry-run
   # ou: --source https://lichess.org/study/XXXXXXXX
   ```

3. **Gere:**

   ```bash
   pnpm lessons:generate --source https://lichess.org/study/XXXXXXXX
   ```

   Saem três arquivos em `out/lesson-author/`: o **PGN** anotado, o **relatório** (o que foi
   corrigido, o que ficou marcado, por que cada cartão foi escolhido e o custo) e o **dossiê**
   (exatamente o que a IA recebeu, para auditar).
4. **Revise na Lichess.** Crie um estudo novo e importe o PGN (cada partida vira um capítulo;
   escolha a orientação da cor do repertório). Procure por `[REVISAR`, corrija e apague as
   marcas. Leia os cartões: o título e a pergunta fazem sentido?
5. **Importe no app** pela linha de comando, com todos os capítulos da abertura juntos:

   ```bash
   pnpm lessons:import out/lesson-author/bispo-cap1.revisado.pgn out/lesson-author/bispo-cap14.revisado.pgn
   ```

   Ele usa o banco do `DATABASE_URL` (mostra qual antes de gravar) e recusa PGN com
   `[REVISAR`. Para produção, rode com o `DATABASE_URL` apontando para a URL pública do banco.
   Reimportar a mesma abertura substitui as lições (e zera o progresso dos alunos nelas).

## Os outros lances de cada posição

Numa abertura quase toda posição tem mais de um lance bom, e o curso ensina um. No lance do aluno
o PGN pode levar marcas dentro do comentário, que o importador grava em `Move.alternatives`:

```
{Texto do lance. [%also O-O:0.29,h3:0.04] [%miss dxe5:0.623:1.91:fxe5/Qh5+/g6] [%slip c3:0.337:0.51:e5]
[%why dxe5: abre a diagonal do seu rei. | c3: deixa passar o avanço do peão do rei.]}
```

- `also`: perde até 0,30 peão para o lance do livro (`lance:frequência`). Jogar um deles não é erro;
  o app pede o lance do livro. `[%also -]` diz que a posição foi medida e não tem nada a contar.
- `miss`: 5% ou mais jogam e perde 1 peão ou mais (`lance:frequência:perda:linha que castiga`).
- `slip`: o mesmo, com perda entre 0,30 e 1 peão. É um erro para a nota, como sempre foi.
- `why`: opcional, o que dá errado em um lance de `miss` ou `slip`, em uma frase de até 140 letras.
  O importador recusa frase maior ou de um lance que não está nas listas.

Qualquer lance, do aluno ou do adversário, pode levar `[%share 0.527]`: a parte das partidas do nível
do curso que chega à posição e joga este lance (`Move.share`). O `lessons:generate` escreve as marcas
sozinho, menos a `why`.

As regras estão em `packages/domain/src/entities/MoveAlternatives.ts` e `MoveShare.ts`. Para preencher
cursos que já estão no banco, sem reimportar: `pnpm lessons:alternatives <medidas.json> [--lances] [--apply]`.
Ele não apaga os motivos já escritos. Um PGN sem nenhuma marca não apaga as que o banco já tem.

## O minuto da aula de onde a ideia saiu

Num curso feito a partir das aulas de um professor, o comentário de um lance pode levar o vídeo e o
segundo em que a explicação começa, com ou sem uma frase curta dele. Uma marca por lance:

```
{Texto do lance. [%src https://video.exemplo.com/watch?v=abc 246 "a frase dele"]}
```

- O endereço é `https`, sem usuário e senha, de até 300 letras; o tempo é em segundos inteiros (246 é 4:06).
- A frase tem até 160 letras. Aspas, colchetes, chaves e o sinal de porcentagem dentro dela vão em
  código: `%22`, `%5B`, `%5D`, `%7B`, `%7D` e `%25`. O export escreve assim sozinho.
- O importador recusa a marca que não consegue ler e diz em que lance ela está.

Ela vale como o comentário: na atualização no lugar o PGN manda, e um PGN sem a marca tira o vídeo do
lance (o diff mostra cada um). As regras estão em `packages/domain/src/entities/MoveSource.ts`.

## Corrigir ou ampliar um curso publicado

Para mudar um curso que já tem alunos, atualize-o no lugar:

```bash
pnpm lessons:export <slug> docs/conteudo/<slug>/<slug>.pgn          # só lê: o curso como está no banco
# edite o PGN: corrija, renomeie, reordene, acrescente ou tire lições e cartões
pnpm lessons:update-in-place docs/conteudo/<slug>/<slug>.pgn --slug <slug>            # mostra o que muda
pnpm lessons:update-in-place docs/conteudo/<slug>/<slug>.pgn --slug <slug> --apply    # grava, com backup antes
```

Ninguém perde progresso:

- **A lição é reconhecida** pela chave (`[LessonKey]`, que o `lessons:export` escreve), pelo título ou,
  se ela foi renomeada, pelos lances. Para mudar título e lances de uma vez, parta do PGN exportado.
- **O cartão é a posição que ele pergunta**: pode mudar de título, de tipo e de lição.
- **O que sai do curso não é apagado**: some das telas e das revisões, e volta com o progresso se
  voltar ao PGN. Se outro cartão do mesmo tipo pergunta a mesma posição, a revisão continua nele, com a
  data mais próxima. Tirar lições pede a confirmação `--aposentar <n>`.

Cada `--apply` é uma publicação, guardada com o PGN. `--slug <slug> --versoes` lista todas, e
`--slug <slug> --versao <n> --apply` volta a uma delas.

Os PGN dos cursos ficam em `docs/conteudo/`, fora do repositório.

## Tutoriais: "Primeiros passos" e "Fundamentos"

Os tutoriais não usam IA: estão escritos em
[`src/tutorial/primeiros-passos.ts`](src/tutorial/primeiros-passos.ts) (como as peças se movem) e
[`src/tutorial/fundamentos.ts`](src/tutorial/fundamentos.ts) (do primeiro lance à primeira
abertura: valor das peças, xeque, mates básicos, táticas, princípios de abertura, armadilhas,
finais de peão). Cada lição tem uma demonstração e um capítulo `<lição> | Prática: ...` com
tarefas; no último passo, todas as respostas em `accept` valem (viram variações). `orientation:
'black'` faz o aluno jogar de pretas. O gerador joga cada lance no chess.js antes de escrever o
PGN — o importador para no primeiro lance inválido. A ordem em que o aluno
faz os tutoriais está em `TUTORIAL_SEQUENCE` (`packages/domain`), pelo slug do curso.

Nenhuma lição pode ensinar errado, e isso é conferido em duas camadas
([`src/tutorial/check.ts`](src/tutorial/check.ts)):

- **tabuleiro (chess.js, sempre):** todo lance é legal, o aluno joga com o lado certo e cada
  `proof` se confirma — `mate`, `check`, `stalemate`, `attacks: ['c7>e8']` (a peça de c7 ataca
  uma peça adversária em e8: o garfo de fato ataca as duas) e `through: ['b5>c6>e8']` (cravada
  ou espeto alinhados). Quando a prática promete material ("peça ganha", "ganhou a dama",
  "ganha material"), a linha principal precisa terminar com o aluno à frente, já descontada a
  melhor captura de volta do adversário;
- **engine (Stockfish, no Fundamentos):** nenhuma resposta aceita entrega a vantagem, e num passo
  `engine: 'best'` todo lance fora de `accept` é claramente pior, para o aluno que achou outro
  lance bom não ouvir que errou.

```bash
pnpm --filter @chess-openings/lesson-author tutorial         # gera content/primeiros-passos.pgn e content/fundamentos.pgn
pnpm --filter @chess-openings/lesson-author tutorial:check   # tabuleiro + engine (precisa de STOCKFISH_PATH)
pnpm lessons:import content/fundamentos.pgn --tutorial --check
pnpm lessons:import content/fundamentos.pgn --tutorial
```

> **Um arquivo por chamada; nunca reimporte `primeiros-passos.pgn`.** Reimportar um curso troca as
> lições e zera o progresso dos alunos nelas, e dois arquivos na mesma chamada viram um curso só.
> O importador recusa mais de um arquivo com `--tutorial`. O gerador reescreve os dois PGNs, mas só
> o tutorial novo ou alterado deve ser importado.

O teste `src/__tests__/tutorial-check.test.ts` roda as duas camadas (a de engine só com
`STOCKFISH_PATH`; o CI não tem Stockfish e pula) e prova que cada checagem reprova um caso
quebrado de propósito.

## As partes de um curso de abertura

`[Part "..."]`, no capítulo da lição (ou no primeiro desafio de uma série), diz em que parte do curso
ela fica: `start` (o que é uma abertura e a ideia desta), `lines` (as linhas; é o padrão, e não
precisa ser escrito), `middlegame`, `endgames` ou `games` (partidas modelo). Só as linhas são pedidas
de memória, voltam na revisão e trancam a próxima do mesmo ramo; o resto se joga uma vez. Exemplo
completo: `apps/api/test/fixtures/curso-completo.pgn`.

`lessons:audit` mede a cobertura só nas linhas. Numa partida modelo, o lance do aluno reprova quando
perde mais de um peão e avisa acima de meio, e a pergunta pode ter outro lance bom fora da lista.

### O que jogar quando a linha acaba

A folha "E agora?" vem entre o último lance da linha e a memória. São três marcas no cabeçalho do capítulo
da **demonstração** da linha (nunca na prática, num cartão ou fora das linhas):

| Marca | O que é | Regra |
|---|---|---|
| `[Next "frase \| lance: motivo \| ..."]` | O que o aluno conseguiu e o plano dele | frase até 16 palavras; de 1 a 3 lances, cada motivo até 12 |
| `[NextReply "lance"]` | A resposta mais jogada; "Jogar daqui" começa depois dela, na vez do aluno | opcional; sem ela, o adversário escolhe |
| `[NextElse "texto"]` | "Se o golpe não vier", no fim da lição | obrigatória com `[Next]`, até 25 palavras |

```
[Next "Um peão a mais, e o rei preto ficou no meio | O-O: o rei sai do centro | Re1: mira a coluna aberta"]
[NextReply "d6"]
[NextElse "Se ...d6 vier antes, jogue d3 e roque."]
```

Linha que acaba em mate não mostra a folha: vai direto para a memória, e o "Se o golpe não vier" aparece no
fim da lição. Nela o `[Next]` leva só a frase, sem lance e sem `[NextReply]`, e o `[NextElse]` é opcional.

```
[Next "O cavalo deu mate: o rei preto não tinha para onde ir"]
[NextElse "Se o rei escapar antes, jogue d3 e roque."]
```

Os lances vão em inglês, sem número (`Rxd6`, `O-O`), separados do motivo por dois-pontos. Dentro dos textos,
o lance das pretas vai com reticências (`...d6`) e a frase dispensa ponto final. O importador recusa lance
impossível, jogando os passos um depois do outro com o adversário passando a vez, e `[Next]` sem
`[NextElse]` numa linha que não acaba em mate. Linha sem as marcas fica como era, e `lessons:audit` avisa;
o primeiro lance, depois da resposta mais jogada, reprova quando perde mais de 0,40. Um PGN sem as marcas
não apaga o que está no banco; `[Next ""]` apaga.

## Lições de desafios

Uma lição para quem está começando pode ser uma série de desafios, um por tela, no lugar da
demonstração e da prática: capítulos `Lição | Desafio 1`, `Lição | Desafio 2`… O primeiro leva
`[LessonKey]`, `[Module]`, `[Promise]` e `[Takeaway]`, a frase que fica no fim da lição (até 25
palavras). Exemplo completo: `apps/api/test/fixtures/desafios.pgn`.

O pedido é o comentário antes do primeiro lance (até 25 palavras), com as marcas `[%csl]`/`[%cal]`.
**A resposta certa sai das regras do xadrez na importação**, não do autor.

| `[Challenge]` | O que a pessoa faz | Tags |
|---|---|---|
| `move` | um lance | `[Accept]`: `mate`, `check`, `capture`, `safe-capture`, `flee`, `block` ou `to:e4,e5`. Sem `[Accept]`, os lances certos são os escritos (com variantes) |
| `verdict` | diz se é mate | `[Choices "mate,check,stalemate"]` (padrão `mate,check`); pode ter um lance, jogado antes da pergunta |
| `squares` | toca em 1 a 8 casas | `[Accept]`: `king-flights`, `hanging`, `checker`, `attacked-by:e4` ou as casas (`e4,d5`) |
| `play` | joga até a meta | `[Goal]`: `mate`, `promote`, `capture-all`; `[Limit "15"]`; `[Rival]`: `still`, `random`, `defends`; `[Guided "1"]`: a seta mostra cada lance, desde o primeiro, e não conta como ajuda |

- `[After "..."]` é a frase depois do acerto.
- Erro conhecido: o lance marcado com `$2` (ou `?`) e um comentário, que vale mais que o motivo calculado.
- O importador para, com o número do capítulo, quando a posição é impossível, a regra não aceita
  nenhum lance ou aceita todos, ou a pergunta não tem resposta. `lessons:import <arquivo> --check`
  mostra cada resposta calculada, sem banco.

### Do JSON ao PGN (`lessons:challenges`)

```bash
pnpm lessons:challenges <pasta> --pgn curso.pgn        # confere o curso e escreve o PGN
pnpm lessons:challenges desafios.json                  # motor, base de finais e tabuleiro
pnpm lessons:challenges desafios.json --so-tabuleiro   # sem motor e sem internet
pnpm lessons:challenges desafios.json --frases         # lista também as frases que ele não sabe conferir
```

Um curso é uma pasta com um arquivo por lição. Exemplo com os quatro tipos:
[`src/__tests__/fixtures/curso-de-desafios`](src/__tests__/fixtures/curso-de-desafios).

```json
{ "curso": "Primeiros passos", "ordem": 1, "chave": "mate-com-duas-torres",
  "titulo": "O mate com duas torres", "promessa": "Dar o seu primeiro mate.",
  "fica": "Uma torre fecha a fileira, a outra dá o mate.",
  "desafios": [
    { "tipo": "move", "fen": "...", "pede": "Dê o mate.", "aceita": "mate",
      "erros": { "Td7": "A torre não ataca o rei." }, "acerto": "...",
      "casas": ["Gg8"], "setas": ["Ga1a8"] } ] }
```

- `chave` é a identidade da lição (`[LessonKey]`): nova, ou a da lição que ela substitui, para o
  progresso ficar. `promessa` tem até 90 letras e `fica`, a frase do fim da lição, até 25 palavras.
- `aceita` é uma regra da tabela acima, os lances ou as casas. `verdict` usa `lance`, `resposta` e
  `opcoes`; `play` usa `meta`, `limite`, `rival` e `guiado` (`true`: a seta
  antes de cada lance; o `pede` diz que é para seguir a seta).
- Os lances vão em português ou em inglês, um só dos dois em cada arquivo; no PGN saem em inglês.
- `casas` e `setas` são as marcas da pergunta, com a cor na frente (`G`, `R`, `Y` ou `B`).
- `parte` diz em que parte de um curso de abertura a lição fica (`start`, `middlegame`, `endgames`…; ver "As partes de um curso de abertura").
- `ensinaCasas: true` marca a lição que ensina o nome das casas. Antes dela, frase que diz "e4" é aviso.

O PGN só sai sem nenhum **ERRO**. Do curso, é erro ter dois nomes de curso na pasta, ordem repetida ou
pulada, chave ou título repetido, promessa ou `fica` acima do limite. Menos de 3 ou mais de 12 desafios
na lição é só aviso. As respostas não vão no PGN: o importador calcula de novo, e um teste compara as
duas contas.

O comando também confere um arquivo de lição sozinho, ou uma lista solta (`[...]` ou
`{ "desafios": [...] }`, com `id`, `licao` e `ordem` em cada desafio). Os nomes do app (`kind`, `ask`,
`rule`, `accept`, `after`, `misses`...) também servem nos desafios.

O que ele confere em cada desafio:

- **ERRO** (o comando sai com código 1): posição impossível ou vez trocada; lance aceito que não faz o
  que o pedido diz, perde material ou muda o resultado; lance que faz o que o pedido diz e ficou de
  fora; frase que o tabuleiro desmente ou com mais de 25 palavras.
- Com o motor, também é **ERRO**: lance aceito que fica 2 peões ou mais abaixo do melhor sem ganhar a
  partida, que entrega uma peça de graça ou que leva mate em até 6; lance em `erros` tão bom quanto o
  aceito em posição sem vantagem decidida, ou que dá mate em até 3 quando o aceito não dá mate mais rápido.
- **confira**: o programa não tem certeza, e uma pessoa olha. Aqui entram o lance aceito 1,5 a 2 peões
  abaixo do melhor, ou que ganha, mas longe do melhor, e o lance em `erros` que também ganha: a frase precisa dizer isso.
- Partida (`play`) contra `defends` que acaba em um lance é **ERRO**.
- De cada lição ele avisa: quantos mates pedidos têm o mate como único xeque, três ou mais vereditos
  seguidos com a mesma resposta, frases com nome de casa antes da hora e posição repetida.
- Em cada `play` ele joga três partidas seguindo a seta de ajuda. Se ela não chega à meta dentro do
  limite, é **confira**; com `guiado`, é **ERRO**.
- O pedido é lido por padrões ("dê o mate", "capture o cavalo com o bispo", "fuja", "entre na frente").
  Se nenhum serve, ele só avisa quando há outro lance tão bom quanto os aceitos.
- Das frases ele confere só fatos: peça e casa, fileira e coluna, fuga do rei, quem captura, quem entra
  na frente, defesa, xeque, mate e afogamento. As outras são contadas, não aprovadas.

As regras são lidas do tabuleiro de novo, sem usar o código do importador.

## Livros de finais (`lessons:livro`)

Um livro é um JSON em [`livros/`](livros/) com a mesma forma dos tutoriais (lição =
demonstração + prática, cada uma partindo de um FEN), para um agente escrever sem mexer em
código. O juiz é a **tablebase** (Syzygy, até 7 peças, pela API pública da Lichess): nenhum lance
da lição pode piorar o resultado de quem joga, e num passo `"engine": "best"` nenhum lance fora de
`accept` pode manter o resultado tão bem (numa vitória: tão rápido ou mais). Lição com mais de 7
peças vai para o Stockfish, com as regras dos tutoriais.

```bash
pnpm lessons:livro tools/lesson-author/livros/finais-essenciais.json      # confere e escreve content/livros/<nome>.pgn
pnpm lessons:livro tools/lesson-author/livros/finais-essenciais.json --licao Lucena   # só confere uma lição
pnpm lessons:livro --posicao "8/8/3k4/8/8/2K5/4P3/8 w - - 0 1"            # dossiê: cada lance com resultado e distância
pnpm lessons:import content/livros/finais-essenciais.pgn --check
```

O PGN só é escrito sem nenhum problema. O texto dos comentários não é conferido por código:
passe por um revisor. Plano e limites em `docs/estudio/specs/livros-de-finais.md`.

## Opções úteis

```bash
pnpm lessons:generate --source estudo.pgn --chapters 1,2      # só alguns capítulos
pnpm lessons:generate --source ... --model claude-fable-5-1    # comparar com o modelo mais capaz
pnpm lessons:generate --source ... --effort xhigh --fix-rounds 3
pnpm lessons:generate --source ... --max-critical 3 --max-traps 1
pnpm lessons:generate --help
```

- **Modelo**: padrão `claude-opus-5` com raciocínio adaptativo e esforço `high`. Para o POC,
  vale gerar o mesmo capítulo com `claude-fable-5-1` e comparar.
- **Estilo**: `style/exemplos.md` vai inteiro no prompt. Escrever 5–10 comentários seus ali é
  a alavanca de qualidade mais barata que existe.
- **Cache**: respostas de engine e explorer ficam em `.cache/lesson-author/` (na raiz). Rodar
  de novo depois de mexer no prompt não repete essas consultas.

## Conferindo um curso pronto

Duas medidas, para qualquer PGN de curso, escrito por pessoa ou por agente:

```bash
pnpm lessons:coverage <curso.pgn>   # até onde o curso acompanha o aluno em partidas de verdade
pnpm lessons:audit <curso.pgn>      # o xadrez está certo?
```

**`lessons:coverage`** parte de todas as partidas da abertura e segue o que o adversário joga em
cada faixa de rating: em quantas o aluno ainda tem resposta nos lances 3, 5, 8, 10 e 12, quanto
cada lição acrescenta e quais são os maiores buracos. "Treinado" é o que o app cobra (linha
principal e cartões); "escrito" inclui as variantes. Sai com erro se faltar resposta para algo que
aparece em 1% ou mais das partidas. Buraco deixado de propósito vai em `<curso>.dispensas.txt`,
com o motivo: `1.d4 g6: o mesmo esquema serve`. No `lessons:audit`, a mesma lista também mantém o
cartão daquela posição (raro ou fácil) e o lance do aluno que perde até 1,00, que vira aviso.

**`lessons:audit`** usa Stockfish, explorer e tabela de finais, e grava
`<curso>.conferencia.json` ao lado do PGN, com o hash do texto conferido.

| Bloqueia | Só avisa |
|---|---|
| Lance do aluno que perde mais de 0,50 (1,00 com dispensa; medido de novo em profundidade 22) | Perda de 0,25 a 0,50 |
| A mesma posição com dois lances cobrados | A segunda resposta só aparece numa variante |
| Cartão repetido ou que quase todos acertam; cartão que volta na revisão (Armadilha) em posição rara, menos de 0,5% das partidas e fora das dispensas | |
| Outro lance bom e popular que o cartão contaria como erro (falta em `[%also]`) | O mesmo, com um lance que quase ninguém joga ou que é bom por pouco |
| "Decisiva" abaixo de 3,00; "equilibrada" acima de 1,00; "melhor" com desvantagem | "Equilibrada" acima de 0,60; "melhor" abaixo de 0,25 |
| Linha citada no texto que não é legal | |
| Final com até 7 peças em que o lance muda o resultado | |
| Resposta do adversário em 1% ou mais das partidas sem lance do curso | Linha que acaba antes de uma resposta comum com um só lance bom |

`lessons:import` (e o `--check`) recusa o curso sem conferência, com bloqueio, ou com o PGN mudado
depois dela. Tutorial (`--tutorial`) é dispensado. Um lance ruim mostrado de propósito leva `?` no
PGN (`4. g4?`).

### Medindo os lances

Nenhum lance bom do aluno pode ser chamado de erro. `lessons:measure` mede toda posição em que o aluno
joga (teoria, prática e cartões) e grava `<curso>.medidas.json`, que `lessons:alternatives` leva ao
banco sem mexer em lição nem em progresso:

```bash
pnpm lessons:measure <curso.pgn>                         # finais e linhas jogadas em partidas
pnpm lessons:measure <curso.pgn> --sem-partidas          # posições montadas para a aula
pnpm lessons:alternatives <curso>.medidas.json --slug <slug>            # ensaio, não grava
pnpm lessons:alternatives <curso>.medidas.json --slug <slug> --apply
```

| Posição | Também serve | Deslize (ainda ganha) | Erro, com a linha que prova |
|---|---|---|---|
| Até 7 peças (base de finais) | mesmo resultado, até 2 lances mais lento | mesmo resultado, bem mais lento, ou entrega material | muda o resultado; até 6 por posição, os mais tentadores primeiro |
| Mais peças, com partidas | perde até 0,30 | perde até 1,00 | perde mais de 1,00 |
| Mais peças, `--sem-partidas` | perde até 0,30 | perde até 1,00 | perde mais de 1,00; até 6, os mais tentadores |

- **O enunciado manda.** Se ele pede mate, todo mate vale. Se pede captura, xeque, promoção, roque ou um
  lance de certa peça, vale todo lance que cumpre o pedido e mantém o resultado, e outro lance bom vira
  deslize, com o que foi pedido no motivo. Com "qualquer" ("leve a torre a qualquer casa da coluna"),
  vale tudo o que cumpre o pedido.
- Havendo mate em 1, ganhar de outro jeito é deslize: "Ainda ganha, mas havia mate agora."
- A demonstração de uma lição que tem exercício próprio só recebe os lances que também servem.
- Lance popular que passa do limite por pouco (perde até 0,50, ou até 0,80 onde o do curso seria a única
  resposta) é medido de novo, mais fundo, antes de virar erro.
- **Motivos**: saem do tabuleiro, só em português. Para trocar algum, `--motivos <arquivo>` com
  `[{ "fen", "san", "why" }]`. Num lance que também serve, o motivo passa a recusá-lo neste exercício.
  Motivo sem lugar é avisado, e a saída é com erro.
- **Frequência**: numa posição sem partidas é sempre 0. Ela nunca é inventada.
- Erro que acaba a partida na hora (afogamento) tem a linha vazia.
- O resumo lista o que ficou sem resposta, onde o curso joga um lance que rende menos e as **brigas**:
  uma lição cobrar um lance e chamar de erro o que outra ensina na mesma posição.
- Um tutorial só é gravado com `--slug`: as posições dele também existem nas aberturas.

### A ficha do curso

`lessons:import` (e o `--check`) também recusa o curso sem ficha: `content/fichas/<slug>.json`, ou o
arquivo de `--ficha` para um curso que não pode ficar neste repositório.

```json
{
  "promise": "Um esquema só contra as quatro respostas mais comuns a 1.d4.",
  "audience": "Quem joga de brancas contra adversários de 1000 a 1600 na Lichess",
  "outcomes": ["Montar a pirâmide c3, d4 e e3", "Levar o cavalo a e5", "Punir erros comuns"],
  "cover": "1.d4 d5 2.Bf4",
  "replies": { "1...d5": 53, "1...Nf6": 12, "1...e6": 10, "1...e5": 7 }
}
```

São exatamente três resultados, no idioma do curso, e só o que as lições ensinam. Nas frases de venda,
lance sem reticências: quem escolhe o curso ainda não lê `...c5`. `replies` é opcional: a porcentagem
das partidas em que o adversário joga cada resposta (explorer da Lichess, faixa do curso), que a
página do curso mostra em palavras ("1 em cada 5 partidas"). Ela é gravada aqui, nunca consultada. `cover` é opcional,
em inglês (SAN) desde o primeiro lance: a última posição vai para a capa. Sem ela, a capa sai da
primeira lição. Para mudar o texto de um curso que já está no ar, sem tocar nas lições:

```bash
pnpm lessons:update-in-place --fichas            # mostra o que muda em todos os cursos de content/fichas
pnpm lessons:update-in-place --fichas --apply    # grava
```

Importar de novo um curso que já tem aluno também é recusado: trocar as lições apagaria o progresso.
Use `lessons:update-in-place`; o erro mostra o comando.

## O que se joga em cada posição (`repertoire:count`)

O "Meu repertório" do site diz a cada aluno o lance que ele mais vai encontrar e para o qual não tem
resposta. Os números vêm de uma tabela lida aqui, offline: nenhum clique no site pergunta à Lichess.

```powershell
pnpm repertoire:count <curso.pgn> <outro.pgn> --saida posicoes.json
pnpm repertoire:import posicoes.json --check   # só confere o arquivo
pnpm repertoire:import posicoes.json           # grava no banco do DATABASE_URL
```

- **Que posições entram:** nas quatro faixas de rating, as que o aluno de cada curso encontra em 1 de
  cada 100 partidas ou mais, e as de quem não segue curso (respostas com 1 em 30 ou mais, contra cada
  lance que pelo menos 10% das pessoas escolhem).
- **Faixa:** o explorer usa a média do rating dos dois jogadores da partida.
- **Custo de um lance:** a diferença para o melhor, em peões. O melhor vem da avaliação em nuvem da
  Lichess; o lance que não está entre os cinco primeiros passa pelo Stockfish. Sem avaliação de 80% das
  partidas, a posição fica sem custo médio.
- **O que o lance faz** ("vigia e4", "abre o bispo de f8") sai de regras que jogam o lance no tabuleiro
  (`src/repertoire/move-facts.ts`). Cada regra tem teste de uma posição em que vale e de outra em que não.
- **Tempo:** uma requisição por vez. O que já foi lido fica no cache, então uma rodada interrompida
  continua de onde parou. `--sem-motor` lê só as partidas.
- Importar de novo troca as posições do arquivo e deixa as outras como estão.

## Cartões

| Tipo | Como é escolhido | O que o aluno faz |
|---|---|---|
| **Posição crítica** | Posição da lição (variante inclusive) em 0,5% ou mais das partidas em que 25% ou mais dos jogadores da faixa perdem 0,80 ou mais; com resposta única (a segunda a mais de 0,30), bastam 10% | Acha o lance (e a continuação curta) a partir daquela posição |
| **Armadilha** | A mesma regra, quando o adversário acabou de errar (1,5 peão ou mais), mesmo que a lição não tenha a linha | Pune o erro |

Cada posição vira cartão uma vez no curso, na primeira lição em que aparece.

No PGN, um cartão é um capítulo chamado `<título da lição> | Crítica: ...` ou
`<título da lição> | Armadilha: ...`, começando da posição (FEN) com a pergunta antes do
primeiro lance. Ao importar, o app pendura o cartão na lição de mesmo título. **Não renomeie
os capítulos de cartão** na Lichess, senão eles viram lições soltas.

## Resultados e próximos passos

O primeiro teste real (Claude Opus 5, capítulo 1 da Abertura do Bispo), as melhorias feitas
depois dele e o plano para testar o Claude Sonnet 5 na Batch API estão em
[`docs/teste-opus5-e-plano-sonnet5-batch.md`](docs/teste-opus5-e-plano-sonnet5-batch.md).

O repertório completo gerado com `lessons:draft`, o teste com o Claude Sonnet 5 (e por que ele
não saiu mais barato), como gastar menos, como desligar e religar a revisão automática e o
plano da Batch API estão em
[`docs/repertorio-completo-teste-sonnet5-e-custos.md`](docs/repertorio-completo-teste-sonnet5-e-custos.md).

## Custo

A simulação estima o custo; a geração real mede e mostra no relatório. Com `claude-opus-5`,
um capítulo de ~15 lances fica em torno de US$ 0,30–0,60 com a revisão independente. A
Abertura Inglesa inteira (3 capítulos, 47 lances) foi estimada em ~US$ 2.

## Limitações conhecidas

- O verificador confere fatos concretos (lances, peças, casas, avaliações). Ideias
  estratégicas ("o plano é b4–b5") só a revisão independente e você conseguem julgar.
- O nome dos capítulos da Lichess tem limite de tamanho; títulos de lição muito longos podem
  cortar o sufixo do cartão.
- Sem `LICHESS_TOKEN`, sem cartões. Sem Stockfish, poucas armadilhas.

## Desenvolvimento

```bash
pnpm --filter @chess-openings/lesson-author test
pnpm --filter @chess-openings/lesson-author typecheck
```

Os testes não usam rede nem IA: engine, explorer e o cliente da Anthropic são falsos. O
`pipeline.test.ts` cobre o ciclo inteiro (escrever → verificar → corrigir → marcar → PGN).
