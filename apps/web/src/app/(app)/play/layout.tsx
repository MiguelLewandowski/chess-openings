import { ClientMessages } from '@/i18n/ClientMessages'

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ClientMessages areas={['board', 'chess', 'gameEnd', 'openings', 'pawn', 'trail']}>{children}</ClientMessages>
}
