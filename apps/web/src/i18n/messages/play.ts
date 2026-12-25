import { defineMessages } from '../define'

// The lesson screen, one sentence at a time. "{move}" is a move already written the way the
// student reads moves ("2.Cf3" or "2. cavalo para f3").
export const play = defineMessages(
  {
    open: {
      kicker: 'Você vai chegar aqui',
      start: 'Começar',
      known: 'Já conheço a linha',
      again: 'Jogar de memória',
      rewatch: 'Rever a linha',
    },
    // The start of the line already practised in another lesson, which plays by itself.
    start: { said: 'Este começo você já sabe.', skip: 'Ir ao lance {n}' },
    along: {
      first: 'Comece por {move}. Siga a seta.',
      turn: 'Sua vez: siga a seta.',
      // After a few moves in a row played by the button.
      yours: 'Jogue este você.',
      forMe: 'Jogue por mim',
      theirs: { white: 'Lance das brancas', black: 'Lance das pretas' },
      back: 'Lance anterior',
      memory: 'Agora de memória',
      more: 'Ver mais',
      less: 'Ver menos',
      soFar: 'A linha até aqui',
      restart: 'Recomeçar',
    },
    // The teacher's video at the minute the move is explained: "4:06".
    source: { hear: 'Ouça na aula, {minute}', title: 'Vídeo da aula, a partir de {minute}', openOn: 'Abrir no {site}', close: 'Fechar o vídeo', newTab: '(abre em outra aba)' },
    // Said to a screen reader when the arrow is on the board.
    playThis: 'Sua vez: jogue {move}.',
    typed: {
      label: 'Escrever o lance',
      play: 'Jogar',
      unknown: 'Não entendi “{input}”. Escreva como Cf3 ou e4.',
      illegal: '{input} não é possível aqui.',
      ambiguous: 'Mais de uma peça pode jogar {input}. Diga de onde ela sai, como Cbd2.',
    },
  },
  {
    en: {
      open: {
        kicker: 'You will get here',
        start: 'Start',
        known: 'I already know this line',
        again: 'Play from memory',
        rewatch: 'Watch the line',
      },
      start: { said: 'You already know this start.', skip: 'Go to move {n}' },
      along: {
        first: 'Start with {move}. Follow the arrow.',
        turn: 'Your move: follow the arrow.',
        yours: 'You play this one.',
        forMe: 'Play it for me',
        theirs: { white: 'White’s move', black: 'Black’s move' },
        back: 'Previous move',
        memory: 'Now from memory',
        more: 'See more',
        less: 'See less',
        soFar: 'The line so far',
        restart: 'Start over',
      },
      source: { hear: 'Hear it in the video, {minute}', title: 'The teacher’s video, from {minute}', openOn: 'Open on {site}', close: 'Close the video', newTab: '(opens in another tab)' },
      playThis: 'Your move: play {move}.',
      typed: {
        label: 'Type the move',
        play: 'Play',
        unknown: 'I did not get “{input}”. Write it like Nf3 or e4.',
        illegal: '{input} is not possible here.',
        ambiguous: 'More than one piece can play {input}. Say where it comes from, like Nbd2.',
      },
    },
    es: {
      open: {
        kicker: 'Vas a llegar aquí',
        start: 'Empezar',
        known: 'Ya conozco la línea',
        again: 'Jugar de memoria',
        rewatch: 'Repasar la línea',
      },
      start: { said: 'Este comienzo ya lo sabes.', skip: 'Ir a la jugada {n}' },
      along: {
        first: 'Empieza por {move}. Sigue la flecha.',
        turn: 'Tu turno: sigue la flecha.',
        yours: 'Esta juégala tú.',
        forMe: 'Juega por mí',
        theirs: { white: 'Jugada de las blancas', black: 'Jugada de las negras' },
        back: 'Jugada anterior',
        memory: 'Ahora de memoria',
        more: 'Ver más',
        less: 'Ver menos',
        soFar: 'La línea hasta aquí',
        restart: 'Empezar de nuevo',
      },
      source: { hear: 'Escúchalo en la clase, {minute}', title: 'Video de la clase, desde {minute}', openOn: 'Abrir en {site}', close: 'Cerrar el video', newTab: '(se abre en otra pestaña)' },
      playThis: 'Tu turno: juega {move}.',
      typed: {
        label: 'Escribir la jugada',
        play: 'Jugar',
        unknown: 'No entendí “{input}”. Escribe como Cf3 o e4.',
        illegal: '{input} no es posible aquí.',
        ambiguous: 'Más de una pieza puede jugar {input}. Di de dónde sale, como Cbd2.',
      },
    },
  },
)
