import { defineMessages } from '../define'

// The lesson's pawn (see LessonPawn in the domain): the names of its squares and what happened to
// it. Used by the end of a lesson, the dashboard, the course, the library and the profile.
export const pawn = defineMessages(
  {
    // For a screen reader: the picture in words.
    square: {
      home: 'Peão em casa. Esta lição ainda não começou.',
      onTheWay: { one: 'Peão na {rank}ª casa. Falta 1 para virar dama.', other: 'Peão na {rank}ª casa. Faltam {count} para virar dama.' },
      queen: 'Dama.',
    },
    file: 'Lição {order}, {title}. {square}',
    canWalk: 'Pode andar hoje.',
    due: 'Volta hoje.',
    back: 'Volta {when}.',
    boardLabel: 'Caderno {course}. Damas: {queens}. A caminho: {onTheWay}. Podem andar hoje: {canWalk}.',
    count: {
      queens: { one: '1 dama', other: '{count} damas' },
      onTheWay: '{count} a caminho',
    },
    when: {
      today: 'hoje',
      tomorrow: 'amanhã',
      inDays: { one: 'em {count} dia', other: 'em {count} dias' },
    },
    // Beside the squares of one file.
    notes: {
      leftHome: 'Seu peão saiu de casa',
      walked: 'Seu peão andou uma casa',
      held: 'O peão segurou a casa',
      waits: 'O peão espera o dia da volta',
      ifRemembered: '{when}, se você lembrar',
      withoutHelp: 'quando você jogar sem ver o lance',
      queenIfRemembered: 'dama {when}, se você lembrar',
      nextDay: 'no dia seguinte',
      weekLater: 'depois de uma semana',
      queenHere: 'aqui ele vira dama',
    },
    queen: {
      title: 'Virou dama.',
      remembered: { one: 'Você lembrou desta linha depois de 1 dia.', other: 'Você lembrou desta linha depois de {count} dias.' },
      again: { one: 'Lembrou depois de 1 dia.', other: 'Lembrou depois de {count} dias.' },
      already: 'Esta linha já é dama.',
      kept: 'A dama fica no lugar.',
    },
    lineBack: 'A linha volta {when}.',
  },
  {
    en: {
      square: {
        home: 'Pawn at home. This lesson has not started.',
        onTheWay: { one: 'Pawn on rank {rank}. 1 square to go to become a queen.', other: 'Pawn on rank {rank}. {count} squares to go to become a queen.' },
        queen: 'Queen.',
      },
      file: 'Lesson {order}, {title}. {square}',
      canWalk: 'Can move today.',
      due: 'Back today.',
      back: 'Back {when}.',
      boardLabel: 'Notebook {course}. Queens: {queens}. On the way: {onTheWay}. Can move today: {canWalk}.',
      count: {
        queens: { one: '1 queen', other: '{count} queens' },
        onTheWay: '{count} on the way',
      },
      when: {
        today: 'today',
        tomorrow: 'tomorrow',
        inDays: { one: 'in {count} day', other: 'in {count} days' },
      },
      notes: {
        leftHome: 'Your pawn left home',
        walked: 'Your pawn moved up a square',
        held: 'Your pawn held its square',
        waits: 'Your pawn waits for its day',
        ifRemembered: '{when}, if you remember it',
        withoutHelp: 'when you play it without seeing the move',
        queenIfRemembered: 'a queen {when}, if you remember it',
        nextDay: 'the next day',
        weekLater: 'a week later',
        queenHere: 'here it becomes a queen',
      },
      queen: {
        title: 'A new queen.',
        remembered: { one: 'You remembered this line after 1 day.', other: 'You remembered this line after {count} days.' },
        again: { one: 'Remembered after 1 day.', other: 'Remembered after {count} days.' },
        already: 'This line is already a queen.',
        kept: 'The queen stays where it is.',
      },
      lineBack: 'The line comes back {when}.',
    },
    es: {
      square: {
        home: 'Peón en casa. Esta lección aún no ha empezado.',
        onTheWay: { one: 'Peón en la fila {rank}. Le falta 1 casilla para ser dama.', other: 'Peón en la fila {rank}. Le faltan {count} casillas para ser dama.' },
        queen: 'Dama.',
      },
      file: 'Lección {order}, {title}. {square}',
      canWalk: 'Puede avanzar hoy.',
      due: 'Vuelve hoy.',
      back: 'Vuelve {when}.',
      boardLabel: 'Cuaderno {course}. Damas: {queens}. En camino: {onTheWay}. Pueden avanzar hoy: {canWalk}.',
      count: {
        queens: { one: '1 dama', other: '{count} damas' },
        onTheWay: '{count} en camino',
      },
      when: {
        today: 'hoy',
        tomorrow: 'mañana',
        inDays: { one: 'en {count} día', other: 'en {count} días' },
      },
      notes: {
        leftHome: 'Tu peón salió de casa',
        walked: 'Tu peón avanzó una casilla',
        held: 'El peón mantuvo su casilla',
        waits: 'El peón espera su día',
        ifRemembered: '{when}, si la recuerdas',
        withoutHelp: 'cuando la juegues sin ver la jugada',
        queenIfRemembered: 'dama {when}, si la recuerdas',
        nextDay: 'al día siguiente',
        weekLater: 'una semana después',
        queenHere: 'aquí se convierte en dama',
      },
      queen: {
        title: 'Ya es dama.',
        remembered: { one: 'Recordaste esta línea después de 1 día.', other: 'Recordaste esta línea después de {count} días.' },
        again: { one: 'La recordaste después de 1 día.', other: 'La recordaste después de {count} días.' },
        already: 'Esta línea ya es dama.',
        kept: 'La dama se queda en su sitio.',
      },
      lineBack: 'La línea vuelve {when}.',
    },
  },
)
