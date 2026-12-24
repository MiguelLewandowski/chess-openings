import { defineMessages } from '../define'

// The page of a course, with and without an account (components/book).
export const book = defineMessages(
  {
    start: 'Começar com “{lesson}”',
    continue: 'Continuar com “{lesson}”',
    promise: 'Você joga cada linha no tabuleiro, com os lances comentados. Depois ela volta no dia em que você ia esquecer.',
    shelf: 'Ver a estante',
    whole: 'O curso completo',
    outcomes: 'O que você aprende',
    pawnRule: 'Cada lição é um peão. Ele anda quando você lembra.',
    facts: {
      audience: 'Para quem',
      time: 'Tempo',
      perLesson: 'cerca de {minutes} min por lição',
      author: 'Quem fez',
      house: 'Casa Philidor',
    },
    frequency: {
      inTen: '{count} em cada 10 partidas',
      half: 'metade das partidas',
      oneIn: '1 em cada {count} partidas',
      few: 'poucas partidas',
    },
  },
  {
    en: {
      start: 'Start with “{lesson}”',
      continue: 'Continue with “{lesson}”',
      promise: 'You play each line on the board, with the moves explained. Then it comes back on the day you were about to forget it.',
      shelf: 'See the shelf',
      whole: 'The full course',
      outcomes: 'What you will learn',
      pawnRule: 'Each lesson is a pawn. It moves up when you remember.',
      facts: {
        audience: 'For',
        time: 'Time',
        perLesson: 'about {minutes} min a lesson',
        author: 'By',
        house: 'Casa Philidor',
      },
      frequency: {
        inTen: '{count} in 10 games',
        half: 'half of the games',
        oneIn: '1 in {count} games',
        few: 'few games',
      },
    },
    es: {
      start: 'Empezar con «{lesson}»',
      continue: 'Seguir con «{lesson}»',
      promise: 'Juegas cada línea en el tablero, con las jugadas comentadas. Después vuelve el día en que la ibas a olvidar.',
      shelf: 'Ver el estante',
      whole: 'El curso completo',
      outcomes: 'Lo que aprendes',
      pawnRule: 'Cada lección es un peón. Avanza cuando la recuerdas.',
      facts: {
        audience: 'Para quién',
        time: 'Tiempo',
        perLesson: 'unos {minutes} min por lección',
        author: 'Autor',
        house: 'Casa Philidor',
      },
      frequency: {
        inTen: '{count} de cada 10 partidas',
        half: 'la mitad de las partidas',
        oneIn: '1 de cada {count} partidas',
        few: 'pocas partidas',
      },
    },
  },
)
