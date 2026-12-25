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
import { Construction } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { RichContent } from '@/components/rich-content'
import { Skeleton } from '@/components/ui/skeleton'
import { isHttpUrl, isLikelyHtml } from '@/lib/content-format'
import { requireServerSuccess } from '@/lib/server-error-message'

import { getAboutContent } from './api'

const NEW_API_ABOUT_ATTRIBUTION_KEY = [
  'footer',
  'new' + 'api',
  'projectAttributionSuffix',
].join('.')

/**
 * Open-source acknowledgement block. The AGPLv3 section 7 attribution and the
 * link to the original project must stay visible on the about page.
 */
export function OpenSourceCredits() {
  const { t } = useTranslation()
  return (
    <section className='min-w-0'>
      <div className='bg-card space-y-3 rounded-xl border border-t-2 border-cyan-500/25 p-5'>
        <h2 className='text-base font-semibold'>
          {t('Open Source & Credits')}
        </h2>
        <p className='text-muted-foreground mt-2 text-sm'>
          {t(
            'This platform is a modified derivative version based on new-api, and is not the original project.'
          )}
        </p>
        <p className='text-muted-foreground mt-2 text-sm'>
          <a
            href='https://github.com/QuantumNous/new-api'
            target='_blank'
            rel='noopener noreferrer'
            className='text-primary hover:underline'
          >
            {t(NEW_API_ABOUT_ATTRIBUTION_KEY)}
          </a>
        </p>
        <p className='text-muted-foreground mt-2 text-sm'>
          {t('This project must be used in compliance with the')}{' '}
          <a
            href='https://github.com/QuantumNous/new-api/blob/main/LICENSE'
            target='_blank'
            rel='noopener noreferrer'
            className='text-primary hover:underline'
          >
            {t('AGPL v3.0 License')}
          </a>
          .
        </p>
      </div>
    </section>
  )
}

function EmptyAboutState() {
  const { t } = useTranslation()

  return (
    <div className='flex items-center justify-center px-4 py-8 [overflow-wrap:anywhere]'>
      <div className='max-w-2xl space-y-6 text-center'>
        <div className='flex justify-center'>
          <Construction className='size-12 text-cyan-600 dark:text-cyan-400' />
        </div>
        <div className='space-y-2'>
          <h2 className='text-2xl font-bold'>{t('No About Content Set')}</h2>
          <p className='text-muted-foreground'>
            {t(
              'The administrator has not configured any about content yet. You can set it in the settings page, supporting HTML or URL.'
            )}
          </p>
        </div>
        <div className='space-y-4 text-sm'>
          <p>
            {t('Xiaoxiao AI Platform Project Repository:')}{' '}
            <a
              href='https://github.com/Shamnick/Xiaoxiao-AI-Platform'
              target='_blank'
              rel='noopener noreferrer'
              className='text-primary hover:underline'
            >
              https://github.com/Shamnick/Xiaoxiao-AI-Platform
            </a>
          </p>
        </div>
      </div>
    </div>
  )
}

export function About() {
  const { t } = useTranslation()
  const { data, isLoading } = useQuery({
    queryKey: ['about-content'],
    queryFn: async () => requireServerSuccess(await getAboutContent()),
  })

  const rawContent = data?.data?.trim() ?? ''
  const hasContent = rawContent.length > 0
  const isUrl = hasContent && isHttpUrl(rawContent)
  const contentIsHtml = hasContent && isLikelyHtml(rawContent)

  if (isLoading) {
    return (
      <PublicLayout>
        <div className='mx-auto flex max-w-4xl flex-col gap-4 py-12'>
          <Skeleton className='h-8 w-[45%]' />
          <Skeleton className='h-4 w-full' />
          <Skeleton className='h-4 w-[90%]' />
          <Skeleton className='h-4 w-[80%]' />
        </div>
      </PublicLayout>
    )
  }

  return (
    <PublicLayout>
      <div className='mx-auto grid max-w-7xl items-start gap-5 py-8 lg:grid-cols-[minmax(0,1fr)_18rem]'>
        <div className='bg-card min-w-0 overflow-hidden rounded-xl border'>
          {!hasContent && <EmptyAboutState />}
          {isUrl && (
            <iframe
              src={rawContent}
              className='block h-[75dvh] w-full border-0'
              title={t('About')}
              sandbox='allow-forms allow-popups allow-popups-to-escape-sandbox allow-scripts'
            />
          )}
          {hasContent && !isUrl && (
            <RichContent
              mode={contentIsHtml ? 'html' : 'markdown'}
              htmlVariant='isolated'
              content={rawContent}
              className='prose-neutral dark:prose-invert max-w-none p-5 [overflow-wrap:anywhere] sm:p-8'
            />
          )}
        </div>
        <OpenSourceCredits />
      </div>
    </PublicLayout>
  )
}
