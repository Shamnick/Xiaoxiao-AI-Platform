import { useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'

import {
  IMAGE_ACCEPT,
  VIDEO_ACCEPT,
  assetFromFile,
  assetFromUrl,
  formatFileSize,
  isHttpUrl,
  safeCreateObjectUrl,
  safeRevokeObjectUrl,
  splitUrlInput,
  validateImageFile,
  validateVideoFile,
} from '../assets'
import type { AssetItem } from '../params'

type CommonSlotProps = {
  disabled?: boolean
}

function releaseItem(item: AssetItem | null) {
  if (item && item.kind === 'file') safeRevokeObjectUrl(item.url)
}

function dropHandlers(onFiles: (files: File[]) => void, disabled?: boolean) {
  return {
    onDragOver: (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault()
    },
    onDrop: (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault()
      if (disabled) return
      const files = [...(event.dataTransfer?.files ?? [])]
      if (files.length) onFiles(files)
    },
  }
}

function ImagePreviewMeta({
  item,
  onRemove,
  removeLabel,
}: {
  item: AssetItem
  onRemove: () => void
  removeLabel: string
}) {
  const { t } = useTranslation()
  return (
    <div className='grid min-w-0 gap-1'>
      <div className='bg-muted/50 relative aspect-square w-full overflow-hidden rounded-lg border'>
        {item.url ? (
          <img
            src={item.url}
            alt={item.name}
            className='size-full object-cover'
          />
        ) : (
          <div className='text-muted-foreground grid size-full place-items-center p-2 text-center text-xs'>
            {t('Image preview')}
          </div>
        )}
      </div>
      <p className='truncate text-xs font-medium' title={item.name}>
        {item.name}
      </p>
      <div className='flex items-center justify-between gap-1'>
        <span className='text-muted-foreground text-[11px]'>
          {formatFileSize(item.size, t)}
        </span>
        <Button
          type='button'
          variant='ghost'
          size='xs'
          aria-label={removeLabel}
          onClick={onRemove}
        >
          {t('Remove')}
        </Button>
      </div>
    </div>
  )
}

export function ReferenceImagesField({
  idPrefix,
  maxImages,
  maxImageMb,
  items,
  disabled,
  onChange,
}: {
  idPrefix: string
  maxImages: number
  maxImageMb: number
  items: AssetItem[]
  onChange: (items: AssetItem[]) => void
} & CommonSlotProps) {
  const { t } = useTranslation()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [urlOpen, setUrlOpen] = useState(false)
  const [urlText, setUrlText] = useState('')
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const inputId = `${idPrefix}-reference-images`
  const urlInputId = `${idPrefix}-reference-image-url`

  function addFiles(files: File[]) {
    const errors: string[] = []
    const accepted: AssetItem[] = []
    let count = items.length
    for (const file of files) {
      if (count >= maxImages) {
        errors.push(
          t('You can add up to {{count}} reference images.', {
            count: maxImages,
          })
        )
        break
      }
      const invalid = validateImageFile(file, maxImageMb, t)
      if (invalid) {
        errors.push(invalid)
        continue
      }
      const objectUrl = safeCreateObjectUrl(file)
      accepted.push(assetFromFile(file, objectUrl))
      count += 1
    }
    if (accepted.length) onChange([...items, ...accepted])
    setError(errors.join(' '))
  }

  function addUrls() {
    const candidates = splitUrlInput(urlText)
    if (!candidates.length) {
      setError(t('Enter a valid http/https link.'))
      return
    }
    const errors: string[] = []
    const accepted: AssetItem[] = []
    let count = items.length
    for (const url of candidates) {
      if (count >= maxImages) {
        errors.push(
          t('You can add up to {{count}} reference images.', {
            count: maxImages,
          })
        )
        break
      }
      if (!isHttpUrl(url)) {
        errors.push(t('Not a valid http/https link: {{url}}.', { url }))
        continue
      }
      accepted.push(assetFromUrl(url))
      count += 1
    }
    if (accepted.length) onChange([...items, ...accepted])
    setError(errors.join(' '))
    if (!errors.length) setUrlText('')
  }

  return (
    <section aria-label={t('Reference images')} className='grid min-w-0 gap-2'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <label htmlFor={inputId} className='text-sm font-medium'>
          {t('Reference images')}
        </label>
        <span className='text-muted-foreground text-xs'>
          {t('{{selected}}/{{limit}} selected · up to {{size}} MB each', {
            selected: items.length,
            limit: maxImages,
            size: maxImageMb,
          })}
        </span>
      </div>
      <div
        {...dropHandlers(addFiles, disabled)}
        onDragEnter={() => setDragging(true)}
        onDragLeave={() => setDragging(false)}
        className={`bg-muted/20 grid min-w-0 gap-2 rounded-xl border border-dashed p-3 text-center transition-colors ${
          dragging ? 'border-primary bg-primary/5' : ''
        }`}
      >
        <input
          ref={fileInputRef}
          id={inputId}
          type='file'
          accept={IMAGE_ACCEPT}
          multiple
          className='sr-only'
          disabled={disabled}
          onChange={(event) => {
            const files = event.target.files
            if (files) addFiles([...files])
            event.target.value = ''
          }}
        />
        <p className='text-muted-foreground text-xs'>
          {t('Click to choose or drag images here (PNG / JPEG / WebP / GIF)')}
        </p>
        <div>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={disabled || items.length >= maxImages}
            onClick={() => fileInputRef.current?.click()}
          >
            {t('Upload reference images')}
          </Button>
        </div>
      </div>
      <Collapsible open={urlOpen} onOpenChange={setUrlOpen}>
        <CollapsibleTrigger
          type='button'
          className='text-primary focus-visible:ring-ring w-fit rounded text-xs underline-offset-4 outline-none hover:underline focus-visible:ring-2'
        >
          {t('Or enter an image link')}
        </CollapsibleTrigger>
        <CollapsibleContent className='pt-2'>
          <div className='grid gap-1.5'>
            <label htmlFor={urlInputId} className='sr-only'>
              {t('Image link')}
            </label>
            <div className='flex flex-wrap gap-2 sm:flex-nowrap'>
              <Input
                id={urlInputId}
                type='url'
                className='min-w-0 flex-1'
                placeholder='https://example.com/image.png'
                value={urlText}
                disabled={disabled}
                onChange={(event) => setUrlText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    if (!disabled) addUrls()
                  }
                }}
              />
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={disabled}
                onClick={addUrls}
              >
                {t('Add')}
              </Button>
            </div>
            <p className='text-muted-foreground text-[11px]'>
              {t('Paste one or more http/https image links.')}
            </p>
          </div>
        </CollapsibleContent>
      </Collapsible>
      {error && <p className='text-destructive text-xs'>{error}</p>}
      {items.length > 0 && (
        <ul className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
          {items.map((item, index) => (
            <li key={item.id} className='min-w-0'>
              <ImagePreviewMeta
                item={item}
                removeLabel={t('Remove reference image {{index}}: {{name}}', {
                  index: index + 1,
                  name: item.name,
                })}
                onRemove={() => {
                  releaseItem(item)
                  onChange(items.filter((entry) => entry.id !== item.id))
                  setError('')
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function SingleImageSlot({
  idPrefix,
  fieldKey,
  title,
  hint,
  uploadLabel,
  urlTriggerLabel,
  urlInputLabel,
  removeLabel,
  maxImageMb,
  item,
  disabled,
  onChange,
}: {
  idPrefix: string
  fieldKey: string
  title: string
  hint: string
  uploadLabel: string
  urlTriggerLabel: string
  urlInputLabel: string
  removeLabel: string
  maxImageMb: number
  item: AssetItem | null
  onChange: (item: AssetItem | null) => void
} & CommonSlotProps) {
  const { t } = useTranslation()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [urlOpen, setUrlOpen] = useState(false)
  const [urlText, setUrlText] = useState('')
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const inputId = `${idPrefix}-${fieldKey}`
  const urlInputId = `${inputId}-url`

  function setSingle(next: AssetItem | null) {
    if (item && item.id !== next?.id) releaseItem(item)
    onChange(next)
  }

  function acceptFiles(files: File[]) {
    const file = files[0]
    if (!file) return
    const invalid = validateImageFile(file, maxImageMb, t)
    if (invalid) {
      setError(invalid)
      return
    }
    const objectUrl = safeCreateObjectUrl(file)
    setSingle(assetFromFile(file, objectUrl))
    setError('')
  }

  function addUrl() {
    const url = urlText.trim()
    if (!isHttpUrl(url)) {
      setError(t('Enter a valid http/https link.'))
      return
    }
    setSingle(assetFromUrl(url))
    setUrlText('')
    setError('')
  }

  return (
    <section
      aria-label={title}
      className='grid min-w-0 gap-2 rounded-xl border border-dashed p-3'
    >
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <label htmlFor={inputId} className='text-sm font-medium'>
          {title}
        </label>
        <span className='text-muted-foreground text-xs'>
          {t('One image · up to {{size}} MB', { size: maxImageMb })}
        </span>
      </div>
      <p className='text-muted-foreground text-xs'>{hint}</p>
      <div
        {...dropHandlers(acceptFiles, disabled)}
        onDragEnter={() => setDragging(true)}
        onDragLeave={() => setDragging(false)}
        className={`grid gap-2 rounded-lg border border-dashed p-3 text-center ${
          dragging ? 'border-primary bg-primary/5' : 'bg-muted/20'
        }`}
      >
        <input
          ref={fileInputRef}
          id={inputId}
          type='file'
          accept={IMAGE_ACCEPT}
          className='sr-only'
          disabled={disabled}
          onChange={(event) => {
            const files = event.target.files
            if (files) acceptFiles([...files])
            event.target.value = ''
          }}
        />
        <div>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
          >
            {item ? t('Replace file') : uploadLabel}
          </Button>
        </div>
      </div>
      <Collapsible open={urlOpen} onOpenChange={setUrlOpen}>
        <CollapsibleTrigger
          type='button'
          className='text-primary focus-visible:ring-ring w-fit rounded text-xs underline-offset-4 outline-none hover:underline focus-visible:ring-2'
        >
          {urlTriggerLabel}
        </CollapsibleTrigger>
        <CollapsibleContent className='pt-2'>
          <div className='grid gap-1.5'>
            <label htmlFor={urlInputId} className='sr-only'>
              {urlInputLabel}
            </label>
            <div className='flex flex-wrap gap-2 sm:flex-nowrap'>
              <Input
                id={urlInputId}
                type='url'
                className='min-w-0 flex-1'
                placeholder='https://example.com/image.png'
                value={urlText}
                disabled={disabled}
                onChange={(event) => setUrlText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    if (!disabled) addUrl()
                  }
                }}
              />
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={disabled}
                onClick={addUrl}
              >
                {t('Add link')}
              </Button>
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>
      {error && <p className='text-destructive text-xs'>{error}</p>}
      {item && (
        <div className='max-w-40'>
          <ImagePreviewMeta
            item={item}
            removeLabel={removeLabel}
            onRemove={() => {
              setSingle(null)
              setError('')
            }}
          />
        </div>
      )}
    </section>
  )
}

export function ReferenceVideoSlot({
  idPrefix,
  maxVideoMb,
  maxSeconds,
  acceptsWebm = true,
  item,
  disabled,
  onChange,
}: {
  idPrefix: string
  maxVideoMb: number
  maxSeconds?: number
  acceptsWebm?: boolean
  item: AssetItem | null
  onChange: (item: AssetItem | null) => void
} & CommonSlotProps) {
  const { t } = useTranslation()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [urlText, setUrlText] = useState('')
  const inputId = `${idPrefix}-reference-video`
  const urlInputId = `${idPrefix}-reference-video-url`

  function setSingle(next: AssetItem | null) {
    if (item && item.id !== next?.id) releaseItem(item)
    onChange(next)
  }

  function acceptFiles(files: File[]) {
    const file = files[0]
    if (!file) return
    const invalid =
      file.type === 'video/webm' && !acceptsWebm
        ? t('This model reads MP4 and MOV videos only.')
        : validateVideoFile(file, maxVideoMb, t)
    if (invalid) {
      setError(invalid)
      return
    }
    const objectUrl = safeCreateObjectUrl(file)
    setSingle(assetFromFile(file, objectUrl))
    setError('')
  }

  function addUrl() {
    const url = urlText.trim()
    if (!isHttpUrl(url)) {
      setError(t('Enter a valid http/https link.'))
      return
    }
    setSingle(assetFromUrl(url))
    setUrlText('')
    setError('')
  }

  return (
    <section
      aria-label={t('Reference video')}
      className='grid min-w-0 gap-2 rounded-xl border border-dashed p-3'
    >
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <label htmlFor={inputId} className='text-sm font-medium'>
          {t('Reference video')}
        </label>
        <span className='text-muted-foreground text-xs'>
          {t('One video · up to {{size}} MB', { size: maxVideoMb })}
        </span>
      </div>
      <div
        {...dropHandlers(acceptFiles, disabled)}
        className='bg-muted/20 grid gap-2 rounded-lg border border-dashed p-3 text-center'
      >
        <input
          ref={fileInputRef}
          id={inputId}
          type='file'
          accept={VIDEO_ACCEPT}
          className='sr-only'
          disabled={disabled}
          onChange={(event) => {
            const files = event.target.files
            if (files) acceptFiles([...files])
            event.target.value = ''
          }}
        />
        <p className='text-muted-foreground text-xs'>
          {acceptsWebm
            ? t('MP4 / WebM / MOV, or paste a video link')
            : t('MP4 / MOV, or paste a video link')}
          {maxSeconds !== undefined &&
            ` · ${t('up to {{count}} s', { count: maxSeconds })}`}
        </p>
        <div>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
          >
            {item ? t('Replace file') : t('Upload reference video')}
          </Button>
        </div>
      </div>
      <div className='grid gap-1.5'>
        <label htmlFor={urlInputId} className='text-xs font-medium'>
          {t('Video link')}
        </label>
        <div className='flex flex-wrap gap-2 sm:flex-nowrap'>
          <Input
            id={urlInputId}
            type='url'
            className='min-w-0 flex-1'
            placeholder='https://example.com/video.mp4'
            value={urlText}
            disabled={disabled}
            onChange={(event) => setUrlText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                if (!disabled) addUrl()
              }
            }}
          />
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={disabled}
            onClick={addUrl}
          >
            {t('Add link')}
          </Button>
        </div>
      </div>
      {error && <p className='text-destructive text-xs'>{error}</p>}
      {item && (
        <div className='grid min-w-0 gap-2'>
          <video
            src={item.url}
            controls
            playsInline
            muted
            aria-label={t('Reference video preview')}
            className='max-h-44 w-full rounded-lg bg-black/5'
          />
          <div className='flex flex-wrap items-center justify-between gap-2 text-xs'>
            <span className='min-w-0 truncate font-medium' title={item.name}>
              {item.name} ({formatFileSize(item.size, t)})
            </span>
            <Button
              type='button'
              variant='ghost'
              size='xs'
              aria-label={t('Remove reference video')}
              onClick={() => {
                setSingle(null)
                setError('')
              }}
            >
              {t('Remove')}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
