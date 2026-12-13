import Link from 'next/link'
import { EmptyState, buttonClasses } from '@/components/ui'

export default function NotFound() {
  return (
    <div className="flex-1 min-h-[60vh] flex items-center justify-center px-4">
      <EmptyState
        title="Esta página não existe"
        description="O endereço pode estar errado, ou a lição foi tirada do catálogo."
        action={
          <Link href="/profile" className={buttonClasses()}>
            Ir para o perfil
          </Link>
        }
      />
    </div>
  )
}
