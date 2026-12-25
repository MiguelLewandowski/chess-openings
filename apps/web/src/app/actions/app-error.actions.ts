'use server'

import { revalidatePath } from 'next/cache'
import { apiClient } from '@/lib/api-client'
import { reportError } from '@/lib/report-error'
import { getSession } from '@/lib/session'

// Server actions are public endpoints: the role is checked here too, not only by the page.
export async function solveError(id: string): Promise<{ ok: boolean }> {
  const session = await getSession()
  if (session?.role !== 'ADMIN') return { ok: false }
  try {
    await apiClient.admin.solveError(id, session.apiToken)
    revalidatePath('/admin/erros')
    return { ok: true }
  } catch (error) {
    reportError('admin: solveError', error)
    return { ok: false }
  }
}
