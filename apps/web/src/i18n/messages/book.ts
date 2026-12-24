import { defineMessages } from '../define'

// The public page of a course (app/livro), for someone who has no session.
export const book = defineMessages(
  {
    play: 'Jogar a lição 1',
    promise: 'Você joga cada linha no tabuleiro, com os lances comentados. Depois ela volta no dia em que você ia esquecer.',
    shelf: 'Ver a estante',
    whole: 'O curso completo',
  },
  {
    en: {
      play: 'Play lesson 1',
      promise: 'You play each line on the board, with the moves explained. Then it comes back on the day you were about to forget it.',
      shelf: 'See the shelf',
      whole: 'The full course',
    },
    es: {
      play: 'Jugar la lección 1',
      promise: 'Juegas cada línea en el tablero, con las jugadas comentadas. Después vuelve el día en que la ibas a olvidar.',
      shelf: 'Ver el estante',
      whole: 'El curso completo',
    },
  },
)
