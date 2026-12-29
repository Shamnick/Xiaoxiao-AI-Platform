/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { ModelPriceCell } from '@/features/pricing/components/model-price-cell'
import { useTopNavLinks } from '@/hooks'
import { getSelf } from '@/lib/api'
import { formatQuota } from '@/lib/format'
import { requireServerSuccess } from '@/lib/server-error-message'

import type { PetAnswer } from '../lib/pet-brain'

const SHOWN_MODELS = 3
/** Pages an administrator can hide. */
const OPTIONAL_PAGES = new Set(['/pricing', '/studio', '/docs'])

/** Buttons that take the user to a page, for the pages this site shows. */
function PageLinks(props: { pages: string[] }) {
  const { t } = useTranslation()
  const shown = useTopNavLinks()
  const labels: Record<string, string> = {
    '/pricing': t('Model Square'),
    '/studio': t('Creation Studio'),
    '/docs': t('Docs'),
    '/keys': t('API Keys'),
    '/wallet': t('Wallet'),
    '/sign-in': t('Sign in'),
  }
  const pages = props.pages.filter(
    (page) =>
      !OPTIONAL_PAGES.has(page) || shown.some((link) => link.href === page)
  )
  return (
    <div className='flex flex-wrap gap-1.5'>
      {pages.map((page) => (
        <Button
          key={page}
          size='xs'
          variant='outline'
          nativeButton={false}
          render={<Link to={page} />}
        >
          {labels[page]}
        </Button>
      ))}
    </div>
  )
}

function BalanceAnswer() {
  const { t } = useTranslation()
  const balance = useQuery({
    queryKey: ['home-pet-balance'],
    queryFn: async () => requireServerSuccess(await getSelf()),
    // The conversation itself spends the balance.
    staleTime: 0,
    meta: { errorToast: false },
  })
  const quota = balance.data?.data?.quota
  let text = t('Loading...')
  if (balance.isError) text = t('Your balance is shown in the wallet.')
  if (typeof quota === 'number') {
    text = t('Your balance is {{balance}}.', { balance: formatQuota(quota) })
  }
  return (
    <>
      <p>{text}</p>
      <PageLinks pages={['/wallet']} />
    </>
  )
}

function ModelsAnswer(props: {
  answer: Extract<PetAnswer, { topic: 'models' }>
}) {
  const { t } = useTranslation()
  const { models, kind } = props.answer
  const canCreate = kind === 'image' || kind === 'video' || kind === 'audio'
  if (models.length === 0) {
    return (
      <>
        <p>{t('I could not find a matching model on this site.')}</p>
        <PageLinks pages={['/pricing']} />
      </>
    )
  }
  return (
    <>
      <p>
        {t('I found {{count}} models on this site:', { count: models.length })}
      </p>
      <ul className='space-y-1.5'>
        {models.slice(0, SHOWN_MODELS).map((model) => (
          <li
            key={model.model_name}
            className='bg-background/50 flex flex-col items-start rounded-md border px-2.5 py-1.5'
          >
            <Link
              to='/pricing/$modelId'
              params={{ modelId: model.model_name }}
              className='text-primary font-mono text-xs font-medium break-all underline-offset-4 hover:underline'
            >
              {model.model_name}
            </Link>
            <ModelPriceCell model={model} showExpression={false} />
          </li>
        ))}
      </ul>
      {models.length > SHOWN_MODELS && (
        <p className='text-muted-foreground text-xs'>
          {t('{{count}} more are in the model square.', {
            count: models.length - SHOWN_MODELS,
          })}
        </p>
      )}
      <PageLinks pages={canCreate ? ['/studio', '/pricing'] : ['/pricing']} />
    </>
  )
}

/** Renders what the pets know without asking a model. */
export function PetAnswerView(props: {
  answer: PetAnswer
  isSignedIn: boolean
}) {
  const { t } = useTranslation()
  if (props.answer.topic === 'models') {
    return <ModelsAnswer answer={props.answer} />
  }
  if (props.answer.topic === 'balance') {
    if (props.isSignedIn) return <BalanceAnswer />
    return (
      <>
        <p>{t('Sign in to see your balance.')}</p>
        <PageLinks pages={['/sign-in']} />
      </>
    )
  }
  if (props.answer.topic === 'key') {
    return (
      <>
        <p>
          {t(
            'Create a key on the API keys page and copy it. Keep it private: whoever has it can spend your balance.'
          )}
        </p>
        <PageLinks pages={['/keys', '/docs']} />
      </>
    )
  }
  if (props.answer.topic === 'connect') {
    return (
      <>
        <p>
          {t(
            'Set the base URL in your app to this address, then add your API key:'
          )}
        </p>
        <code className='bg-background/60 rounded-md border px-2 py-1 font-mono text-xs break-all'>
          {`${window.location.origin}/v1`}
        </code>
        <PageLinks pages={['/docs', '/keys']} />
      </>
    )
  }
  return <p>{t('Hi! Ask me about models, prices or how to connect.')}</p>
}

/** Shown when a question needs a model and none can be asked. */
export function PetNeedsView(props: { needs: 'sign-in' | 'model' }) {
  const { t } = useTranslation()
  if (props.needs === 'model') {
    return (
      <p>
        {t(
          'No chat model is available to your account yet, so I can only answer common questions.'
        )}
      </p>
    )
  }
  return (
    <>
      <p>{t('Sign in and I will ask a model on this site for you.')}</p>
      <PageLinks pages={['/sign-in']} />
    </>
  )
}
