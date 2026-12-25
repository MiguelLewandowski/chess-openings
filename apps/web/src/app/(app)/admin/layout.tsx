import { getSession } from '@/lib/session'
import { redirect } from 'next/navigation'
import { ClientMessages } from '@/i18n/ClientMessages'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session || session.role !== 'ADMIN') redirect('/painel')
  return <ClientMessages areas={['admin', 'courses', 'sales', 'checkoutAdmin', 'appErrors']}>{children}</ClientMessages>
}
