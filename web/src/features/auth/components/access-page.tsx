import type { ReactNode } from 'react'

import { AuroraBackdrop } from '@/components/effects/aurora-backdrop'
import { cn } from '@/lib/utils'

type AccessPageProps = {
  variant: 'auth' | 'setup' | 'errors'
  children: ReactNode
  className?: string
}

export function AccessPage(props: AccessPageProps) {
  return (
    <div
      data-gateway={props.variant}
      className={cn(
        'relative isolate grid min-h-svh grid-cols-[minmax(0,1fr)] place-items-center px-3 py-6 sm:px-6 sm:py-12',
        props.className
      )}
    >
      <AuroraBackdrop
        floor={props.variant === 'auth'}
        className='fixed -z-10'
      />
      <div
        className={cn(
          'gateway-auth-card xx-orbit-border w-full min-w-0 space-y-6 rounded-2xl p-5 [overflow-wrap:anywhere] sm:p-9 [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-primary',
          props.variant === 'setup' ? 'max-w-4xl' : 'max-w-[30rem]'
        )}
      >
        {props.children}
      </div>
    </div>
  )
}
