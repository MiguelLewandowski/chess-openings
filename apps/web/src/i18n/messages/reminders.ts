import { defineMessages } from '../define'

// The study reminder e-mail: the unsubscribe page (link in the e-mail) and the switch in the profile.
export const reminders = defineMessages(
  {
    unsubscribe: {
      title: 'Lembretes por e-mail',
      lead: 'Os avisos de revisão que a Casa Philidor manda por e-mail.',
      working: 'Só um instante...',
      off: 'Pronto: você não vai mais receber lembretes de revisão por e-mail.',
      on: 'Lembretes ligados de novo. No máximo um por dia, à noite, quando houver revisões esperando.',
      resubscribe: 'Voltar a receber',
      goToApp: 'Ir para as revisões',
      invalid: 'Este link não é válido. Você pode ligar ou desligar os lembretes no seu perfil.',
      openProfile: 'Abrir meu perfil',
      failed: 'Não deu para concluir agora. Tente de novo em alguns minutos.',
      retry: 'Tentar de novo',
    },
    profile: {
      label: 'Lembretes por e-mail',
      hint: 'No máximo um e-mail por dia, às 19h (Brasília), quando houver revisões esperando e você ainda não tiver estudado. Se você ficar uma semana sem estudar, paramos sozinhos.',
      on: 'Ligado',
      off: 'Desligado',
      failed: 'Não deu para salvar. Tente de novo.',
    },
  },
  {
    en: {
      unsubscribe: {
        title: 'E-mail reminders',
        lead: 'The review reminders Casa Philidor sends by e-mail.',
        working: 'Just a moment...',
        off: "Done: you won't get review reminders by e-mail anymore.",
        on: 'Reminders are back on. At most one a day, in the evening, when reviews are waiting.',
        resubscribe: 'Turn them back on',
        goToApp: 'Go to my reviews',
        invalid: 'This link is not valid. You can turn the reminders on or off in your profile.',
        openProfile: 'Open my profile',
        failed: "We couldn't finish this now. Try again in a few minutes.",
        retry: 'Try again',
      },
      profile: {
        label: 'E-mail reminders',
        hint: "At most one e-mail a day, at 7 pm (Brasília time), when reviews are waiting and you haven't studied yet. If you go a week without studying, we stop on our own.",
        on: 'On',
        off: 'Off',
        failed: "Couldn't save. Try again.",
      },
    },
    es: {
      unsubscribe: {
        title: 'Recordatorios por correo',
        lead: 'Los avisos de repaso que Casa Philidor envía por correo.',
        working: 'Un momento...',
        off: 'Listo: ya no vas a recibir recordatorios de repaso por correo.',
        on: 'Recordatorios activados de nuevo. Como máximo uno al día, por la noche, cuando haya repasos esperando.',
        resubscribe: 'Volver a recibirlos',
        goToApp: 'Ir a los repasos',
        invalid: 'Este enlace no es válido. Puedes activar o desactivar los recordatorios en tu perfil.',
        openProfile: 'Abrir mi perfil',
        failed: 'No se pudo completar ahora. Inténtalo de nuevo en unos minutos.',
        retry: 'Intentar de nuevo',
      },
      profile: {
        label: 'Recordatorios por correo',
        hint: 'Como máximo un correo al día, a las 19 h (hora de Brasilia), cuando haya repasos esperando y todavía no hayas estudiado. Si pasas una semana sin estudiar, paramos solos.',
        on: 'Activado',
        off: 'Desactivado',
        failed: 'No se pudo guardar. Inténtalo de nuevo.',
      },
    },
  },
)
