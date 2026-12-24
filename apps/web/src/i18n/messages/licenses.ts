import { defineMessages } from '../define'

// The /licencas page: the free software the app delivers to the browser and its licences.
export const licenses = defineMessages(
  {
    title: 'Licenças',
    intro: 'A Casa Philidor usa programas livres. Alguns deles chegam ao seu navegador junto com o site, e estas são as licenças deles.',
    stockfish: {
      title: 'Stockfish 19',
      what: 'O motor de xadrez das partidas de treino e da barra de avaliação. Roda no seu navegador, compilado para WebAssembly pelo projeto stockfish.js (versão 19.0.0).',
      license: 'Licença: GNU General Public License, versão 3 (GPL-3.0). Você pode copiar, estudar, modificar e redistribuir o Stockfish nos termos dessa licença. Ele é distribuído sem nenhuma garantia.',
      sourceBuild: 'Código-fonte desta versão (stockfish.js 19.0.0)',
      sourceEngine: 'Código-fonte do Stockfish 19',
    },
    chessground: {
      title: 'Chessground 9.2.1',
      what: 'O tabuleiro que você arrasta e clica, feito pelo Lichess.',
      license: 'Licença: GNU General Public License, versão 3 ou posterior (GPL-3.0-or-later).',
      source: 'Código-fonte desta versão (chessground 9.2.1)',
    },
    gplText: 'Texto completo da licença GPL-3.0',
    others: {
      title: 'Outros componentes',
      items: 'chess.js (BSD-2-Clause), React, Next.js, Zustand e jose (MIT), ícones Lucide (ISC).',
      fonts: 'Fontes EB Garamond, Cormorant SC, Public Sans e JetBrains Mono: SIL Open Font License 1.1.',
      notices: 'Avisos de copyright e licenças de todos eles (texto, em inglês)',
    },
    site: {
      title: 'O código deste site',
      what: 'A parte que roda no seu navegador é software livre, sob a GNU General Public License, versão 3 ou posterior (GPL-3.0-or-later), sem nenhuma garantia.',
      out: 'Os textos dos cursos e do site, o nome, o logo e os desenhos não fazem parte dessa licença.',
      source: 'Código-fonte desta versão',
    },
    drawings: {
      title: 'Peças e dados de xadrez',
      pieces: 'Peças do tabuleiro: desenho "cburnett", de Colin M. L. Burnett. Licença: GNU General Public License, versão 2 ou posterior (GPL-2.0-or-later).',
      data: 'Puzzles e nomes de aberturas: bases abertas da Lichess, em domínio público (CC0).',
      puzzles: 'Base de puzzles da Lichess',
      openings: 'Lista de nomes de aberturas da Lichess',
    },
    back: 'Voltar ao início',
  },
  {
    en: {
      title: 'Licences',
      intro: 'Casa Philidor uses free software. Some of it reaches your browser with the site, and these are its licences.',
      stockfish: {
        title: 'Stockfish 19',
        what: 'The chess engine of the practice games and of the evaluation bar. It runs in your browser, compiled to WebAssembly by the stockfish.js project (version 19.0.0).',
        license: 'Licence: GNU General Public License, version 3 (GPL-3.0). You may copy, study, modify and redistribute Stockfish under that licence. It comes with no warranty.',
        sourceBuild: 'Source code of this version (stockfish.js 19.0.0)',
        sourceEngine: 'Source code of Stockfish 19',
      },
      chessground: {
        title: 'Chessground 9.2.1',
        what: 'The board you drag and click, made by Lichess.',
        license: 'Licence: GNU General Public License, version 3 or later (GPL-3.0-or-later).',
        source: 'Source code of this version (chessground 9.2.1)',
      },
      gplText: 'Full text of the GPL-3.0 licence',
      others: {
        title: 'Other components',
        items: 'chess.js (BSD-2-Clause); React, Next.js, Zustand and jose (MIT); Lucide icons (ISC).',
        fonts: 'EB Garamond, Cormorant SC, Public Sans and JetBrains Mono fonts: SIL Open Font License 1.1.',
        notices: 'Copyright notices and licences of all of them (text)',
      },
      site: {
        title: 'The code of this site',
        what: 'The part that runs in your browser is free software, under the GNU General Public License, version 3 or later (GPL-3.0-or-later), with no warranty.',
        out: 'The texts of the courses and of the site, the name, the logo and the drawings are not part of that licence.',
        source: 'Source code of this version',
      },
      drawings: {
        title: 'Pieces and chess data',
        pieces: 'Board pieces: the "cburnett" set, drawn by Colin M. L. Burnett. Licence: GNU General Public License, version 2 or later (GPL-2.0-or-later).',
        data: 'Puzzles and opening names: open databases of Lichess, in the public domain (CC0).',
        puzzles: 'The Lichess puzzle database',
        openings: 'The Lichess list of opening names',
      },
      back: 'Back to the start',
    },
    es: {
      title: 'Licencias',
      intro: 'Casa Philidor usa programas libres. Algunos llegan a tu navegador junto con el sitio, y estas son sus licencias.',
      stockfish: {
        title: 'Stockfish 19',
        what: 'El motor de ajedrez de las partidas de práctica y de la barra de evaluación. Funciona en tu navegador, compilado a WebAssembly por el proyecto stockfish.js (versión 19.0.0).',
        license: 'Licencia: GNU General Public License, versión 3 (GPL-3.0). Puedes copiar, estudiar, modificar y redistribuir Stockfish en los términos de esa licencia. Se distribuye sin ninguna garantía.',
        sourceBuild: 'Código fuente de esta versión (stockfish.js 19.0.0)',
        sourceEngine: 'Código fuente de Stockfish 19',
      },
      chessground: {
        title: 'Chessground 9.2.1',
        what: 'El tablero que arrastras y pulsas, hecho por Lichess.',
        license: 'Licencia: GNU General Public License, versión 3 o posterior (GPL-3.0-or-later).',
        source: 'Código fuente de esta versión (chessground 9.2.1)',
      },
      gplText: 'Texto completo de la licencia GPL-3.0',
      others: {
        title: 'Otros componentes',
        items: 'chess.js (BSD-2-Clause); React, Next.js, Zustand y jose (MIT); iconos Lucide (ISC).',
        fonts: 'Fuentes EB Garamond, Cormorant SC, Public Sans y JetBrains Mono: SIL Open Font License 1.1.',
        notices: 'Avisos de copyright y licencias de todos ellos (texto, en inglés)',
      },
      site: {
        title: 'El código de este sitio',
        what: 'La parte que funciona en tu navegador es software libre, bajo la GNU General Public License, versión 3 o posterior (GPL-3.0-or-later), sin ninguna garantía.',
        out: 'Los textos de los cursos y del sitio, el nombre, el logo y los dibujos no forman parte de esa licencia.',
        source: 'Código fuente de esta versión',
      },
      drawings: {
        title: 'Piezas y datos de ajedrez',
        pieces: 'Piezas del tablero: dibujo "cburnett", de Colin M. L. Burnett. Licencia: GNU General Public License, versión 2 o posterior (GPL-2.0-or-later).',
        data: 'Problemas y nombres de aperturas: bases abiertas de Lichess, en dominio público (CC0).',
        puzzles: 'Base de problemas de Lichess',
        openings: 'Lista de nombres de aperturas de Lichess',
      },
      back: 'Volver al inicio',
    },
  },
)
