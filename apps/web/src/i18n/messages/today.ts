import { defineMessages } from '../define'

// The dashboard: one sentence saying what the day has, one button, the board of the current
// notebook and the study days. `numbers` (from one) are written out in the title and the line under it, as in
// a book; past ten they are digits.
export const today = defineMessages(
  {
    meta: { title: 'Hoje' },
    numbers: ['um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez'],
    pawns: {
      title: { one: 'Um peão pode andar hoje.', other: '{count} peões podem andar hoje.' },
      // All the pawns of the day in one course, or course by course.
      oneCourse: 'Em {course}.',
      byCourse: '{count} em {course}',
      others: '{count} em outros cadernos',
      join: ' e ',
    },
    cards: {
      title: { one: 'Um cartão volta hoje.', other: '{count} cartões voltam hoje.' },
      more: { one: 'Mais um cartão.', other: 'Mais {count} cartões.' },
      moreAndLesson: { one: 'Mais um cartão e, se der tempo, a lição {order}.', other: 'Mais {count} cartões e, se der tempo, a lição {order}.' },
    },
    // Moves the student chose in the repertoire, outside any course.
    ownMoves: {
      title: { one: 'Um lance do seu repertório volta hoje.', other: '{count} lances do seu repertório voltam hoje.' },
      first: { one: 'Primeiro, um lance do seu repertório.', other: 'Primeiro, {count} lances do seu repertório.' },
    },
    ifTime: 'Se der tempo, a lição {order}.',
    later: 'O resto fica para os próximos dias.',
    minutes: { one: 'um minuto', other: 'uns {count} min' },
    start: 'Começar',
    comeback: {
      title: 'O caderno ficou aberto na lição {order}.',
      titlePlain: 'Seu caderno ficou aberto.',
      reviews: { one: 'Um minuto de cartões basta para hoje.', other: '{count} minutos de cartões bastam para hoje.' },
      lesson: 'Comece por ela, sem pressa.',
    },
    lesson: {
      title: 'Hoje tem lição nova.',
      halfway: 'A lição {order} ficou pela metade.',
      detail: 'Lição {order} de {course}: {lesson}',
      action: 'Abrir a lição',
    },
    first: {
      title: 'Abra o primeiro livro.',
      opened: 'O livro ficou aberto na lição {order}.',
      openedDetail: '{lesson}, no livro {course}.',
      resume: 'Voltar à lição',
      quiz: 'Descobrir seu estilo de jogo',
    },
    // The student's own games, read from the site where they play.
    games: {
      ask: 'Joga no Lichess ou no Chess.com?',
      link: 'Analise suas últimas 200 partidas',
    },
    free: {
      title: 'Nada volta hoje.',
      detail: 'Um livro novo abre um caderno novo.',
      action: 'Ir à biblioteca',
    },
    trail: {
      next: 'Próximo passo: {step}',
      steps: 'Passos desta fase',
      done: 'feito',
    },
    done: {
      title: 'Por hoje está feito.',
      tomorrow: { one: 'Amanhã volta um cartão.', other: 'Amanhã voltam {count} cartões.' },
      next: 'O próximo cartão volta {when}.',
      nothing: 'Nada volta amanhã.',
      lesson: 'Ler a lição {order}',
      walked: { one: 'Um peão andou hoje', other: '{count} peões andaram hoje' },
      walk: 'Lição {order}: da {from}ª para a {to}ª fileira',
      queen: 'Lição {order}: virou dama',
    },
    board: {
      lessons: { one: '1 lição', other: '{count} lições' },
    },
    days: {
      count: { one: '1 dia de estudo', other: '{count} dias de estudo' },
      best: { one: 'Seu melhor período: 1 dia de estudo', other: 'Seu melhor período: {count} dias de estudo' },
      off: { one: 'Ontem foi folga. A conta continua.', other: 'Os últimos {count} dias foram folga. A conta continua.' },
    },
  },
  {
    en: {
      meta: { title: 'Today' },
      numbers: ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'],
      pawns: {
        title: { one: 'One pawn can move today.', other: '{count} pawns can move today.' },
        oneCourse: 'In {course}.',
        byCourse: '{count} in {course}',
        others: '{count} in other notebooks',
        join: ' and ',
      },
      cards: {
        title: { one: 'One card comes back today.', other: '{count} cards come back today.' },
        more: { one: 'Plus one card.', other: 'Plus {count} cards.' },
        moreAndLesson: { one: 'Plus one card and, if there is time, lesson {order}.', other: 'Plus {count} cards and, if there is time, lesson {order}.' },
      },
      ownMoves: {
        title: { one: 'One move of your repertoire comes back today.', other: '{count} moves of your repertoire come back today.' },
        first: { one: 'First, one move of your repertoire.', other: 'First, {count} moves of your repertoire.' },
      },
      ifTime: 'If there is time, lesson {order}.',
      later: 'The rest waits for the next days.',
      minutes: { one: 'about a minute', other: 'about {count} min' },
      start: 'Start',
      comeback: {
        title: 'Your notebook is still open at lesson {order}.',
        titlePlain: 'Your notebook is still open.',
        reviews: { one: 'One minute of cards is enough for today.', other: '{count} minutes of cards are enough for today.' },
        lesson: 'Start there, no hurry.',
      },
      lesson: {
        title: 'There is a new lesson today.',
        halfway: 'Lesson {order} is half done.',
        detail: 'Lesson {order} of {course}: {lesson}',
        action: 'Open the lesson',
      },
      first: {
        title: 'Open your first book.',
        opened: 'Your book is still open at lesson {order}.',
        openedDetail: '{lesson}, in the book {course}.',
        resume: 'Back to the lesson',
        quiz: 'Find out your playing style',
      },
      games: {
        ask: 'Play on Lichess or Chess.com?',
        link: 'Analyze your last 200 games',
      },
      free: {
        title: 'Nothing comes back today.',
        detail: 'A new book opens a new notebook.',
        action: 'Go to the library',
      },
      trail: {
        next: 'Next step: {step}',
        steps: 'Steps of this phase',
        done: 'done',
      },
      done: {
        title: 'Done for today.',
        tomorrow: { one: 'One card comes back tomorrow.', other: '{count} cards come back tomorrow.' },
        next: 'The next card comes back {when}.',
        nothing: 'Nothing comes back tomorrow.',
        lesson: 'Read lesson {order}',
        walked: { one: 'One pawn moved today', other: '{count} pawns moved today' },
        walk: 'Lesson {order}: from rank {from} to rank {to}',
        queen: 'Lesson {order}: a new queen',
      },
      board: {
        lessons: { one: '1 lesson', other: '{count} lessons' },
      },
      days: {
        count: { one: '1 study day', other: '{count} study days' },
        best: { one: 'Your best run: 1 study day', other: 'Your best run: {count} study days' },
        off: { one: 'Yesterday was a day off. The count goes on.', other: 'The last {count} days were days off. The count goes on.' },
      },
    },
    es: {
      meta: { title: 'Hoy' },
      numbers: ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'],
      pawns: {
        title: { one: 'Un peón puede avanzar hoy.', other: '{count} peones pueden avanzar hoy.' },
        oneCourse: 'En {course}.',
        byCourse: '{count} en {course}',
        others: '{count} en otros cuadernos',
        join: ' y ',
      },
      cards: {
        title: { one: 'Una tarjeta vuelve hoy.', other: '{count} tarjetas vuelven hoy.' },
        more: { one: 'Y una tarjeta más.', other: 'Y {count} tarjetas más.' },
        moreAndLesson: { one: 'Y una tarjeta más. Si hay tiempo, la lección {order}.', other: 'Y {count} tarjetas más. Si hay tiempo, la lección {order}.' },
      },
      ownMoves: {
        title: { one: 'Una jugada de tu repertorio vuelve hoy.', other: '{count} jugadas de tu repertorio vuelven hoy.' },
        first: { one: 'Primero, una jugada de tu repertorio.', other: 'Primero, {count} jugadas de tu repertorio.' },
      },
      ifTime: 'Si hay tiempo, la lección {order}.',
      later: 'El resto queda para los próximos días.',
      minutes: { one: 'un minuto', other: 'unos {count} min' },
      start: 'Empezar',
      comeback: {
        title: 'El cuaderno quedó abierto en la lección {order}.',
        titlePlain: 'Tu cuaderno quedó abierto.',
        reviews: { one: 'Un minuto de tarjetas basta para hoy.', other: '{count} minutos de tarjetas bastan para hoy.' },
        lesson: 'Empieza por ella, sin prisa.',
      },
      lesson: {
        title: 'Hoy hay lección nueva.',
        halfway: 'La lección {order} quedó a medias.',
        detail: 'Lección {order} de {course}: {lesson}',
        action: 'Abrir la lección',
      },
      first: {
        title: 'Abre el primer libro.',
        opened: 'El libro quedó abierto en la lección {order}.',
        openedDetail: '{lesson}, en el libro {course}.',
        resume: 'Volver a la lección',
        quiz: 'Descubrir tu estilo de juego',
      },
      games: {
        ask: '¿Juegas en Lichess o Chess.com?',
        link: 'Analiza tus últimas 200 partidas',
      },
      free: {
        title: 'Nada vuelve hoy.',
        detail: 'Un libro nuevo abre un cuaderno nuevo.',
        action: 'Ir a la biblioteca',
      },
      trail: {
        next: 'Próximo paso: {step}',
        steps: 'Pasos de esta fase',
        done: 'hecho',
      },
      done: {
        title: 'Por hoy está hecho.',
        tomorrow: { one: 'Mañana vuelve una tarjeta.', other: 'Mañana vuelven {count} tarjetas.' },
        next: 'La próxima tarjeta vuelve {when}.',
        nothing: 'Nada vuelve mañana.',
        lesson: 'Leer la lección {order}',
        walked: { one: 'Un peón avanzó hoy', other: '{count} peones avanzaron hoy' },
        walk: 'Lección {order}: de la fila {from} a la {to}',
        queen: 'Lección {order}: ya es dama',
      },
      board: {
        lessons: { one: '1 lección', other: '{count} lecciones' },
      },
      days: {
        count: { one: '1 día de estudio', other: '{count} días de estudio' },
        best: { one: 'Tu mejor período: 1 día de estudio', other: 'Tu mejor período: {count} días de estudio' },
        off: { one: 'Ayer fue descanso. La cuenta sigue.', other: 'Los últimos {count} días fueron de descanso. La cuenta sigue.' },
      },
    },
  },
)
