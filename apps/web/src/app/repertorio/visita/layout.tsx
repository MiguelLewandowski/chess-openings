import { ClientMessages } from '@/i18n/ClientMessages'

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ClientMessages areas={['auth', 'board', 'legal', 'repertoire']}>{children}</ClientMessages>
}
