import { ClientMessages } from '@/i18n/ClientMessages'

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ClientMessages areas={['board', 'chess', 'coordinates', 'mistakes', 'puzzle', 'safety', 'trail']}>{children}</ClientMessages>
}
