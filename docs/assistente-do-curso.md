# Assistente do curso

A pergunta dentro da lição ("Pergunte ao assistente do curso"). O código junta os fatos (lances, conta do
motor, trechos das aulas), o modelo só escreve, e o código confere a resposta antes de ela aparecer.
Nasce desligado em todo lugar.

## O que precisa para aparecer

1. `ANTHROPIC_API_KEY` na API. Sem ela a rota responde 404 e a lição não mostra nada.
   `ASSISTANT_MODEL` troca o modelo (padrão em `apps/api/src/common/env.ts`).
2. O material do curso carregado (abaixo). Sem ele o assistente responde só com o motor.
3. O curso ligado em `/admin/cursos/relatorio`, onde também fica o teto de gasto do mês.

Desligar é o mesmo caminho: apagar a chave desliga todos; o botão desliga um curso. Nenhum dos dois
precisa de deploy. Passou do teto, o campo some até o mês virar.

## Carregar o material

```bash
pnpm assistant:load <slug do curso> --trechos <arquivo.jsonl> --motor <arquivo.json>           # só mostra
pnpm assistant:load <slug do curso> --trechos <arquivo.jsonl> --motor <arquivo.json> --apply   # grava
```

Os dois arquivos trazem a aula de alguém: ficam fora do repositório, e só entram com a autorização
de quem deu a aula.

**Trechos**, um objeto JSON por linha:

| Campo | O que é |
|---|---|
| `key` | identidade do trecho; a mesma chave regrava o mesmo trecho |
| `title`, `url` | nome da aula e endereço `https://` do vídeo (o segundo é posto pelo código) |
| `startsAt` | segundo em que o trecho começa |
| `text` | a fala já arrumada, com os lances em notação |
| `boards` | as posições na tela durante o trecho, em FEN |
| `words` | `[[segundo, "palavra", 1]]`, a fala crua; `1` quando duas transcrições concordam, e só essas aparecem entre aspas |
| `skip` | `true` deixa o trecho de fora (propaganda, aula não liberada) |

**Motor**, um objeto: a chave são os quatro primeiros campos do FEN, o valor é a lista de linhas, a
melhor primeiro: `[{ "san": ["b3", "Nc6"], "cp": 20, "mate": null }]`, com `cp` do lado das brancas.
Posição que falta aqui cai no que os lances da lição já sabem (`Move.alternatives`).

## Onde está cada coisa

| Peça | Arquivo |
|---|---|
| A ordem de tudo, limites e teto | `packages/domain/src/use-cases/AskCreatorAssistant.ts` |
| Frases escritas pelo código | `packages/domain/src/entities/AssistantPhrases.ts` |
| Fatos da posição | `apps/api/src/infrastructure/assistant/position-reader.service.ts` |
| Regras que barram uma resposta | `apps/api/src/infrastructure/assistant/answer-checker.service.ts` |
| Busca nas aulas | `apps/api/src/infrastructure/assistant/search/` |
| Instruções do modelo, por versão | `apps/api/src/infrastructure/assistant/instructions.ts` |

A busca é medida em `apps/api/test/assistant-search.e2e-spec.ts`, com uma coleção inventada: mudança
que acha menos quebra o teste.
