import { defineMessages } from '../define'

// The study reminder e-mail: the unsubscribe page (link in the e-mail), the switch in the profile
// and the question at the end of the first lesson.
export const reminders = defineMessages(
  {
    unsubscribe: {
      title: 'Lembretes por e-mail',
      lead: 'Quer parar de receber os avisos de revisão que a Casa Philidor manda por e-mail?',
      stop: 'Parar os lembretes',
      working: 'Só um instante...',
      off: 'Pronto: você não vai mais receber lembretes de revisão por e-mail.',
      backOn: 'Para voltar a receber, ative em Perfil > Configurações.',
      invalid: 'Este link não é válido. Você pode ligar ou desligar os lembretes no seu perfil.',
      openProfile: 'Abrir meu perfil',
      failed: 'Não deu para concluir agora. Tente de novo em alguns minutos.',
    },
    profile: {
      label: 'Lembretes por e-mail',
      hint: 'No máximo um e-mail por dia, às 19h (Brasília), quando houver revisões esperando e você ainda não tiver estudado. Se você ficar uma semana sem estudar, paramos sozinhos.',
      on: 'Ligado',
      off: 'Desligado',
      failed: 'Não deu para salvar. Tente de novo.',
    },
    question: {
      ask: 'Quer um e-mail quando esta linha voltar?',
      yes: 'Sim',
      no: 'Agora não',
      yesDone: 'Combinado. Você desliga quando quiser, no perfil.',
      noDone: 'Tudo bem. Se mudar de ideia, ligue no perfil.',
      failed: 'Não deu para salvar. Você pode ligar no perfil.',
    },
  },
  {
    en: {
      unsubscribe: {
        title: 'E-mail reminders',
        lead: 'Do you want to stop the review reminders Casa Philidor sends by e-mail?',
        stop: 'Stop the reminders',
        working: 'Just a moment...',
        off: "Done: you won't get review reminders by e-mail anymore.",
        backOn: 'To get them again, turn them on in Profile > Settings.',
        invalid: 'This link is not valid. You can turn the reminders on or off in your profile.',
        openProfile: 'Open my profile',
        failed: "We couldn't finish this now. Try again in a few minutes.",
      },
      profile: {
        label: 'E-mail reminders',
        hint: "At most one e-mail a day, at 7 pm (Brasília time), when reviews are waiting and you haven't studied yet. If you go a week without studying, we stop on our own.",
        on: 'On',
        off: 'Off',
        failed: "Couldn't save. Try again.",
      },
      question: {
        ask: 'Do you want an e-mail when this line comes back?',
        yes: 'Yes',
        no: 'Not now',
        yesDone: 'Done. You can turn it off in your profile at any time.',
        noDone: 'All right. If you change your mind, turn it on in your profile.',
        failed: "Couldn't save. You can turn it on in your profile.",
      },
    },
    es: {
      unsubscribe: {
        title: 'Recordatorios por correo',
        lead: '¿Quieres dejar de recibir los avisos de repaso que Casa Philidor envía por correo?',
        stop: 'Detener los recordatorios',
        working: 'Un momento...',
        off: 'Listo: ya no vas a recibir recordatorios de repaso por correo.',
        backOn: 'Para volver a recibirlos, actívalos en Perfil > Configuración.',
        invalid: 'Este enlace no es válido. Puedes activar o desactivar los recordatorios en tu perfil.',
        openProfile: 'Abrir mi perfil',
        failed: 'No se pudo completar ahora. Inténtalo de nuevo en unos minutos.',
      },
      profile: {
        label: 'Recordatorios por correo',
        hint: 'Como máximo un correo al día, a las 19 h (hora de Brasilia), cuando haya repasos esperando y todavía no hayas estudiado. Si pasas una semana sin estudiar, paramos solos.',
        on: 'Activado',
        off: 'Desactivado',
        failed: 'No se pudo guardar. Inténtalo de nuevo.',
      },
      question: {
        ask: '¿Quieres un correo cuando vuelva esta línea?',
        yes: 'Sí',
        no: 'Ahora no',
        yesDone: 'Hecho. Puedes desactivarlo cuando quieras, en tu perfil.',
        noDone: 'De acuerdo. Si cambias de idea, actívalo en tu perfil.',
        failed: 'No se pudo guardar. Puedes activarlo en tu perfil.',
      },
    },
  },
)
