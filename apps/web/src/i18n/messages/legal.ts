import { defineMessages } from '../define'

// The short legal words shown around the site. The privacy and terms pages are in i18n/legal-pages.ts:
// these messages travel with every page, and those are long.
export const legal = defineMessages(
  {
    links: { label: 'Privacidade, termos e licenças', privacy: 'Privacidade', terms: 'Termos de uso' },
    // Before the button that creates an account or enters as a guest.
    note: 'Ao continuar, você aceita os {terms}. O que guardamos está em {privacy}.',
    // At the end of a course's page. {report} is the link that opens the e-mail.
    course: {
      written: 'Texto escrito com ajuda de inteligência artificial.',
      writtenWith: 'Texto escrito com ajuda de inteligência artificial, a partir das aulas de {author}, que aprovou cada lição.',
      // Before the author approves the lessons, the line above is only what the student will read.
      toApprove: 'Depois da sua aprovação, o aluno lê aqui: “{line}”',
      mistake: 'Achou um erro? {report}.',
      report: 'Avise',
      numbers: 'Quando uma lição cita porcentagens, as de amadores vêm das partidas públicas da Lichess e as de mestres, da base de mestres do explorador da Lichess.',
    },
    // The e-mail a student sends about a mistake in a lesson, already filled in.
    mistake: {
      link: 'Avisar erro',
      subject: 'Erro em {course}',
      course: 'Curso: {course}',
      lesson: 'Lição: {lesson}',
      move: 'Lance: {move}',
      start: 'antes do primeiro lance',
      page: 'Página: {page}',
      what: 'O que está errado:',
    },
    previewNote: {
      open: 'Você não diria assim? Escreva aqui.',
      title: 'Como você diria?',
      at: '{lesson}, lance {move}',
      send: 'Enviar',
      cancel: 'Cancelar',
      sent: 'Recebido. Agradecemos.',
      back: 'Voltar à lição',
      failed: 'Não deu para enviar. Seu texto continua aqui.',
      byMail: 'Mandar por e-mail',
    },
  },
  {
    en: {
      links: { label: 'Privacy, terms and licences', privacy: 'Privacy', terms: 'Terms of use' },
      note: 'By continuing you accept the {terms}. What we keep is explained in {privacy}.',
      course: {
        written: 'Written with the help of artificial intelligence.',
        writtenWith: 'Written with the help of artificial intelligence, from the classes of {author}, who approved every lesson.',
        toApprove: 'Once you approve it, students read here: “{line}”',
        mistake: 'Found a mistake? {report}.',
        report: 'Tell us',
        numbers: 'When a lesson quotes percentages, those of amateurs come from public Lichess games and those of masters from the masters database of the Lichess explorer.',
      },
      mistake: {
        link: 'Report a mistake',
        subject: 'Mistake in {course}',
        course: 'Course: {course}',
        lesson: 'Lesson: {lesson}',
        move: 'Move: {move}',
        start: 'before the first move',
        page: 'Page: {page}',
        what: 'What is wrong:',
      },
      previewNote: {
        open: 'Not how you would say it? Write here.',
        title: 'How would you say it?',
        at: '{lesson}, move {move}',
        send: 'Send',
        cancel: 'Cancel',
        sent: 'Got it. Thank you.',
        back: 'Back to the lesson',
        failed: 'It could not be sent. Your text is still here.',
        byMail: 'Send it by e-mail',
      },
    },
    es: {
      links: { label: 'Privacidad, términos y licencias', privacy: 'Privacidad', terms: 'Términos de uso' },
      note: 'Al continuar aceptas los {terms}. Lo que guardamos está en {privacy}.',
      course: {
        written: 'Texto escrito con ayuda de inteligencia artificial.',
        writtenWith: 'Texto escrito con ayuda de inteligencia artificial, a partir de las clases de {author}, que aprobó cada lección.',
        toApprove: 'Después de tu aprobación, el alumno lee aquí: «{line}»',
        mistake: '¿Viste un error? {report}.',
        report: 'Avísanos',
        numbers: 'Cuando una lección cita porcentajes, los de aficionados vienen de las partidas públicas de Lichess y los de maestros, de la base de maestros del explorador de Lichess.',
      },
      mistake: {
        link: 'Avisar de un error',
        subject: 'Error en {course}',
        course: 'Curso: {course}',
        lesson: 'Lección: {lesson}',
        move: 'Jugada: {move}',
        start: 'antes de la primera jugada',
        page: 'Página: {page}',
        what: 'Qué está mal:',
      },
      previewNote: {
        open: '¿No lo dirías así? Escribe aquí.',
        title: '¿Cómo lo dirías?',
        at: '{lesson}, jugada {move}',
        send: 'Enviar',
        cancel: 'Cancelar',
        sent: 'Recibido. Gracias.',
        back: 'Volver a la lección',
        failed: 'No se pudo enviar. Tu texto sigue aquí.',
        byMail: 'Enviarlo por correo',
      },
    },
  },
)
