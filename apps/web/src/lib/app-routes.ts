import { splitLocalePrefix } from '@/i18n/negotiate'

// The pages as the code names them. An error is told by one of these, never by the address, which
// carries ids, user names and secrets. A test compares the list with the folders of src/app.
export const APP_ROUTES = [
  '/',
  '/admin/codigos',
  '/admin/cursos',
  '/admin/cursos/relatorio',
  '/admin/erros',
  '/admin/import',
  '/admin/numeros',
  '/admin/pedidos',
  '/admin/vendas',
  '/ajustes',
  '/compra/[sessao]',
  '/comprar/[curso]',
  '/diagnostico',
  '/diagnostico/[plataforma]/[usuario]',
  '/esqueci-senha',
  '/lembretes/descadastrar',
  '/lessons/[lessonId]',
  '/licencas',
  '/livro/[slug]',
  '/login',
  '/openings',
  '/openings/[slug]',
  '/painel',
  '/play',
  '/previa/[segredo]',
  '/privacidade',
  '/profile',
  '/quiz',
  '/quiz/carta/[estilo]',
  '/redefinir-senha',
  '/register',
  '/repertorio',
  '/repertorio/treinar',
  '/repertorio/visita',
  '/resgatar/[[...codigo]]',
  '/termos',
  '/treino',
  '/treino/coordenadas',
  '/treino/erros',
  '/treino/erros/jogar',
  '/treino/jogar',
  '/treino/rapido',
  '/treino/seguranca',
  '/trilha',
] as const

const UNKNOWN_ROUTE = '?'

function matches(route: string, address: readonly string[]): boolean {
  const parts = route.split('/').filter(Boolean)
  if (parts.at(-1)?.startsWith('[[...')) return address.length >= parts.length - 1 && parts.slice(0, -1).every((part, i) => part === address[i])
  return parts.length === address.length && parts.every((part, i) => part.startsWith('[') || part === address[i])
}

export function routeOf(pathname: string): string {
  const address = splitLocalePrefix(pathname).pathname.split('/').filter(Boolean)
  return APP_ROUTES.find((route) => matches(route, address)) ?? UNKNOWN_ROUTE
}

// Next names a route by its file (/app/(app)/lessons/[lessonId]/page).
export function routeOfFile(file: string): string {
  const route = file
    .replace(/^\/app(?=\/|$)/, '')
    .replace(/\/\([^/]+\)/g, '')
    .replace(/\/(page|route)$/, '')
  return route || '/'
}
