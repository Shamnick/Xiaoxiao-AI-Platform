import {
  AudioLines,
  Check,
  CircleAlert,
  FileText,
  ImageOff,
  Play,
  Star,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Spinner } from '@/components/ui/spinner'
import { translateServerText } from '@/lib/server-error-message'
import { cn } from '@/lib/utils'

import { formatClock } from '../gallery-view'
import { useNearViewport } from '../hooks/use-near-viewport'
import { useWorkMedia } from '../hooks/use-work-media'
import { isPicture, useWorkStore, type Work } from '../work-store'

// Narrower tiles have no room for a caption or buttons; the viewer has both.
const ROOMY_WIDTH = 170

function Elapsed(props: { since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <span className='tabular-nums'>
      {formatClock((now - props.since) / 1000)}
    </span>
  )
}

function RunningTile(props: { work: Work; roomy: boolean }) {
  const { t } = useTranslation()
  const { work } = props
  return (
    <div className='text-muted-foreground grid size-full place-content-center justify-items-center gap-2 p-3 text-center text-xs'>
      <Spinner aria-hidden='true' className='text-primary size-5' />
      <span>
        {props.roomy && `${t('Generating...')} `}
        <Elapsed since={work.startedAt ?? work.createdAt} />
      </span>
      {work.progress !== undefined && (
        <Progress
          aria-label={t('Video progress')}
          value={work.progress}
          className='w-20'
        />
      )}
    </div>
  )
}

function FailedTile(props: { work: Work; roomy: boolean }) {
  const { t } = useTranslation()
  const { work } = props
  const retry = useWorkStore((state) => state.retry)
  const canRetry = useWorkStore((state) => state.canRetry)
  return (
    <div className='bg-destructive/5 flex size-full flex-col items-center justify-center gap-2 p-3 text-center text-xs'>
      <CircleAlert aria-hidden='true' className='text-destructive size-5' />
      {props.roomy ? (
        <p role='alert' className='line-clamp-3 w-full break-words'>
          {translateServerText(t, work.error ?? '')}
        </p>
      ) : (
        <p role='alert'>{t('Failed')}</p>
      )}
      {props.roomy && canRetry(work.id) && (
        <Button
          type='button'
          size='xs'
          variant='outline'
          className='relative z-10'
          onClick={() => retry(work.id)}
        >
          {work.taskId ? t('Check again') : t('Retry')}
        </Button>
      )}
    </div>
  )
}

function TextTile(props: { work: Work }) {
  return (
    <div className='flex size-full flex-col gap-2 overflow-hidden p-4 pt-10 text-sm'>
      <p className='text-muted-foreground flex items-center gap-1.5 text-xs'>
        <FileText aria-hidden='true' className='size-3.5 shrink-0' />
        <span className='truncate'>{props.work.prompt}</span>
      </p>
      <p className='min-h-0 flex-1 overflow-hidden [mask-image:linear-gradient(black_60%,transparent)] leading-relaxed'>
        {props.work.text}
      </p>
    </div>
  )
}

/** Remembers the true shape of a file, which providers do not always follow. */
function useShape(work: Work) {
  const update = useWorkStore((state) => state.update)
  return (width: number, height: number) => {
    if (!width || !height) return
    if (work.width === width && work.height === height) return
    update(work.id, { width, height, ratio: width / height })
  }
}

function MediaTile(props: { work: Work; near: boolean; crop: boolean }) {
  const { t } = useTranslation()
  const { work } = props
  const media = useWorkMedia(work, props.near)
  const setShape = useShape(work)
  const video = useRef<HTMLVideoElement>(null)
  const [seconds, setSeconds] = useState<number>()
  const fit = cn('size-full', props.crop ? 'object-cover' : 'object-contain')

  if (media.expired) {
    return (
      <div className='text-muted-foreground grid size-full place-content-center justify-items-center gap-2 p-3 text-center text-xs'>
        <ImageOff aria-hidden='true' className='size-5' />
        {t('This file is no longer available.')}
      </div>
    )
  }
  if (!media.src) return <div className='bg-muted size-full animate-pulse' />
  if (work.medium === 'audio') {
    return (
      <div className='flex size-full flex-col justify-end gap-2 p-3 pt-10'>
        <p className='flex min-h-0 gap-1.5 text-sm'>
          <AudioLines
            aria-hidden='true'
            className='text-primary mt-0.5 size-4 shrink-0'
          />
          <span className='line-clamp-3'>{work.prompt}</span>
        </p>
        <audio
          className='relative z-10 h-9 w-full'
          controls
          preload='metadata'
          src={media.src}
          aria-label={work.prompt}
          onError={media.onError}
        />
      </div>
    )
  }
  if (isPicture(work)) {
    return (
      <img
        className={fit}
        src={media.src}
        alt={work.prompt}
        decoding='async'
        onLoad={(event) =>
          setShape(
            event.currentTarget.naturalWidth,
            event.currentTarget.naturalHeight
          )
        }
        onError={media.onError}
      />
    )
  }
  return (
    <div
      className='size-full'
      onPointerEnter={() => void video.current?.play()?.catch(() => undefined)}
      onPointerLeave={() => video.current?.pause()}
    >
      <video
        ref={video}
        className={fit}
        src={media.src}
        aria-label={work.prompt}
        muted
        loop
        playsInline
        preload='metadata'
        onLoadedMetadata={(event) => {
          setShape(
            event.currentTarget.videoWidth,
            event.currentTarget.videoHeight
          )
          setSeconds(event.currentTarget.duration)
        }}
        onError={media.onError}
      />
      <span className='pointer-events-none absolute right-2 bottom-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white tabular-nums transition-opacity group-hover/tile:opacity-0'>
        <Play aria-hidden='true' className='size-3 fill-current' />
        {seconds !== undefined &&
          Number.isFinite(seconds) &&
          formatClock(seconds)}
      </span>
    </div>
  )
}

export function WorkTile(props: {
  work: Work
  width: number
  crop: boolean
  /** Any work is selected: a click selects instead of opening. */
  selecting: boolean
  selected: boolean
  onOpen: () => void
  onSelect: (range: boolean) => void
}) {
  const { t } = useTranslation()
  const { work } = props
  const root = useRef<HTMLDivElement>(null)
  const near = useNearViewport(root)
  const setFavorite = useWorkStore((state) => state.setFavorite)
  const roomy = props.width >= ROOMY_WIDTH
  const quiet =
    'opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100'

  let content = <MediaTile work={work} near={near} crop={props.crop} />
  if (work.status === 'running') {
    content = <RunningTile work={work} roomy={roomy} />
  } else if (work.status === 'failed') {
    content = <FailedTile work={work} roomy={roomy} />
  } else if (work.text !== undefined) {
    content = <TextTile work={work} />
  }

  return (
    <div
      ref={root}
      role='listitem'
      aria-busy={work.status === 'running' || undefined}
      className={cn(
        'group/tile bg-card relative size-full overflow-hidden rounded-xl border',
        props.selected && 'ring-primary ring-2'
      )}
    >
      {content}
      <button
        type='button'
        className='focus-visible:ring-ring absolute inset-0 cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-inset'
        aria-label={t('Open: {{name}}', { name: work.prompt })}
        onClick={(event) => {
          if (props.selecting) props.onSelect(event.shiftKey)
          else props.onOpen()
        }}
      />
      <Button
        type='button'
        size='icon-xs'
        variant={props.selected ? 'default' : 'secondary'}
        aria-label={t('Select')}
        aria-pressed={props.selected}
        className={cn(
          'absolute top-2 left-2 rounded-full transition-opacity',
          !props.selected && !props.selecting && quiet
        )}
        onClick={(event) => props.onSelect(event.shiftKey)}
      >
        <Check aria-hidden='true' />
      </Button>
      {work.status === 'done' && (
        <Button
          type='button'
          size='icon-xs'
          variant='secondary'
          aria-label={t('Favorite')}
          aria-pressed={Boolean(work.favorite)}
          className={cn(
            'absolute top-2 right-2 rounded-full transition-opacity',
            !work.favorite && quiet
          )}
          onClick={() => setFavorite([work.id], !work.favorite)}
        >
          <Star
            aria-hidden='true'
            className={cn(work.favorite && 'fill-current text-yellow-400')}
          />
        </Button>
      )}
      {roomy && work.status === 'done' && work.medium !== 'audio' && (
        <div
          aria-hidden='true'
          className='pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 pt-8 text-xs text-white opacity-0 transition-opacity group-hover/tile:opacity-100'
        >
          <p className='line-clamp-2'>{work.prompt}</p>
          <p className='truncate text-white/70'>{work.model}</p>
        </div>
      )}
    </div>
  )
}
