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
      profile: 'Perfil',
      openings: 'Aberturas',
      admin: 'Administração',
      importStudy: 'Importar estudo',
      accessCodes: 'Códigos de acesso',
      courseRequests: 'Pedidos de curso',
      viewProfile: 'Ver perfil',
      logout: 'Sair',
      menu: 'Menu',
      openMenu: 'Abrir menu',
      closeMenu: 'Fechar menu',
      collapseMenu: 'Recolher menu',
      expandMenu: 'Expandir menu',
    },
    guest: {
      name: 'Visitante',
      notice: 'Você está como visitante',
      noticeDetail: ': o progresso fica só neste navegador',
      createAccount: 'Criar conta',
    },
    language: {
      label: 'Idioma',
      choose: 'Escolher o idioma',
    },
    // A course screen in another language than the interface says so on top, in the interface one.
    courseLanguage: {
      notice: { pt: 'Este curso é em português', en: 'Este curso é em inglês', es: 'Este curso é em espanhol' },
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
        profile: 'Profile',
        openings: 'Openings',
        admin: 'Admin',
        importStudy: 'Import study',
        accessCodes: 'Access codes',
        courseRequests: 'Course requests',
        viewProfile: 'View profile',
        logout: 'Log out',
        menu: 'Menu',
        openMenu: 'Open menu',
        closeMenu: 'Close menu',
        collapseMenu: 'Collapse menu',
        expandMenu: 'Expand menu',
      },
      guest: {
        name: 'Guest',
        notice: 'You are browsing as a guest',
        noticeDetail: ': your progress stays in this browser only',
        createAccount: 'Create account',
      },
      language: {
        label: 'Language',
        choose: 'Choose the language',
      },
      courseLanguage: {
        notice: { pt: 'This course is in Portuguese', en: 'This course is in English', es: 'This course is in Spanish' },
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
        profile: 'Perfil',
        openings: 'Aperturas',
        admin: 'Administración',
        importStudy: 'Importar estudio',
        accessCodes: 'Códigos de acceso',
        courseRequests: 'Solicitudes de curso',
        viewProfile: 'Ver perfil',
        logout: 'Salir',
        menu: 'Menú',
        openMenu: 'Abrir menú',
        closeMenu: 'Cerrar menú',
        collapseMenu: 'Contraer menú',
        expandMenu: 'Expandir menú',
      },
      guest: {
        name: 'Invitado',
        notice: 'Estás como invitado',
        noticeDetail: ': tu progreso queda solo en este navegador',
        createAccount: 'Crear cuenta',
      },
      language: {
        label: 'Idioma',
        choose: 'Elegir el idioma',
      },
      courseLanguage: {
        notice: { pt: 'Este curso es en portugués', en: 'Este curso es en inglés', es: 'Este curso es en español' },
        otherLanguages: 'En otros idiomas',
      },
    },
  },
)
