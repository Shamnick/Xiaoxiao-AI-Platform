import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { getServerErrorMessage } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import {
  fetchMediaModels,
  generationPayload,
  generateImages,
  generateVideo,
  type MediaInput,
  type MediaModel,
  type Medium,
} from './api'
import { safeRevokeObjectUrl } from './assets'
import { ParameterField } from './parameter-field'
import {
  buildParameterPayload,
  createEmptyDraft,
  validateCustomParamsJson,
  type ModelDraft,
} from './params'
import {
  ReferenceImagesField,
  ReferenceVideoSlot,
  SingleImageSlot,
} from './reference-upload'

// Translation keys, also registered in src/i18n/static-keys.ts.
const EXAMPLES = {
  image: [
    {
      nameKey: 'Misty mountains',
      promptKey:
        'A wide ink-wash mountain landscape: thin mist rises from the pine forest, distant peaks fade into blank space, and a small wooden boat rests by a stone bank nearby.',
    },
    {
      nameKey: 'Still life by the window',
      promptKey:
        'Afternoon side light passes through linen curtains onto a celadon teacup on a wooden table, in muted colors, keeping the subtle reflections of the glaze.',
    },
  ],
  video: [
    {
      nameKey: 'Rainy night street',
      promptKey:
        'The camera rises slowly from a close-up of raindrops falling into a puddle, then follows a person with an umbrella across the street as neon reflections ripple with each step.',
    },
    {
      nameKey: 'Long shot of the coast',
      promptKey:
        'A coast at dawn: the camera glides low over the waves along the beach, then slowly pulls back to reveal the rocks and a lighthouse on the horizon.',
    },
  ],
}

function readDraft(field: string) {
  try {
    return sessionStorage.getItem(`studio.draft.${field}`) ?? ''
  } catch {
    return ''
  }
}

function saveDraft(field: string, value: string) {
  try {
    sessionStorage.setItem(`studio.draft.${field}`, value)
  } catch {
    return
  }
}

export function Studio() {
  const { t } = useTranslation()
  const userId = useAuthStore((state) => state.auth.user?.id)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['studio', 'media-models', userId],
    queryFn: ({ signal }) => fetchMediaModels(signal),
    enabled: userId != null,
    meta: { errorToast: false },
  })
  return (
    <main className='flex min-h-0 flex-1 flex-col overflow-y-auto'>
      <div className='mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:px-8 sm:py-12'>
        <header className='grid gap-3 border-b pb-6'>
          <h1 className='text-3xl font-semibold tracking-tight sm:text-4xl'>
            {t('Creation Studio')}
          </h1>
          <p className='text-muted-foreground'>
            {userId == null
              ? t(
                  'Write down your idea, then sign in to choose a model and generate. The draft stays in this browser tab.'
                )
              : t(
                  'Choose image or video, describe the scene, and generate with the models available to your account.'
                )}
          </p>
        </header>
        <Tabs
          defaultValue={readDraft('mode') === 'video' ? 'video' : 'image'}
          onValueChange={(value) => saveDraft('mode', String(value))}
        >
          <TabsList aria-label={t('Creation type')} className='w-full sm:w-64'>
            <TabsTrigger value='image'>{t('Image')}</TabsTrigger>
            <TabsTrigger value='video'>{t('Video')}</TabsTrigger>
          </TabsList>
          {(['image', 'video'] as const).map((kind) => {
            return (
              <TabsContent key={kind} value={kind} keepMounted>
                {error && (
                  <div role='alert'>
                    {getServerErrorMessage(error)}{' '}
                    <Button variant='outline' onClick={() => void refetch()}>
                      {t('Retry')}
                    </Button>
                  </div>
                )}
                {!error && isLoading && <p role='status'>{t('Loading...')}</p>}
                {!error && !isLoading && (
                  <GenerationPanel
                    key={userId ?? 'guest'}
                    kind={kind}
                    readOnly={userId == null}
                    models={data?.[kind] ?? []}
                  />
                )}
              </TabsContent>
            )
          })}
        </Tabs>
      </div>
    </main>
  )
}

export function GenerationPanel({
  kind,
  models,
  readOnly = false,
}: {
  kind: Medium
  models: MediaModel[]
  readOnly?: boolean
}) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState('')
  const [draft, setDraft] = useState<ModelDraft>(createEmptyDraft)
  const trackedUrls = useRef(new Set<string>())
  const [prompt, setPrompt] = useState(() => readDraft(kind))
  function updatePrompt(value: string) {
    setPrompt(value)
    saveDraft(kind, value)
  }
  const [task, setTask] = useState('')
  const [progress, setProgress] = useState<number>()
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  const model = models.find((item) => item.name === selected) ?? models[0]
  useEffect(
    () => () => {
      for (const url of trackedUrls.current) safeRevokeObjectUrl(url)
    },
    []
  )
  const parameterResult = model
    ? buildParameterPayload(model, draft.params, t)
    : { values: {}, errors: {} }
  const customResult = validateCustomParamsJson(draft.customJson, t)
  const reference = model?.reference
  const maxImages = reference?.max_images ?? 0
  const maxImageMb = reference?.max_image_mb ?? 15
  const maxVideoMb = reference?.max_video_mb ?? 25
  const generation = useMutation({
    retry: false,
    meta: { errorToast: false },
    mutationFn: (signal: AbortSignal) => {
      if (!model) {
        return Promise.reject(new Error(t('Select a model first')))
      }
      const input: MediaInput = {
        model: model.name,
        prompt: prompt.trim(),
        ...parameterResult.values,
        ...customResult.value,
      }
      return generationPayload(model, input, draft).then((payload) =>
        kind === 'image'
          ? generateImages(payload, signal)
          : generateVideo(payload, signal, setTask, setProgress)
      )
    },
    onSettled: () => {
      active.current = null
    },
  })
  const ready = Boolean(
    !readOnly &&
    model &&
    !Object.keys(parameterResult.errors).length &&
    !customResult.error &&
    prompt.trim() &&
    !generation.isPending
  )
  const submitLabel = generation.isError ? t('Retry') : t('Generate')
  return (
    <div className='mt-4 grid gap-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]'>
      <form
        aria-label={kind === 'image' ? t('Image') : t('Video')}
        className='bg-card grid min-w-0 content-start gap-3 rounded-2xl border p-5 sm:p-7'
        onSubmit={(e) => {
          e.preventDefault()
          if (!ready || active.current) return
          active.current = new AbortController()
          setTask('')
          setProgress(undefined)
          generation.mutate(active.current.signal)
        }}
      >
        <h2 className='mb-2 text-xl font-semibold'>{t('Creation settings')}</h2>
        <label htmlFor={`${kind}-model`}>{t('Model')}</label>
        <NativeSelect
          id={`${kind}-model`}
          className='w-full'
          value={model?.name ?? ''}
          disabled={readOnly || !models.length || generation.isPending}
          onChange={(e) => {
            setSelected(e.target.value)
            setDraft(createEmptyDraft())
          }}
        >
          {!models.length && (
            <NativeSelectOption value=''>
              {readOnly
                ? t('Sign in to select a model')
                : t('No models available')}
            </NativeSelectOption>
          )}
          {models.map((item) => (
            <NativeSelectOption key={item.name} value={item.name}>
              {item.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {(model?.parameters ?? []).map((parameter) => (
          <ParameterField
            key={parameter.name}
            idPrefix={kind}
            field={parameter}
            value={draft.params[parameter.name] ?? ''}
            error={parameterResult.errors[parameter.name]}
            disabled={generation.isPending}
            onChange={(value) =>
              setDraft((current) => ({
                ...current,
                params: { ...current.params, [parameter.name]: value },
              }))
            }
          />
        ))}
        {reference && maxImages > 1 && (
          <ReferenceImagesField
            idPrefix={kind}
            maxImages={maxImages}
            maxImageMb={maxImageMb}
            items={draft.refImages}
            disabled={generation.isPending}
            onChange={(items) =>
              setDraft((current) => ({ ...current, refImages: items }))
            }
            onTrackUrl={(url) => url && trackedUrls.current.add(url)}
          />
        )}
        {reference && maxImages === 1 && (
          <SingleImageSlot
            idPrefix={kind}
            fieldKey='input-reference'
            title={t('Reference image')}
            hint={t(
              'Gives the model one image to start from, if it supports image input.'
            )}
            uploadLabel={t('Upload reference image')}
            urlTriggerLabel={t('Or enter an image link')}
            urlInputLabel={t('Image link')}
            removeLabel={t('Remove reference image')}
            maxImageMb={maxImageMb}
            item={draft.refImages[0] ?? null}
            disabled={generation.isPending}
            onChange={(item) =>
              setDraft((current) => ({
                ...current,
                refImages: item ? [item] : [],
              }))
            }
            onTrackUrl={(url) => url && trackedUrls.current.add(url)}
          />
        )}
        {reference?.last_frame && (
          <SingleImageSlot
            idPrefix={kind}
            fieldKey='last-frame'
            title={t('End frame')}
            hint={t('Sets the picture the video ends on.')}
            uploadLabel={t('Upload end frame')}
            urlTriggerLabel={t('Or enter an image link')}
            urlInputLabel={t('Image link')}
            removeLabel={t('Remove end frame')}
            maxImageMb={maxImageMb}
            item={draft.lastFrame}
            disabled={generation.isPending}
            onChange={(item) =>
              setDraft((current) => ({ ...current, lastFrame: item }))
            }
            onTrackUrl={(url) => url && trackedUrls.current.add(url)}
          />
        )}
        {reference?.mask && (
          <SingleImageSlot
            idPrefix={kind}
            fieldKey='mask'
            title={t('Mask')}
            hint={t('Only editing models accept a mask.')}
            uploadLabel={t('Upload mask')}
            urlTriggerLabel={t('Or enter an image link')}
            urlInputLabel={t('Image link')}
            removeLabel={t('Remove mask')}
            maxImageMb={maxImageMb}
            item={draft.mask}
            disabled={generation.isPending}
            onChange={(item) =>
              setDraft((current) => ({ ...current, mask: item }))
            }
            onTrackUrl={(url) => url && trackedUrls.current.add(url)}
          />
        )}
        {reference?.max_videos ? (
          <ReferenceVideoSlot
            idPrefix={kind}
            maxVideoMb={maxVideoMb}
            item={draft.refVideo}
            urlText={draft.videoUrlText}
            disabled={generation.isPending}
            onUrlTextChange={(value) =>
              setDraft((current) => ({ ...current, videoUrlText: value }))
            }
            onChange={(item) =>
              setDraft((current) => ({ ...current, refVideo: item }))
            }
            onTrackUrl={(url) => url && trackedUrls.current.add(url)}
          />
        ) : null}
        {model?.allow_custom_params && (
          <details className='rounded-xl border p-3'>
            <summary className='cursor-pointer text-sm font-medium'>
              {t('Advanced parameters')}
            </summary>
            <p className='text-muted-foreground mt-2 text-xs'>
              {t(
                'Parameters are forwarded as entered. The upstream model decides which ones it accepts.'
              )}
            </p>
            <label
              className='mt-3 grid gap-1.5 text-sm'
              htmlFor={`${kind}-custom-params`}
            >
              {t('Custom parameters (JSON)')}
              <Textarea
                id={`${kind}-custom-params`}
                rows={4}
                value={draft.customJson}
                disabled={generation.isPending}
                placeholder='{"negative_prompt":"blurry"}'
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    customJson: event.target.value,
                  }))
                }
              />
            </label>
            {customResult.error && (
              <p role='alert' className='text-destructive text-xs'>
                {customResult.error}
              </p>
            )}
          </details>
        )}
        <label className='mt-3' htmlFor={`${kind}-prompt`}>
          {t('Generation prompt')}
        </label>
        <Textarea
          id={`${kind}-prompt`}
          rows={5}
          placeholder={
            kind === 'image'
              ? t('Describe the image you want to create')
              : t('Describe the scene and camera movement')
          }
          value={prompt}
          disabled={generation.isPending}
          onChange={(e) => updatePrompt(e.target.value)}
        />
        <div className='flex flex-wrap items-center gap-2 text-xs'>
          <span className='text-muted-foreground'>{t('Try an example')}</span>
          {EXAMPLES[kind].map((example) => (
            <Button
              key={example.nameKey}
              type='button'
              size='sm'
              variant='outline'
              disabled={generation.isPending}
              onClick={() => updatePrompt(t(example.promptKey))}
            >
              {t(example.nameKey)}
            </Button>
          ))}
        </div>
        {readOnly ? (
          <Link
            className='bg-primary text-primary-foreground mt-3 rounded-lg px-4 py-2 text-center font-medium'
            to='/sign-in'
            search={{ redirect: '/studio' }}
          >
            {t('Sign in to generate')}
          </Link>
        ) : (
          <Button className='mt-3' type='submit' disabled={!ready}>
            {generation.isPending ? t('Generating...') : submitLabel}
          </Button>
        )}
      </form>
      <section
        className='bg-muted/30 grid min-w-0 content-start gap-4 rounded-2xl border p-5 sm:p-7'
        aria-live='polite'
      >
        <h2 className='text-xl font-semibold'>{t('Generation results')}</h2>
        {task && (
          <p className='break-all'>
            {t('Task ID')}: {task}
          </p>
        )}
        {generation.isIdle && (
          <div className='bg-background/60 grid min-h-56 place-content-center gap-2 rounded-xl border border-dashed p-6 text-center sm:min-h-72'>
            <p className='font-medium'>
              {kind === 'image' ? t('No images yet') : t('No videos yet')}
            </p>
            <p className='text-muted-foreground'>
              {t('Finished work appears here for preview and download.')}
            </p>
          </div>
        )}
        {generation.isPending && <p role='status'>{t('Generating...')}</p>}
        {kind === 'video' && generation.isPending && (
          <div>
            <progress
              className='w-full'
              aria-label={t('Video progress')}
              max={100}
              value={progress}
            />
            {progress != null && <span>{progress}%</span>}
          </div>
        )}
        {generation.isError && (
          <p role='alert'>{getServerErrorMessage(generation.error)}</p>
        )}
        {generation.data?.map((url, index) => (
          <figure key={url} className='grid gap-2'>
            {kind === 'image' ? (
              <img
                className='w-full rounded-lg'
                src={url}
                alt={`${t('Image')} ${index + 1}`}
              />
            ) : (
              <video
                className='w-full rounded-lg'
                src={url}
                controls
                aria-label={t('Video')}
              />
            )}
            <figcaption>
              <a
                className='underline'
                href={url}
                download
                target='_blank'
                rel='noopener noreferrer'
              >
                {t('Download')} {index + 1}
              </a>
            </figcaption>
          </figure>
        ))}
      </section>
    </div>
  )
}
