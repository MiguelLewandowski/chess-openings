# Telas logadas, etapa 4 de 4: a galeria de aberturas vira biblioteca

Data: 14/12/2026. Rota: `/openings` (menu "Aberturas"). Não mexe em `/openings/[slug]`, no
painel, na lição nem no fecho da lição.

## Problema

A galeria logada era uma grade de cartões com quase o mesmo tabuleiro inicial como capa, um
tabuleiro gigante para uma abertura só (o "destaque") e o curso em outro idioma num bloco à
parte. Não dizia de relance o que o aluno já começou nem de que lado cada curso se joga.

## Ideia

A mesma linguagem da estante da landing (livros de tecido, capa 3D que abre e folheia, tábua de
nogueira), agora como biblioteca de escolha: prateleiras paradas, cada uma com um critério.

| Prateleira | O que entra |
|---|---|
| Continuar lendo | Cursos começados e não terminados (qualquer idioma, tutorial incluído). Primeiro o último estudado; depois o mais adiantado em proporção. Fita de seda no livro e "5 de 15" na capa. |
| De brancas / De pretas | Cursos do idioma da interface ainda não começados ou já terminados (terminados no fim). |
| Mais cursos | Curso cujo lado não se sabe (pago sem amostra e sem acesso). |
| Para começar | O tutorial do idioma da interface. |
| Em inglês / Em espanhol... | Uma prateleira por outro idioma, com o selo do idioma na capa. Nunca escondida. |

Cada livro fica em uma prateleira só ("onde está meu curso?" tem uma resposta).
Prateleira vazia não aparece.

## Interação

- Clicar no livro leva à página do curso (`/openings/[slug]`).
- Folhear: hover (onde há hover), foco do teclado, e no toque o 1º toque abre e o 2º entra.
- A prateleira não anda sozinha. Quando transborda, rola de lado (arraste no toque, trackpad,
  Shift + roda) e ganha setas; sem transbordar, sem setas.
- Um aparador de livros abre cada prateleira: é o espaço onde a capa do primeiro livro gira
  sem ser cortada pela borda.
- Livro em branco no fim da última prateleira de cursos: "Não achou a sua abertura? Peça um
  livro" leva ao diagnóstico, onde já existe o "Quero este curso" (o pedido precisa da família
  da abertura, que o diagnóstico descobre). Sem formulário novo nem API nova.

## Dados

Três pedidos para a biblioteca inteira: catálogo (`findAll`), capas públicas (`covers`) e o
progresso do aluno (`progress/profile`), em vez de dois pedidos por curso. Só o curso pago sem
capa pública abre a 1ª lição para achar a capa (como antes).

## Fora do escopo (decidido)

- Busca/filtro: com 5 a 10 livros as prateleiras por lado já são o filtro; volta quando o
  catálogo crescer.
- Arrastar com o mouse: as setas e o trackpad cobrem; o toque arrasta nativo.
- O selo "Combina com o seu estilo" do cartão antigo saiu com o cartão.

## Testes

- `lib/library.ts` (Vitest): agrupamento, ordem do "Continuar lendo", terminados no fim,
  tutorial, outros idiomas, lado desconhecido, independência da ordem da API.
- Navegador (Playwright headless): 1280/390, claro/escuro, pt/en/es, conta zerada e conta
  com cursos começados, livro aberto no hover e no toque, 2º toque entra, sem rolagem lateral
  da página; landing conferida depois da troca de escopo do CSS (`.landing` -> `.bookshop`).
