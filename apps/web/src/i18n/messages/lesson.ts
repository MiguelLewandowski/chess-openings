import { defineMessages } from '../define'

// The lesson screen around the board: header, links to the next step and the training cards.
export const lesson = defineMessages(
  {
    title: 'Lição',
    loading: 'Arrumando as peças.',
    loadingSlow: 'A internet está lenta. As peças já vêm.',
    incomplete: {
      title: 'Lição incompleta',
      body: 'Esta lição ainda não tem exercícios configurados.',
    },
    backToPath: 'Voltar ao curso',
    backToPathOf: 'Voltar ao curso: {opening}',
    backToLesson: 'Voltar à lição',
    nextCard: 'Próximo cartão',
    nextLesson: 'Próxima lição',
    // After the last lesson of a tutorial: the next tutorial, or an opening after the last one.
    nextCourse: 'Próximo curso: {name}',
    chooseOpening: 'Escolher uma abertura',
    cards: {
      title: 'Cartões de treino',
    },
    reader: {
      start: 'Posição inicial',
      backToToday: 'Voltar para Hoje',
      nextReview: { one: 'Próximo cartão (falta 1)', other: 'Próximo cartão (faltam {count})' },
      closeDay: 'Fechar o dia',
      // The interlude between lessons: a few due cards, played now or skipped (see quick-review).
      quick: {
        play: { one: 'Revisar 1 cartão antes', other: 'Revisar {count} cartões antes' },
        nextCard: { one: 'Próximo cartão (falta 1)', other: 'Próximo cartão (faltam {count})' },
        back: 'Voltar de onde parei',
      },
      evaluation: {
        title: 'Avaliação do Stockfish, em peões: o sinal + favorece as brancas, o − as pretas.',
        equal: 'Posição equilibrada',
        slight: { white: 'Brancas um pouco melhores', black: 'Pretas um pouco melhores' },
        clear: { white: 'Brancas claramente melhores', black: 'Pretas claramente melhores' },
        decisive: { white: 'Brancas com vantagem decisiva', black: 'Pretas com vantagem decisiva' },
        mate: { white: 'Brancas dão mate em {value}', black: 'Pretas dão mate em {value}' },
        mated: { white: 'Xeque-mate: as brancas venceram', black: 'Xeque-mate: as pretas venceram' },
      },
    },
  },
  {
    en: {
      title: 'Lesson',
      loading: 'Setting up the pieces.',
      loadingSlow: 'The internet is slow. The pieces are on their way.',
      incomplete: {
        title: 'Lesson not ready',
        body: 'This lesson has no exercises set up yet.',
      },
      backToPath: 'Back to the course',
      backToPathOf: 'Back to the course: {opening}',
      backToLesson: 'Back to the lesson',
      nextCard: 'Next card',
      nextLesson: 'Next lesson',
      nextCourse: 'Next course: {name}',
      chooseOpening: 'Pick an opening',
      cards: {
        title: 'Training cards',
      },
      reader: {
        start: 'Starting position',
        backToToday: 'Back to today',
        nextReview: { one: 'Next card (1 left)', other: 'Next card ({count} left)' },
        closeDay: 'Close the day',
        quick: {
          play: { one: 'Review 1 card first', other: 'Review {count} cards first' },
          nextCard: { one: 'Next card (1 left)', other: 'Next card ({count} left)' },
          back: 'Back where I was',
        },
        evaluation: {
          title: 'Stockfish evaluation, in pawns: + favors White, − favors Black.',
          equal: 'Balanced position',
          slight: { white: 'White slightly better', black: 'Black slightly better' },
          clear: { white: 'White clearly better', black: 'Black clearly better' },
          decisive: { white: 'White winning', black: 'Black winning' },
          mate: { white: 'White mates in {value}', black: 'Black mates in {value}' },
          mated: { white: 'Checkmate: White won', black: 'Checkmate: Black won' },
        },
      },
    },
    es: {
      title: 'Lección',
      loading: 'Ordenando las piezas.',
      loadingSlow: 'La conexión va lenta. Las piezas ya vienen.',
      incomplete: {
        title: 'Lección incompleta',
        body: 'Esta lección todavía no tiene ejercicios configurados.',
      },
      backToPath: 'Volver al curso',
      backToPathOf: 'Volver al curso: {opening}',
      backToLesson: 'Volver a la lección',
      nextCard: 'Siguiente tarjeta',
      nextLesson: 'Siguiente lección',
      nextCourse: 'Próximo curso: {name}',
      chooseOpening: 'Elegir una apertura',
      cards: {
        title: 'Tarjetas de práctica',
      },
      reader: {
        start: 'Posición inicial',
        backToToday: 'Volver al panel',
        nextReview: { one: 'Siguiente tarjeta (falta 1)', other: 'Siguiente tarjeta (faltan {count})' },
        closeDay: 'Cerrar el día',
        quick: {
          play: { one: 'Repasar 1 tarjeta antes', other: 'Repasar {count} tarjetas antes' },
          nextCard: { one: 'Siguiente tarjeta (falta 1)', other: 'Siguiente tarjeta (faltan {count})' },
          back: 'Volver a donde estaba',
        },
        evaluation: {
          title: 'Evaluación de Stockfish, en peones: + favorece a las blancas, − a las negras.',
          equal: 'Posición equilibrada',
          slight: { white: 'Blancas un poco mejor', black: 'Negras un poco mejor' },
          clear: { white: 'Blancas claramente mejor', black: 'Negras claramente mejor' },
          decisive: { white: 'Blancas con ventaja decisiva', black: 'Negras con ventaja decisiva' },
          mate: { white: 'Blancas dan mate en {value}', black: 'Negras dan mate en {value}' },
          mated: { white: 'Jaque mate: ganaron las blancas', black: 'Jaque mate: ganaron las negras' },
        },
      },
    },
  },
)
