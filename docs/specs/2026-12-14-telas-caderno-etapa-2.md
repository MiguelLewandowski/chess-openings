# Telas logadas "caderno de estudo", etapa 2 de 4: a página do curso

Data: 14/12/2026. Base: etapa 1 (PR #59, fundação do caderno e painel). Protótipos de referência
(clone principal, `docs/estudio/`): `prototipos/telas-logadas/v2-caderno.html` (índice pautado +
"O que já anotei") e `v1-minha-estante.html` (capa + sumário).

## Problema

`/openings/[slug]` hoje é uma lista longa e sem ritmo: o mesmo nome repetido ("Defesa
Berlinense" 6 vezes na Abertura do Bispo), um cadeado cinza para cada lição ainda fechada
(12 cadeados iguais chamando atenção), nenhum progresso nem próximo passo no alto e espaço vazio
no desktop. Títulos como "6...Bg4 7.Db3 Dd7: o cavalo salta para e5" aparecem crus.

## Como os melhores fazem (e o que pegamos)

- **Chessable (página do curso)**: capa + progresso + um botão grande que muda de "Learn" para
  "Review (N due)" quando há revisão vencida; capítulos em lista com contagem "x/y".
- **Anki / Readwise**: revisão vencida vem antes de conteúdo novo (o que está sendo esquecido
  agora vale mais que empilhar coisa nova).
- **Kindle / livro físico**: sumário numerado de ponta a ponta, capítulo como cabeçalho, o item
  em que você parou marcado; nada de cadeado, o que vem depois só fica "à frente".
- **Notion / caderno de estudo**: a coluna de anotações ao lado do índice.

## A página

1. **Topo (capa + resumo)**: capa estática do livro com o mesmo visual da estante (pano da cor do
   curso via `clothFor`, lado "de brancas/de pretas", mini tabuleiro da posição da capa, idioma
   quando difere da interface). Ao lado: título, a linha da abertura em notação (a mesma da capa,
   ex. `1.e4 c6 2.d4 d5 3.exd5 cxd5 4.Bd3`), progresso "X de Y lições" a lápis e **uma** ação
   principal.
2. **Índice** (folha pautada `NotebookSheet`): lições numeradas de 1 a N no curso inteiro,
   agrupadas pelo ramo que a API já devolve ("Contra 4...Cc6"). Cada linha: número, título
   legível, lances em fonte menor e o estado: feita = ✓ em tinta; atual = marca-texto + "aqui";
   bloqueada = só texto mais claro (sem ícone); fora da amostra grátis = texto claro e um único
   aviso de desbloqueio. XP máximo da lição na coluna da direita das abertas.
3. **O que já anotei** (coluna ao lado no desktop, abaixo no celular): o **plano** das lições
   concluídas, escrito em tinta, com 1–2 mini tabuleiros colados com fita (a posição em que o
   plano vale). As três mais recentes à vista, o resto numa expansão. Sem lição concluída: estado
   vazio humano ("cada lição que você terminar deixa aqui o plano dela").

### Ação principal (decisão)

| Situação | Botão | Por quê |
|---|---|---|
| Revisões vencidas deste curso | "Revisar N cartões deste curso" (vai à mais antiga) + link discreto "ou continuar na lição N" | Revisão vencida é o que está escapando agora; lição nova só soma revisão. Mesma ordem do painel (etapa 1) e do Chessable. |
| Nada feito (visitante, aluno zerado) | "Começar pela lição 1" | Convite claro, sem jargão. |
| Em andamento | "Continuar na lição N" | O próximo passo do sumário. |
| Tudo feito, sem revisão vencida | sem botão cheio; frase "curso completo, as revisões voltam no dia marcado" | Não inventar tarefa. |

"Cartões" e não "linhas": a revisão traz a prática da lição e os cartões de posição crítica e de
armadilha; "linha" prometeria menos do que vem.

### Títulos repetidos

`lessonTitleParts` passa a entender também "<lances>: <nome>" (cursos da Caro-Kann). No índice,
dentro de um ramo:
- nome que se repete em 2+ lições sobe para o cabeçalho do ramo ("Contra 2...Cf6 · Defesa
  Berlinense") e cada linha passa a mostrar o que a distingue: os lances depois do tronco comum,
  renumerados ("3...d5", "3...Bc5 4.Cf3 d6");
- lições sem nome (só lances) recebem o mesmo tratamento;
- nomes únicos continuam como estão, com os lances embaixo em fonte menor.

Lógica pura em `apps/web/src/lib/course-index.ts` (Vitest).

## Dados

- Já existentes: `GET /openings/:slug` (trilha, estado por lição, acesso), `GET /openings/covers`
  (posição e lado da capa), `GET /progress/reviews/due` (filtradas pelas lições deste curso).
- **Leitura nova, mínima** (CQRS-lite): `OpeningDetail.notes: LessonNote[]` com
  `{ lessonId, plan, fen }` só das lições que o aluno logado **concluiu** (nada para visitante, e
  nada de conteúdo de lição paga vaza). O plano é o comentário final que o lesson-author grava na
  teoria ("Plano: ..."); a extração é função pura do domínio (`lessonPlanOf`), testada no
  domínio. Cursos sem plano gravado (ex.: Abertura do Bispo local, tutorial) mostram o estado
  vazio com outra frase ("este curso ainda não tem anotações de plano").
- Nenhuma escrita nova.

## Fora do escopo

Tela da lição (etapa 3), estante da landing (`Bookshelf.tsx` não muda; a capa estática é um
componente próprio em `components/notebook/`), escolha de caminho (`PathChoice`) além do visual
herdado, painel.

## Pronto quando

- pt, en, es; claro e escuro; 390 px sem rolagem lateral.
- `pnpm lint`, `pnpm build`, `pnpm test` limpos.
- Prints 1280/390 claro/escuro dos estados: visitante, zerado, no meio, com revisões, completo.
- Roteiro e2e em `docs/testes-e2e/`.
