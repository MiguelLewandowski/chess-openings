import { defineMessages } from '../define'

// The screens for when something goes wrong: a route error, the whole app failing, a missing
// page, and the wait while a page loads.
export const errors = defineMessages(
  {
    route: {
      title: 'A página não carregou.',
      description: 'Tente de novo. Se continuar assim, volte daqui a alguns minutos.',
      retry: 'Tentar de novo',
    },
    global: {
      title: 'A aplicação falhou ao carregar',
      description: 'Recarregue a página. Se o erro continuar, tente novamente em alguns minutos.',
      retry: 'Tentar de novo',
    },
    notFound: {
      title: 'Esta página não existe.',
      description: 'O endereço pode estar errado, ou a lição saiu da biblioteca.',
      toDashboard: 'Ir para Hoje',
      toHome: 'Ir para o início',
    },
    loading: {
      label: 'Carregando',
      text: 'Carregando…',
    },
    noAnswer: 'Sem resposta. Confira a internet e tente de novo.',
  },
  {
    en: {
      route: {
        title: 'The page did not load.',
        description: 'Try again. If it keeps happening, come back in a few minutes.',
        retry: 'Try again',
      },
      global: {
        title: 'The app failed to load',
        description: 'Reload the page. If the error continues, try again in a few minutes.',
        retry: 'Try again',
      },
      notFound: {
        title: 'This page does not exist.',
        description: 'The address may be wrong, or the lesson was taken out of the library.',
        toDashboard: 'Go to Today',
        toHome: 'Go to the home page',
      },
      loading: {
        label: 'Loading',
        text: 'Loading…',
      },
      noAnswer: 'No answer. Check your connection and try again.',
    },
    es: {
      route: {
        title: 'La página no cargó.',
        description: 'Inténtalo de nuevo. Si sigue pasando, vuelve en unos minutos.',
        retry: 'Intentar de nuevo',
      },
      global: {
        title: 'La aplicación no pudo cargar',
        description: 'Recarga la página. Si el error sigue, vuelve a intentarlo en unos minutos.',
        retry: 'Intentar de nuevo',
      },
      notFound: {
        title: 'Esta página no existe.',
        description: 'La dirección puede estar mal, o la lección se retiró de la biblioteca.',
        toDashboard: 'Ir a Hoy',
        toHome: 'Ir al inicio',
      },
      loading: {
        label: 'Cargando',
        text: 'Cargando…',
      },
      noAnswer: 'Sin respuesta. Revisa la conexión e inténtalo de nuevo.',
    },
  },
)
