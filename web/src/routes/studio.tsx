import { createFileRoute } from '@tanstack/react-router'

import { PublicLayout } from '@/components/layout'
import { Studio } from '@/features/studio'

export const Route = createFileRoute('/studio')({
  component: StudioPage,
})

function StudioPage() {
  return (
    <PublicLayout
      surface='ambient'
      showMainContainer={false}
      headerProps={{ signInRedirect: '/studio' }}
    >
      <div className='pt-20'>
        <Studio />
      </div>
    </PublicLayout>
  )
}
