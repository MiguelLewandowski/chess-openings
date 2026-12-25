import { defineMessages } from '../define'

// The end of a game against the bot: what happened, in a sentence anyone understands, and the one
// move worth going back to. `{opponent}` comes with its article where the language has one ("o
// Bento") and opens the sentence with a capital.
export const gameEnd = defineMessages(
  {
    result: {
      mated: 'Xeque-mate. {opponent} venceu.',
      mate: 'Xeque-mate! Você venceu.',
      resigned: 'Você desistiu. {opponent} venceu.',
      stalemate: 'Empate por afogamento.',
      repetition: 'Empate por repetição.',
      insufficient: 'Empate.',
      'fifty-moves': 'Empate.',
    },
    why: {
      stalemate: 'O rei ficou sem lance e não estava em xeque.',
      repetition: 'A mesma posição apareceu três vezes.',
      insufficient: 'Não sobraram peças para dar mate.',
      'fifty-moves': '50 lances sem captura nem lance de peão.',
    },
    decided: 'O lance que decidiu foi o {number}: {mistake}.',
    look: 'Vale rever o lance {number}: {mistake}.',
    mistakes: {
      stalemate: 'o adversário ficou sem nenhum lance',
      'allowed-mate': 'o seu rei ficou a um lance do mate',
      'free-piece': '{mine} ficou de graça',
      'hung-piece': 'o adversário podia ganhar {mine}',
      'missed-fork': 'um lance seu atacava duas peças de uma vez',
      'missed-mate': 'você podia dar xeque-mate ali mesmo',
      'missed-capture': 'você podia ganhar {theirs}',
    },
    mine: { p: 'o seu peão', n: 'o seu cavalo', b: 'o seu bispo', r: 'a sua torre', q: 'a sua dama', k: 'o seu rei' },
    again: 'Jogar de novo',
    whole: { full: 'Ver a partida inteira', short: 'Ver a partida' },
    // Said when the student goes back to the move.
    backAt: 'De volta ao lance {number}. Sua vez.',
  },
  {
    en: {
      result: {
        mated: 'Checkmate. {opponent} won.',
        mate: 'Checkmate! You won.',
        resigned: 'You resigned. {opponent} won.',
        stalemate: 'Draw by stalemate.',
        repetition: 'Draw by repetition.',
        insufficient: 'Draw.',
        'fifty-moves': 'Draw.',
      },
      why: {
        stalemate: 'The king had no move and was not in check.',
        repetition: 'The same position came up three times.',
        insufficient: 'Too few pieces are left to give mate.',
        'fifty-moves': '50 moves with no capture and no pawn move.',
      },
      decided: 'The move that decided it was number {number}: {mistake}.',
      look: 'Move {number} is worth another look: {mistake}.',
      mistakes: {
        stalemate: 'your opponent had no move left',
        'allowed-mate': 'your king was one move away from mate',
        'free-piece': '{mine} was there for the taking',
        'hung-piece': 'your opponent could win {mine}',
        'missed-fork': 'you had a move that attacked two pieces at once',
        'missed-mate': 'you could have given checkmate right there',
        'missed-capture': 'you could have won {theirs}',
      },
      mine: { p: 'your pawn', n: 'your knight', b: 'your bishop', r: 'your rook', q: 'your queen', k: 'your king' },
      again: 'Play again',
      whole: { full: 'See the whole game', short: 'See the game' },
      backAt: 'Back at move {number}. Your turn.',
    },
    es: {
      result: {
        mated: 'Jaque mate. Ganó {opponent}.',
        mate: '¡Jaque mate! Ganaste.',
        resigned: 'Abandonaste. Ganó {opponent}.',
        stalemate: 'Tablas por ahogado.',
        repetition: 'Tablas por repetición.',
        insufficient: 'Tablas.',
        'fifty-moves': 'Tablas.',
      },
      why: {
        stalemate: 'El rey quedó sin jugadas y no estaba en jaque.',
        repetition: 'La misma posición apareció tres veces.',
        insufficient: 'No quedan piezas para dar mate.',
        'fifty-moves': '50 jugadas sin capturas ni avances de peón.',
      },
      decided: 'La jugada que decidió fue la {number}: {mistake}.',
      look: 'Vale la pena volver a la jugada {number}: {mistake}.',
      mistakes: {
        stalemate: 'el rival se quedó sin ninguna jugada',
        'allowed-mate': 'tu rey quedó a una jugada del mate',
        'free-piece': '{mine} quedó gratis',
        'hung-piece': 'el rival podía ganar {mine}',
        'missed-fork': 'una jugada tuya atacaba dos piezas a la vez',
        'missed-mate': 'podías dar jaque mate ahí mismo',
        'missed-capture': 'podías ganar {theirs}',
      },
      mine: { p: 'tu peón', n: 'tu caballo', b: 'tu alfil', r: 'tu torre', q: 'tu dama', k: 'tu rey' },
      again: 'Jugar de nuevo',
      whole: { full: 'Ver la partida entera', short: 'Ver la partida' },
      backAt: 'De vuelta en la jugada {number}. Te toca.',
    },
  },
)
