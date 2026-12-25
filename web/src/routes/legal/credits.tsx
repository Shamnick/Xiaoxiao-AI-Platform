import { createFileRoute } from '@tanstack/react-router'

import { PublicLayout } from '@/components/layout'
import { OpenSourceCredits } from '@/features/about'

export const Route = createFileRoute('/legal/credits')({
  component: CreditsPage,
})

function CreditsPage() {
  return (
    <PublicLayout>
      <div className='mx-auto max-w-3xl py-8'>
        <OpenSourceCredits />
      </div>
    </PublicLayout>
  )
}
