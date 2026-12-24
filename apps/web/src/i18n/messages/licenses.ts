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
    maia: {
      title: 'Maia-1 (rede 1100)',
      what: 'A rede neural que faz o adversário das partidas responder como gente na abertura, e na partida inteira contra a Gabi e o Heitor. Foi treinada pelo projeto Maia Chess com partidas da Lichess e roda no seu navegador. O arquivo daqui são os pesos originais, convertidos para o formato ONNX.',
      license: 'Licença: GNU General Public License, versão 3 (GPL-3.0). Distribuída sem nenhuma garantia.',
      source: 'Código-fonte e pesos originais (maia-chess, maia-1100)',
      sourceFormat: 'Programa que lê e converte os pesos (lc0)',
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
      items: 'chess.js (BSD-2-Clause), React, Next.js, Zustand, jose e ONNX Runtime Web (MIT), ícones Lucide (ISC).',
      fonts: 'Fontes EB Garamond, Cormorant SC, Public Sans e JetBrains Mono: SIL Open Font License 1.1.',
      notices: 'Avisos de copyright e licenças de todos eles (texto, em inglês)',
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
      maia: {
        title: 'Maia-1 (1100 network)',
        what: 'The neural network that makes the opponent answer as people do in the opening, and through the whole game with Gabi and Heitor. It was trained by the Maia Chess project on Lichess games and runs in your browser. The file here holds the original weights, converted to the ONNX format.',
        license: 'Licence: GNU General Public License, version 3 (GPL-3.0). It comes with no warranty.',
        source: 'Source code and original weights (maia-chess, maia-1100)',
        sourceFormat: 'Program that reads and converts the weights (lc0)',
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
        items: 'chess.js (BSD-2-Clause); React, Next.js, Zustand, jose and ONNX Runtime Web (MIT); Lucide icons (ISC).',
        fonts: 'EB Garamond, Cormorant SC, Public Sans and JetBrains Mono fonts: SIL Open Font License 1.1.',
        notices: 'Copyright notices and licences of all of them (text)',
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
      maia: {
        title: 'Maia-1 (red 1100)',
        what: 'La red neuronal que hace que el rival responda como la gente en la apertura, y en toda la partida contra Gabi y Heitor. La entrenó el proyecto Maia Chess con partidas de Lichess y funciona en tu navegador. El archivo de aquí son los pesos originales, convertidos al formato ONNX.',
        license: 'Licencia: GNU General Public License, versión 3 (GPL-3.0). Se distribuye sin ninguna garantía.',
        source: 'Código fuente y pesos originales (maia-chess, maia-1100)',
        sourceFormat: 'Programa que lee y convierte los pesos (lc0)',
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
        items: 'chess.js (BSD-2-Clause); React, Next.js, Zustand, jose y ONNX Runtime Web (MIT); iconos Lucide (ISC).',
        fonts: 'Fuentes EB Garamond, Cormorant SC, Public Sans y JetBrains Mono: SIL Open Font License 1.1.',
        notices: 'Avisos de copyright y licencias de todos ellos (texto, en inglés)',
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
