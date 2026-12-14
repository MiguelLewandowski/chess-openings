# Telas logadas "caderno de estudo", etapa 1 de 4: fundação + painel

Data: 14/12/2026. Direção aprovada: protótipo `docs/estudio/prototipos/telas-logadas/v2-caderno.html`
(clone principal), com os ajustes do Miguel: pauta e margem vermelha só no painel e no índice do
curso; a lição em papel liso (etapa 3); a biblioteca é a estante da landing (etapa 4); "Minha nota"
fica para depois.

Narrativa: na landing você escolhe o livro na livraria; no app você estuda no seu caderno.

## Objetivo

1. **Fundação visual reutilizável** do caderno, em claro e escuro, só com tokens:
   papel, pauta, margem vermelha, tinta azul, marca-texto, fita adesiva, riscos de contagem,
   progresso a lápis e cores de pano dos livros. Tipografia: EB Garamond (display da landing) e o
   itálico dela como "letra de tinta", com moderação (data, notas de margem). Nenhuma fonte nova.
2. **Painel** (`/painel`) como tela de entrada depois do login, no lugar do perfil, que tinha virado
   gaveta misturada (próxima lição, aberturas, nível, revisões, sequência e preferências juntos).

## Como os melhores fazem o "hoje" (e o que pegamos)

- **Duolingo (home)**: um único nó pulsando, "começar". Uma ação principal, sem competir.
- **Anki / Mochi**: a contagem de cartões vencidos é o centro; o resto é lista.
- **Readwise (Daily Review)**: "revisão de hoje, ~5 min": contagem + tempo estimado baixa a barreira.
- **Things (Today)**: lista curta do dia; o que foi feito fica riscado embaixo, sem sumir.

Aplicação: o "Plano de hoje" tem no máximo três caixinhas; a primeira pendente é a ação principal
(botão cheio), as outras são links discretos; o que já foi feito vai para baixo, riscado.

## Estados

| Estado | Como é detectado | Plano de hoje |
|---|---|---|
| Aluno novo / primeira visita | `lastStudyDate` nulo e nenhuma revisão agendada | 1. Abrir o primeiro livro (a próxima lição da API, que para quem nunca estudou é o tutorial "Primeiros passos"), principal; 2. quiz de estilo (só se não fez); 3. diagnóstico no Lichess/Chess.com |
| Com revisões | revisões vencidas > 0 | 1. Revisar N (minutos estimados, quebra por curso), principal; 2. próxima lição |
| Em dia | 0 vencidas | 1. Próxima lição, principal; riscado: "revisões em dia" (se já tinha agendadas) |
| Já estudou hoje | `streakStatus === 'active'` | item riscado "o dia já conta" no fim |
| Visitante | e-mail de visitante | igual aos demais; o aviso de visitante do shell já convida a criar conta |

Margem: "Dias seguidos" em riscos de contagem (grupos de 5) com frase da situação da sequência;
"A que mais escapou": entre as revisões vencidas, a de menor fator de facilidade SM-2 (abaixo do
inicial 2,5, ou seja, já teve erro), colada com fita, com link para revisar. Sem dado: estado
vazio humano ("quando uma posição escapar, ela fica colada aqui").

Embaixo: "Meus cadernos" = cursos com pelo menos uma lição feita, mais o curso da próxima lição;
cada um com aba de pano, progresso a lápis "X de Y" e link para o curso. Link para a biblioteca
(`/openings`) para começar um caderno novo. Sem cadernos: convite para abrir o primeiro.

## Dados usados (todos já existentes)

- `GET /progress/profile` (`UserProfile`): streak, `lastStudyDate`, contagens de revisão,
  `continueLesson`, progresso por curso, estilo.
- `GET /progress/reviews/due`: lista das vencidas (contagem, quebra por curso, link da primeira).

Duas adições pequenas, sem endpoint novo (CQRS-lite: só leitura):
- `OpeningProgress.isTutorial` no read-model do domínio (a API já seleciona o campo): o tutorial
  ganha o pano ocre e o rótulo "tutorial", como na estante.
- `easinessFactor` na resposta de `/progress/reviews/due`, para "a que mais escapou".

Estimativa de minutos: 45 s por revisão (uma linha curta jogada de memória), arredondado para
cima, mínimo 1 min. Lógica pura em `apps/web/src/lib/today-plan.ts`, com testes Vitest.

## Perfil

`/profile` continua existindo e passa a ser "você e suas configurações": estilo, nível, sequência
da semana, estatísticas de revisão, notação e idioma. A próxima lição e a lista de aberturas saem
dele (agora estão no painel).

## Navegação

- Login, cadastro, "/" logado e as telas de erro levam ao `/painel`.
- Sidebar: novo item "Hoje" no topo; o logo aponta para o painel.

## Fora de escopo

- Índice do curso (etapa 2), lição em papel liso (etapa 3), estante como biblioteca (etapa 4).
- "Minha nota" (precisa de backend).
- Tabuleiro na nota "a que mais escapou" (a API não entrega a posição da revisão; fica o nome).
- Histórico de "o que foi feito hoje" por item (não há registro diário; só "estudou hoje").
- Estante da landing e quiz (outros trabalhos em andamento).
