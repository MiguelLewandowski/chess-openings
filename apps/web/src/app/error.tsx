'use client'

// Route-level error boundary. Server Components call the API directly, so an API that is
// down or slow throws during render — without this the user gets Next's raw error screen
// with no way back.

import { useEffect } from 'react'
import Link from 'next/link'
import { Button, EmptyState, buttonClasses } from '@/components/ui'

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Erro na rota:', error)
  }, [error])

  return (
    <div className="flex-1 min-h-[60vh] flex items-center justify-center px-4">
      <EmptyState
        title="A página não carregou"
        description="Os dados não chegaram do servidor. Tente de novo; se continuar, volte daqui a alguns minutos."
        action={
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button onClick={reset}>Tentar novamente</Button>
            <Link href="/profile" className={buttonClasses({ variant: 'secondary' })}>
              Ir para o perfil
            </Link>
          </div>
        }
      />
    </div>
  )
}
