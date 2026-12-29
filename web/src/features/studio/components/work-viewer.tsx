import {
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Download,
  ExternalLink,
  ImageOff,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Trash2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { toIntlLocale } from '@/i18n/languages'
import { translateServerText } from '@/lib/server-error-message'
import { cn } from '@/lib/utils'

import { useModeLabel } from '../hooks/use-mode-label'
import type { WorkActions } from '../hooks/use-work-actions'
import { useWorkMedia } from '../hooks/use-work-media'
import { optionLabel, parameterLabel } from '../params'
import { downloadWork } from '../work-files'
import { isPicture, useWorkStore, type Work } from '../work-store'

function Stage(props: { work: Work; src?: string; onError: () => void }) {
  const { t } = useTranslation()
  const { work, src } = props
  const fit = 'max-h-[45dvh] max-w-full rounded-lg object-contain lg:max-h-[76dvh]'
  if (work.status === 'running') {
    return (
      <p role='status' className='flex items-center gap-2 text-sm'>
        <Spinner aria-hidden='true' /> {t('Generating...')}
      </p>
    )
  }
  if (work.status === 'failed') {
    return (
      <p
        role='alert'
        className='text-destructive max-w-prose text-sm break-words'
      >
        {translateServerText(t, work.error ?? '')}
      </p>
    )
  }
  if (work.text !== undefined) {
    return (
      <p className='max-h-[45dvh] w-full self-start overflow-y-auto p-2 leading-relaxed whitespace-pre-wrap lg:max-h-[76dvh]'>
        {work.text}
      </p>
    )
  }
  if (!src) return <Spinner aria-label={t('Loading...')} />
  if (isPicture(work)) {
    return (
      <img className={fit} src={src} alt={work.prompt} onError={props.onError} />
    )
  }
  if (work.medium === 'audio') {
    return (
      <audio
        className='w-full max-w-lg'
        controls
        src={src}
        aria-label={work.prompt}
        onError={props.onError}
      />
    )
  }
  return (
    <video
      className={fit}
      src={src}
      controls
      autoPlay
      loop
      playsInline
      aria-label={work.prompt}
      onError={props.onError}
    />
  )
}

function Facts(props: { work: Work }) {
  const { t, i18n } = useTranslation()
  const { work } = props
  const labelOf = useModeLabel()
  const locale = toIntlLocale(i18n?.resolvedLanguage || i18n?.language)
  const facts: [string, string][] = []
  if (work.mode && work.medium !== 'audio') {
    facts.push([t('Generation mode'), labelOf(work.mode, work.medium)])
  }
  if (work.width && work.height) {
    facts.push([t('Dimensions'), `${work.width} × ${work.height}`])
  }
  for (const [name, value] of Object.entries(work.params)) {
    if (name === 'n') continue
    const field = { name, type: 'text' as const }
    const shown =
      value === 'true' || value === 'false'
        ? t(value === 'true' ? 'On' : 'Off')
        : optionLabel(field, value, t)
    facts.push([parameterLabel(field, t), shown])
  }
  facts.push([
    t('Created at'),
    new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(work.createdAt),
  ])
  if (work.taskId) facts.push([t('Task ID'), work.taskId])
  return (
    <dl className='grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-xs'>
      {facts.map(([label, value]) => (
        <div key={label} className='contents'>
          <dt className='text-muted-foreground'>{label}</dt>
          <dd className='text-right break-words'>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** One result at full size, with everything that can be done with it. */
export function WorkViewer(props: {
  work: Work
  previous?: () => void
  next?: () => void
  actions: WorkActions
  onClose: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const { work, actions } = props
  const media = useWorkMedia(work)
  const setFavorite = useWorkStore((state) => state.setFavorite)
  const retry = useWorkStore((state) => state.retry)
  const canRetry = useWorkStore((state) => state.canRetry)
  const done = work.status === 'done'
  const isImage = done && work.medium === 'image' && !media.expired
  const leaveFor = (action: () => void) => () => {
    props.onClose()
    action()
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
      title={work.model}
      titleClassName='truncate pr-8'
      contentClassName='sm:max-w-[min(92vw,1280px)]'
    >
      <div
        className='grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]'
        onKeyDown={(event) => {
          // Arrow keys inside a player move its own position.
          if (event.target instanceof HTMLMediaElement) return
          if (event.key === 'ArrowLeft') props.previous?.()
          if (event.key === 'ArrowRight') props.next?.()
        }}
      >
        <div className='bg-muted/40 relative grid min-h-48 place-items-center rounded-xl p-2 lg:min-h-[60dvh]'>
          {media.expired && work.text === undefined ? (
            <p className='text-muted-foreground grid justify-items-center gap-2 text-sm'>
              <ImageOff aria-hidden='true' />
              {t('This file is no longer available.')}
            </p>
          ) : (
            <Stage
              key={work.id}
              work={work}
              src={media.src}
              onError={media.onError}
            />
          )}
          {props.previous && (
            <Button
              type='button'
              size='icon'
              variant='secondary'
              className='absolute left-2 rounded-full'
              aria-label={t('Previous')}
              onClick={props.previous}
            >
              <ChevronLeft aria-hidden='true' />
            </Button>
          )}
          {props.next && (
            <Button
              type='button'
              size='icon'
              variant='secondary'
              className='absolute right-2 rounded-full'
              aria-label={t('Next')}
              onClick={props.next}
            >
              <ChevronRight aria-hidden='true' />
            </Button>
          )}
        </div>
        <aside className='grid content-start gap-4'>
          <div className='grid gap-1'>
            <div className='flex items-center justify-between'>
              <h3 className='text-sm font-medium'>
                {work.task === 'transcription'
                  ? t('Audio file')
                  : t('Generation prompt')}
              </h3>
              <CopyButton
                value={work.text ?? work.prompt}
                size='icon'
                aria-label={
                  work.text === undefined ? t('Copy prompt') : t('Copy text')
                }
              />
            </div>
            <p className='text-muted-foreground max-h-40 overflow-y-auto text-sm break-words whitespace-pre-wrap'>
              {work.prompt}
            </p>
          </div>
          <Facts work={work} />
          <div className='grid grid-cols-2 gap-2'>
            {done && !media.expired && (
              <Button type='button' onClick={() => void downloadWork(work)}>
                <Download aria-hidden='true' /> {t('Download')}
              </Button>
            )}
            {done && (
              <Button
                type='button'
                variant='outline'
                aria-pressed={Boolean(work.favorite)}
                onClick={() => setFavorite([work.id], !work.favorite)}
              >
                <Star
                  aria-hidden='true'
                  className={cn(
                    work.favorite && 'fill-current text-yellow-400'
                  )}
                />
                {t('Favorite')}
              </Button>
            )}
            {work.status === 'failed' && canRetry(work.id) && (
              <Button type='button' onClick={() => retry(work.id)}>
                <RotateCcw aria-hidden='true' />
                {work.taskId ? t('Check again') : t('Retry')}
              </Button>
            )}
            <Button
              type='button'
              variant='outline'
              onClick={leaveFor(() => actions.reuse(work))}
            >
              <SlidersHorizontal aria-hidden='true' /> {t('Reuse settings')}
            </Button>
            {isImage && actions.canEditImage && (
              <Button
                type='button'
                variant='outline'
                onClick={leaveFor(() => void actions.editImage(work))}
              >
                <Pencil aria-hidden='true' /> {t('Edit image')}
              </Button>
            )}
            {isImage && actions.canAnimate && (
              <Button
                type='button'
                variant='outline'
                onClick={leaveFor(() => void actions.animate(work))}
              >
                <Clapperboard aria-hidden='true' /> {t('Make a video')}
              </Button>
            )}
            {done && media.src && work.medium !== 'audio' && (
              <Button
                type='button'
                variant='outline'
                nativeButton={false}
                render={
                  <a href={media.src} target='_blank' rel='noopener noreferrer' />
                }
              >
                <ExternalLink aria-hidden='true' /> {t('Open original')}
              </Button>
            )}
            <Button
              type='button'
              variant='destructive'
              onClick={props.onDelete}
            >
              <Trash2 aria-hidden='true' /> {t('Delete')}
            </Button>
          </div>
        </aside>
      </div>
    </Dialog>
  )
}
