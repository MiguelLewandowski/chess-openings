import { defineMessages } from '../define'

// What every screen shares: the site name and preview, the app shell and the language switcher.
export const common = defineMessages(
  {
    meta: {
      title: 'Aberturas de xadrez que ficam na memória',
      description:
        'Veja cada linha comentada, jogue de memória e revise no dia certo: a repetição espaçada (SM-2) agenda cada linha pelo seu desempenho.',
    },
    nav: {
      main: 'Navegação principal',
      today: 'Hoje',
      training: 'Treino',
      profile: 'Perfil',
      openings: 'Biblioteca',
      games: 'Partidas',
      admin: 'Administração',
      importStudy: 'Importar estudo',
      accessCodes: 'Códigos de acesso',
      courseRequests: 'Pedidos de curso',
      metrics: 'Números',
      viewProfile: 'Ver perfil',
      logout: 'Sair',
      menu: 'Menu',
      openMenu: 'Abrir menu',
      closeMenu: 'Fechar menu',
      collapseMenu: 'Recolher menu',
      expandMenu: 'Expandir menu',
    },
    // The drawer at the foot of the menu: today's reviews, the streak and the level.
    desk: {
      title: 'Na mesa hoje',
      streak: 'Sequência',
      days: { one: '{count} dia', other: '{count} dias' },
      level: 'Nível {level}',
      xp: '{xp} XP',
      toNext: 'Faltam {xp} XP para o nível {level}',
      pending: { one: '{count} revisão pendente', other: '{count} revisões pendentes' },
    },
    guest: {
      name: 'Visitante',
      notice: 'Você está como visitante',
      noticeDetail: ': o progresso fica só neste navegador',
      createAccount: 'Criar conta',
      // The invitation at the end of a guest's lesson.
      saveTitle: 'Guarde o que você aprendeu',
      saveBody: 'Por enquanto, o XP e a revisão ficam só neste navegador. A conta é grátis e leva tudo junto.',
      save: 'Salvar meu progresso',
    },
    language: {
      label: 'Idioma',
      choose: 'Escolher o idioma',
    },
    // A course screen in another language than the interface says so on top, in the interface one.
    courseLanguage: {
      notice: { pt: 'Este livro é em português', en: 'Este livro é em inglês', es: 'Este livro é em espanhol' },
      otherLanguages: 'Em outros idiomas',
    },
  },
  {
    en: {
      meta: {
        title: 'Chess openings that stick',
        description:
          'See each line explained, play it from memory and review it on the right day: spaced repetition (SM-2) schedules every line by how well you did.',
      },
      nav: {
        main: 'Main navigation',
        today: 'Today',
        training: 'Tactics',
        profile: 'Profile',
        openings: 'Library',
        games: 'Games',
        admin: 'Admin',
        importStudy: 'Import study',
        accessCodes: 'Access codes',
        courseRequests: 'Course requests',
        metrics: 'Numbers',
        viewProfile: 'View profile',
        logout: 'Log out',
        menu: 'Menu',
        openMenu: 'Open menu',
        closeMenu: 'Close menu',
        collapseMenu: 'Collapse menu',
        expandMenu: 'Expand menu',
      },
      desk: {
        title: 'On the desk today',
        streak: 'Streak',
        days: { one: '{count} day', other: '{count} days' },
        level: 'Level {level}',
        xp: '{xp} XP',
        toNext: '{xp} XP to level {level}',
        pending: { one: '{count} review due', other: '{count} reviews due' },
      },
      guest: {
        name: 'Guest',
        notice: 'You are browsing as a guest',
        noticeDetail: ': your progress stays in this browser only',
        createAccount: 'Create account',
        saveTitle: 'Keep what you learned',
        saveBody: 'For now, the XP and the review live in this browser only. The account is free and takes it all along.',
        save: 'Save my progress',
      },
      language: {
        label: 'Language',
        choose: 'Choose the language',
      },
      courseLanguage: {
        notice: { pt: 'This book is in Portuguese', en: 'This book is in English', es: 'This book is in Spanish' },
        otherLanguages: 'In other languages',
      },
    },
    es: {
      meta: {
        title: 'Aperturas de ajedrez que no se olvidan',
        description:
          'Mira cada línea comentada, juégala de memoria y repásala el día justo: la repetición espaciada (SM-2) programa cada línea según cómo te fue.',
      },
      nav: {
        main: 'Navegación principal',
        today: 'Hoy',
        training: 'Táctica',
        profile: 'Perfil',
        openings: 'Biblioteca',
        games: 'Partidas',
        admin: 'Administración',
        importStudy: 'Importar estudio',
        accessCodes: 'Códigos de acceso',
        courseRequests: 'Solicitudes de curso',
        metrics: 'Números',
        viewProfile: 'Ver perfil',
        logout: 'Salir',
        menu: 'Menú',
        openMenu: 'Abrir menú',
        closeMenu: 'Cerrar menú',
        collapseMenu: 'Contraer menú',
        expandMenu: 'Expandir menú',
      },
      desk: {
        title: 'En la mesa hoy',
        streak: 'Racha',
        days: { one: '{count} día', other: '{count} días' },
        level: 'Nivel {level}',
        xp: '{xp} XP',
        toNext: 'Faltan {xp} XP para el nivel {level}',
        pending: { one: '{count} repaso pendiente', other: '{count} repasos pendientes' },
      },
      guest: {
        name: 'Invitado',
        notice: 'Estás como invitado',
        noticeDetail: ': tu progreso queda solo en este navegador',
        createAccount: 'Crear cuenta',
        saveTitle: 'Guarda lo que aprendiste',
        saveBody: 'Por ahora, la XP y el repaso quedan solo en este navegador. La cuenta es gratis y se lleva todo.',
        save: 'Guardar mi progreso',
      },
      language: {
        label: 'Idioma',
        choose: 'Elegir el idioma',
      },
      courseLanguage: {
        notice: { pt: 'Este libro está en portugués', en: 'Este libro está en inglés', es: 'Este libro está en español' },
        otherLanguages: 'En otros idiomas',
      },
    },
  },
)
