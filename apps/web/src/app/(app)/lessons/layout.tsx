import { ClientMessages } from '@/i18n/ClientMessages'

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ClientMessages areas={['board', 'challenge', 'chess', 'legal', 'lesson', 'pawn', 'play', 'trail']}>{children}</ClientMessages>
}
