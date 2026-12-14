import { defineMessages } from '../define'

// The screens for when something goes wrong: a route error, the whole app failing, a missing
// page, and the wait while a page loads.
export const errors = defineMessages(
  {
    route: {
      title: 'A página não carregou',
      description: 'Os dados não chegaram do servidor. Tente de novo; se continuar, volte daqui a alguns minutos.',
      retry: 'Tentar novamente',
      toProfile: 'Ir para o perfil',
    },
    global: {
      title: 'A aplicação falhou ao carregar',
      description: 'Recarregue a página. Se o erro continuar, tente novamente em alguns minutos.',
      retry: 'Tentar novamente',
    },
    notFound: {
      title: 'Esta página não existe',
      description: 'O endereço pode estar errado, ou a lição foi retirada da biblioteca.',
      toDashboard: 'Ir para o painel',
      toHome: 'Ir para o início',
    },
    loading: {
      label: 'Carregando',
      text: 'Carregando…',
    },
  },
  {
    en: {
      route: {
        title: 'The page did not load',
        description: 'The data did not arrive from the server. Try again; if it keeps happening, come back in a few minutes.',
        retry: 'Try again',
        toProfile: 'Go to your profile',
      },
      global: {
        title: 'The app failed to load',
        description: 'Reload the page. If the error continues, try again in a few minutes.',
        retry: 'Try again',
      },
      notFound: {
        title: 'This page does not exist',
        description: 'The address may be wrong, or the lesson was taken out of the library.',
        toDashboard: 'Go to your dashboard',
        toHome: 'Go to the home page',
      },
      loading: {
        label: 'Loading',
        text: 'Loading…',
      },
    },
    es: {
      route: {
        title: 'La página no cargó',
        description: 'Los datos no llegaron del servidor. Vuelve a intentarlo; si sigue pasando, regresa en unos minutos.',
        retry: 'Intentar de nuevo',
        toProfile: 'Ir al perfil',
      },
      global: {
        title: 'La aplicación no pudo cargar',
        description: 'Recarga la página. Si el error sigue, vuelve a intentarlo en unos minutos.',
        retry: 'Intentar de nuevo',
      },
      notFound: {
        title: 'Esta página no existe',
        description: 'La dirección puede estar mal, o la lección se retiró de la biblioteca.',
        toDashboard: 'Ir al panel',
        toHome: 'Ir al inicio',
      },
      loading: {
        label: 'Cargando',
        text: 'Cargando…',
      },
    },
  },
)
