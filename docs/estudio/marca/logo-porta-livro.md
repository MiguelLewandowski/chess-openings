# Casa Philidor: guia de uso do logo "Porta-livro"

**A ideia em uma frase:** um selo redondo de biblioteca (ex-libris) com uma torre de xadrez cuja porta é um livro aberto: aqui se entra no xadrez pelos livros.

Decisão do Miguel em 17/12/2026: variação "1, Porta-livro" do conceito D (`docs/estudio/prototipos/logo/d-variacoes/v1/`). Substitui o monograma CP de 13/12/2026 (`kit-casa-philidor/`, guardado só como histórico).

## 1. Arquivos

Pasta `logo-porta-livro/`. Tudo em curvas, sem fonte instalada. Gerados por `logo-porta-livro/fonte/build_kit.py` (o script também regrava `apps/web/src/components/ui/brand-paths.ts`, de onde o app tira o desenho).

| Peça | Arquivo | Para quê |
|---|---|---|
| Símbolo | `simbolo-papel.svg`, `simbolo-madeira.svg` | selo do app, avatar, carimbo; a partir de 25 px |
| Símbolo pequeno | `simbolo-pequeno-papel.svg` | 24 px ou menos: favicon, selo nas capas dos livros |
| Horizontal | `lockup-papel.svg`, `lockup-madeira.svg` | cabeçalho, barra lateral, rodapé, cartões de compartilhar |
| Navegador | `favicon.svg` (troca sozinho para creme no modo escuro); `favicon.ico` 16/32/48 no app | aba |
| App | `icone-512.svg` (fonte); PNG 180 / 192 / 512 no app | tela inicial do celular |
| Redes | `og-image.svg` (fonte); `og-image.png` 1200x630 no app | prévia de link |

Uma cor: `simbolo-preto.svg`, `simbolo-branco.svg`, `lockup-preto.svg`, `lockup-branco.svg` (carimbo, gravação, sobre foto). Fontes dos ícones de app: `icone-apple-180.svg`, `icone-192.svg`, `icone-512.svg`.

## 2. Cores

Uma tinta só. A cor fica com as capas dos livros do app, não com o logo.

| Nome | Hex | Onde |
|---|---|---|
| Tinta de carimbo | `#1C1915` | logo sobre papel |
| Creme | `#F3E7D0` | logo sobre a madeira e no modo escuro |
| Papel (fundo) | `#F6F0E4` | fundo do ícone de app e da imagem OG |

No app o logo usa os tokens `ink-900` (papel) e `on-wood` (madeira), que mudam junto com o tema. Contraste: tinta sobre papel 15,4:1; creme sobre madeira 11,7:1.

## 3. Área de proteção

Chame de **x** a largura de uma ameia da torre (26 de 256, cerca de 1/10 do selo). Deixe pelo menos **1x** livre em volta do selo e entre o selo e qualquer outro elemento. No lockup, o espaço entre o selo e o nome já está desenhado (44 de 256): não aperte.

## 4. Tamanho mínimo

| Peça | Tela | Impresso |
|---|---|---|
| Símbolo | 25 px | 8 mm |
| Símbolo pequeno | 16 px | 5 mm |
| Horizontal | 28 px de altura | 9 mm de altura |

Abaixo de 25 px use o símbolo pequeno: o livro do símbolo normal vira mancha a 16 px (testado).

## 5. O que mudou no refino (em relação ao protótipo v1)

- **Centro óptico:** a torre subiu 7 unidades (de 256). O anel do selo ficou com a mesma espessura em cima e embaixo (cerca de 30) e a torre deixou de parecer caída.
- **Livro mais legível:** a lombada passou de 5 para 8 unidades (1 px inteiro a 32 px) e cada página ganhou 1 de largura.
- **Corte pequeno novo:** torre maior e mais grossa, ameias de 36 e vãos de 14, e o livro ocupa a porta toda (páginas de 32, lombada de 16 = 1 px a 16 px). O favicon do protótipo trocava o livro por um arco; agora o livro aparece até na aba.
- **Nome maior no lockup:** corpo 150 em vez de 112 (de 256). Com 112, na barra de 32 px o nome ficava com 14 px de corpo, menor que os links ao lado; com 150 fica com cerca de 19 px.
- **Ícones de app:** selo a 72% do lado em 192 e 512 (cabe no círculo seguro do ícone "maskable" do Android) e 80% no ícone de 180 do iPhone, sempre em tinta sobre papel.
- Auditoria SVG (`svg_audit.py` da skill de logo): símbolo e corte pequeno 100/100. No lockup ela só avisa "muitos pontos", esperado em letras serifadas em curvas.

## 6. Não faça

- Esticar, girar, inclinar ou pôr sombra, contorno, brilho ou degradê.
- Colorir partes diferentes (torre de uma cor, livro de outra): é uma tinta só.
- Tirar o selo e usar a torre solta, ou trocar o livro por um arco.
- Usar o símbolo normal abaixo de 25 px.
- Pôr o logo sobre foto ou estampa sem uma caixa lisa por baixo.
- Redesenhar o nome em outra fonte ou mudar o espaço entre o selo e o nome.

## 7. Pendências

- Sem busca de marca registrada no INPI.
- EB Garamond é OFL: pode ser usada em logo.
