import { defineMessages } from '../define'

// The lesson screen around the board: header, links to the next step and the training cards.
export const lesson = defineMessages(
  {
    title: 'Lição',
    loading: 'Carregando a lição',
    loadingShort: 'Carregando…',
    incomplete: {
      title: 'Lição incompleta',
      body: 'Esta lição ainda não tem exercícios configurados.',
    },
    backToPath: 'Voltar à trilha',
    backToPathOf: 'Voltar à trilha: {opening}',
    backToLesson: 'Voltar à lição',
    nextCard: 'Próximo cartão',
    nextLesson: 'Próxima lição',
    cards: {
      title: 'Cartões de treino',
      subtitle: 'Posições desta lição que voltam sozinhas nas revisões.',
    },
  },
  {
    en: {
      title: 'Lesson',
      loading: 'Loading the lesson',
      loadingShort: 'Loading…',
      incomplete: {
        title: 'Lesson not ready',
        body: 'This lesson has no exercises set up yet.',
      },
      backToPath: 'Back to the path',
      backToPathOf: 'Back to the path: {opening}',
      backToLesson: 'Back to the lesson',
      nextCard: 'Next card',
      nextLesson: 'Next lesson',
      cards: {
        title: 'Training cards',
        subtitle: 'Positions from this lesson that come back on their own in your reviews.',
      },
    },
    es: {
      title: 'Lección',
      loading: 'Cargando la lección',
      loadingShort: 'Cargando…',
      incomplete: {
        title: 'Lección incompleta',
        body: 'Esta lección todavía no tiene ejercicios configurados.',
      },
      backToPath: 'Volver a la ruta',
      backToPathOf: 'Volver a la ruta: {opening}',
      backToLesson: 'Volver a la lección',
      nextCard: 'Siguiente tarjeta',
      nextLesson: 'Siguiente lección',
      cards: {
        title: 'Tarjetas de práctica',
        subtitle: 'Posiciones de esta lección que vuelven solas en tus repasos.',
      },
    },
  },
)
