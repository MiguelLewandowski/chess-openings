import { defineMessages } from '../define'

// What every screen shares: the site name and preview, the app shell and the language switcher.
export const common = defineMessages(
  {
    meta: {
      title: 'Aberturas de xadrez que ficam na memória',
      description:
        'Você joga a linha no tabuleiro, lance a lance, e ela volta no dia em que ia ser esquecida. Grátis e sem cadastro.',
    },
    nav: {
      main: 'Navegação principal',
      skip: 'Ir para o conteúdo',
      today: 'Hoje',
      training: 'Treino',
      profile: 'Perfil',
      settings: 'Ajustes',
      openings: 'Biblioteca',
      repertoire: 'Repertório',
      games: 'Partidas',
      admin: 'Administração',
      importStudy: 'Importar estudo',
      courses: 'Cursos',
      accessCodes: 'Códigos de acesso',
      sales: 'Vendas',
      appErrors: 'Erros',
      courseRequests: 'Pedidos de curso',
      metrics: 'Números',
      viewProfile: 'Ver perfil',
      logout: 'Sair',
      menu: 'Menu',
      openMenu: 'Abrir menu',
      closeMenu: 'Fechar menu',
      collapseMenu: 'Recolher menu',
      expandMenu: 'Expandir menu',
      trail: 'Do zero aos 1000',
    },
    // The menu's one number: the cards of today, beside "Hoje".
    desk: {
      pending: { one: '{count} cartão para hoje', other: '{count} cartões para hoje' },
    },
    guest: {
      name: 'Visitante',
      notice: 'Você está como visitante',
      noticeDetail: ': o progresso fica só neste navegador e some depois de 30 dias sem entrar',
      createAccount: 'Criar conta',
      // The invitation at the end of a guest's lesson.
      saveBody: 'Sem conta, seu progresso some depois de 30 dias sem entrar.',
      save: 'Criar conta grátis e guardar',
    },
    language: {
      label: 'Idioma',
      choose: 'Escolher o idioma',
    },
    // Light or dark paper: System follows the device, as GitHub does.
    theme: {
      label: 'Tema',
      choose: 'Escolher o tema',
      group: 'Idioma e tema',
      options: { system: 'Igual ao aparelho', light: 'Claro', dark: 'Escuro' },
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
          'You play the line on the board, move by move, and it comes back on the day you were about to forget it. Free, no sign-up.',
      },
      nav: {
        main: 'Main navigation',
        skip: 'Skip to the content',
        today: 'Today',
        training: 'Tactics',
        profile: 'Profile',
        settings: 'Settings',
        openings: 'Library',
        repertoire: 'Repertoire',
        games: 'Games',
        admin: 'Admin',
        importStudy: 'Import study',
        courses: 'Courses',
        accessCodes: 'Access codes',
        sales: 'Sales',
        appErrors: 'Errors',
        courseRequests: 'Course requests',
        metrics: 'Numbers',
        viewProfile: 'View profile',
        logout: 'Log out',
        menu: 'Menu',
        openMenu: 'Open menu',
        closeMenu: 'Close menu',
        collapseMenu: 'Collapse menu',
        expandMenu: 'Expand menu',
        trail: 'From zero to 1000',
      },
      desk: {
        pending: { one: '{count} card due today', other: '{count} cards due today' },
      },
      guest: {
        name: 'Guest',
        notice: 'You are browsing as a guest',
        noticeDetail: ': your progress stays in this browser only and is deleted after 30 days without a visit',
        createAccount: 'Create account',
        saveBody: 'Without an account, your progress is deleted after 30 days without a visit.',
        save: 'Create a free account to keep it',
      },
      language: {
        label: 'Language',
        choose: 'Choose the language',
      },
      theme: {
        label: 'Theme',
        choose: 'Choose the theme',
        group: 'Language and theme',
        options: { system: 'Same as the device', light: 'Light', dark: 'Dark' },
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
          'Juegas la línea en el tablero, jugada a jugada, y vuelve el día en que la ibas a olvidar. Gratis y sin registro.',
      },
      nav: {
        main: 'Navegación principal',
        skip: 'Ir al contenido',
        today: 'Hoy',
        training: 'Táctica',
        profile: 'Perfil',
        settings: 'Ajustes',
        openings: 'Biblioteca',
        repertoire: 'Repertorio',
        games: 'Partidas',
        admin: 'Administración',
        importStudy: 'Importar estudio',
        courses: 'Cursos',
        accessCodes: 'Códigos de acceso',
        sales: 'Ventas',
        appErrors: 'Errores',
        courseRequests: 'Solicitudes de curso',
        metrics: 'Números',
        viewProfile: 'Ver perfil',
        logout: 'Salir',
        menu: 'Menú',
        openMenu: 'Abrir menú',
        closeMenu: 'Cerrar menú',
        collapseMenu: 'Contraer menú',
        expandMenu: 'Expandir menú',
        trail: 'De cero a 1000',
      },
      desk: {
        pending: { one: '{count} tarjeta para hoy', other: '{count} tarjetas para hoy' },
      },
      guest: {
        name: 'Invitado',
        notice: 'Estás como invitado',
        noticeDetail: ': tu progreso queda solo en este navegador y se borra tras 30 días sin entrar',
        createAccount: 'Crear cuenta',
        saveBody: 'Sin cuenta, tu progreso se borra tras 30 días sin entrar.',
        save: 'Crear cuenta gratis y guardarlo',
      },
      language: {
        label: 'Idioma',
        choose: 'Elegir el idioma',
      },
      theme: {
        label: 'Tema',
        choose: 'Elegir el tema',
        group: 'Idioma y tema',
        options: { system: 'Igual que el dispositivo', light: 'Claro', dark: 'Oscuro' },
      },
      courseLanguage: {
        notice: { pt: 'Este libro está en portugués', en: 'Este libro está en inglés', es: 'Este libro está en español' },
        otherLanguages: 'En otros idiomas',
      },
    },
  },
)
