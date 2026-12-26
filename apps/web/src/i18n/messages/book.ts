import { defineMessages } from '../define'

// The page of a course, with and without an account (components/book).
export const book = defineMessages(
  {
    playFirst: 'Jogar a lição {number}',
    playFree: 'Jogar a lição {number} grátis',
    // Beside the button of a course that opens with what an opening is.
    welcome: 'Nunca estudou uma abertura? Comece pela lição {number}.',
    goOn: 'Continuar na lição {number}',
    by: 'com {author}',
    promise: 'Você joga cada linha no tabuleiro, com os lances comentados. Depois ela volta no dia em que você ia esquecer.',
    // For a course that goes on after the lines (see teachesWholeOpening).
    wholePromise: 'Você aprende a ideia da abertura e joga cada linha, que volta antes de você esquecer. Depois vêm as táticas, os planos, os finais e partidas comentadas.',
    shelf: 'Ver a estante',
    whole: 'Curso completo',
    outcomes: 'O que você aprende',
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
      playFirst: 'Play lesson {number}',
      playFree: 'Play lesson {number} for free',
      welcome: 'New to openings? Start with lesson {number}.',
      goOn: 'Continue with lesson {number}',
      by: 'with {author}',
      promise: 'You play each line on the board, with the moves explained. Then it comes back on the day you were about to forget it.',
      wholePromise: 'You learn the idea of the opening and play each line, which comes back before you forget it. Then come the tactics, the plans, the endgames and annotated games.',
      shelf: 'See the shelf',
      whole: 'Full course',
      outcomes: 'What you will learn',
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
      playFirst: 'Jugar la lección {number}',
      playFree: 'Jugar gratis la lección {number}',
      welcome: '¿Nunca estudiaste una apertura? Empieza por la lección {number}.',
      goOn: 'Seguir en la lección {number}',
      by: 'con {author}',
      promise: 'Juegas cada línea en el tablero, con las jugadas comentadas. Después vuelve el día en que la ibas a olvidar.',
      wholePromise: 'Aprendes la idea de la apertura y juegas cada línea, que vuelve antes de que la olvides. Después llegan las tácticas, los planes, los finales y partidas comentadas.',
      shelf: 'Ver el estante',
      whole: 'Curso completo',
      outcomes: 'Lo que aprendes',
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
