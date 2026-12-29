import { useQuery } from '@tanstack/react-query'
import { AudioLines, Film, Image as ImageIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { getServerErrorMessage } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import { fetchMediaModels, type Medium } from './api'
import { CreationPanel } from './components/creation-panel'
import { Gallery } from './components/gallery'
import { VoicePanel } from './components/voice-panel'
import { useDraftStore } from './draft-store'
import { NO_FILTER } from './gallery-view'
import { useWorkActions } from './hooks/use-work-actions'
import { useWorkStore } from './work-store'

// On a phone the form and the works are stacked; go to the one that changed.
function reveal(element: HTMLElement | null) {
  if (!element) return
  const { top } = element.getBoundingClientRect()
  if (top >= 0 && top < window.innerHeight * 0.6) return
  element.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

export function Studio() {
  const { t } = useTranslation()
  const userId = useAuthStore((state) => state.auth.user?.id)
  const tab = useDraftStore((state) => state.tab)
  const setTab = useDraftStore((state) => state.setTab)
  const openWorks = useWorkStore((state) => state.open)
  const [filter, setFilter] = useState(NO_FILTER)
  const form = useRef<HTMLDivElement>(null)
  const results = useRef<HTMLElement>(null)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['studio', 'media-models', userId],
    queryFn: ({ signal }) => fetchMediaModels(signal),
    enabled: userId != null,
    meta: { errorToast: false },
  })
  const actions = useWorkActions(data, () => reveal(form.current))

  useEffect(() => {
    void openWorks(userId ?? null)
  }, [openWorks, userId])

  function showResults() {
    // A filter must not hide the work that was just started.
    setFilter(NO_FILTER)
    reveal(results.current)
  }

  return (
    <main className='flex min-h-0 flex-1 flex-col'>
      <div className='mx-auto grid w-full max-w-[1680px] gap-6 px-4 py-6 sm:px-6'>
        <header className='grid gap-1.5'>
          <h1 className='text-2xl font-semibold tracking-tight sm:text-3xl'>
            {t('Creation Studio')}
          </h1>
          <p className='text-muted-foreground text-sm'>
            {userId == null
              ? t(
                  'Write down your idea, then sign in to choose a model and generate. The draft stays in this browser tab.'
                )
              : t(
                  'Choose image, video or voice, then set everything the model supports with a click.'
                )}
          </p>
        </header>
        <div className='grid min-w-0 gap-6 lg:grid-cols-[23.5rem_minmax(0,1fr)]'>
          <div
            ref={form}
            className='bg-card min-w-0 scroll-mt-24 rounded-2xl border p-4 pb-0 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-13rem)] lg:self-start lg:overflow-y-auto'
          >
            <Tabs
              className='gap-5'
              value={tab}
              onValueChange={(value) => setTab(value as Medium)}
            >
              <TabsList aria-label={t('Creation type')} className='w-full'>
                <TabsTrigger value='image'>
                  <ImageIcon aria-hidden='true' /> {t('Image')}
                </TabsTrigger>
                <TabsTrigger value='video'>
                  <Film aria-hidden='true' /> {t('Video')}
                </TabsTrigger>
                <TabsTrigger value='audio'>
                  <AudioLines aria-hidden='true' /> {t('Voice')}
                </TabsTrigger>
              </TabsList>
              {error && (
                <ErrorState
                  description={getServerErrorMessage(error)}
                  onRetry={() => void refetch()}
                />
              )}
              {!error && isLoading && <LoadingState />}
              {!error && !isLoading && (
                <>
                  {(['image', 'video'] as const).map((medium) => (
                    <TabsContent key={medium} value={medium}>
                      <CreationPanel
                        medium={medium}
                        models={data?.[medium] ?? []}
                        userId={userId}
                        onStarted={showResults}
                      />
                    </TabsContent>
                  ))}
                  <TabsContent value='audio'>
                    <VoicePanel
                      models={data?.audio ?? []}
                      userId={userId}
                      onStarted={showResults}
                    />
                  </TabsContent>
                </>
              )}
            </Tabs>
          </div>
          <section
            ref={results}
            aria-label={t('Generation results')}
            className='min-w-0 scroll-mt-24'
          >
            <Gallery filter={filter} onFilter={setFilter} actions={actions} />
          </section>
        </div>
      </div>
    </main>
  )
}
