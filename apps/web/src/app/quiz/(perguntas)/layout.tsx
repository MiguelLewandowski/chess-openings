import { ClientMessages } from '@/i18n/ClientMessages'

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ClientMessages areas={['auth', 'diagnosis', 'legal', 'quiz']}>{children}</ClientMessages>
}
