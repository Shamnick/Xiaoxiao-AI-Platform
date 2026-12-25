import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Main } from '@/components/layout'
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

const examples = {
  image: [
    [
      '山间晨雾',
      '一幅横构图的水墨山景，薄雾从松林升起，远山留白，近处一叶木舟停在石岸边。',
    ],
    [
      '窗边静物',
      '午后侧光穿过亚麻窗帘，照亮木桌上的青瓷茶杯，低饱和色调，保留釉面的细微反光。',
    ],
  ],
  video: [
    [
      '雨夜街景',
      '镜头从雨滴落入水洼的特写缓缓抬升，跟随撑伞的人穿过街口，霓虹倒影随脚步晃动。',
    ],
    [
      '海岸长镜头',
      '清晨的海岸，镜头贴近浪花沿沙滩平移，再慢慢拉远，露出礁石与天边的灯塔。',
    ],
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
    <Main className='overflow-y-auto'>
      <div className='mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:px-8 sm:py-12'>
        <header className='grid gap-3 border-b pb-6'>
          <h1 className='text-3xl font-semibold tracking-tight sm:text-4xl'>
            影像工坊
          </h1>
          <p className='text-muted-foreground'>
            {userId == null
              ? '先写下构想，登录后即可选择模型继续生成。草稿保存在当前标签页。'
              : '选择创作类型，描述画面，再使用账户可用的模型生成作品。'}
          </p>
        </header>
        <Tabs
          defaultValue={readDraft('mode') === 'video' ? 'video' : 'image'}
          onValueChange={(value) => saveDraft('mode', String(value))}
        >
          <TabsList aria-label='创作类型' className='w-full sm:w-64'>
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
    </Main>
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
    ? buildParameterPayload(model, draft.params)
    : { values: {}, errors: {} }
  const customResult = validateCustomParamsJson(draft.customJson)
  const reference = model?.reference
  const maxImages = reference?.max_images ?? 0
  const maxImageMb = reference?.max_image_mb ?? 15
  const maxVideoMb = reference?.max_video_mb ?? 25
  const generation = useMutation({
    retry: false,
    meta: { errorToast: false },
    mutationFn: (signal: AbortSignal) => {
      if (!model) return Promise.reject(new Error('No media model is selected'))
      const input: MediaInput = {
        model: model?.name ?? '',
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
        <h2 className='mb-2 text-xl font-semibold'>创作设置</h2>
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
            title='参考图'
            hint='为支持图生视频的模型提供一张参考图。'
            uploadLabel='上传参考图'
            urlTriggerLabel='或输入图片链接'
            urlInputLabel='参考图片链接'
            removeLabel='移除参考图'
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
            title='结束帧'
            hint='指定视频结束时的画面。'
            uploadLabel='上传结束帧'
            urlTriggerLabel='或输入结束帧链接'
            urlInputLabel='结束帧链接'
            removeLabel='移除结束帧'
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
            title='蒙版'
            hint='仅编辑模型支持蒙版输入。'
            uploadLabel='上传蒙版'
            urlTriggerLabel='或输入蒙版链接'
            urlInputLabel='蒙版链接'
            removeLabel='移除蒙版'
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
            <summary className='cursor-pointer text-sm font-medium'>高级参数</summary>
            <p className='mt-2 text-xs text-muted-foreground'>参数将按当前模型协议转发，具体支持项由上游模型校验。</p>
            <label className='mt-3 grid gap-1.5 text-sm' htmlFor={`${kind}-custom-params`}>
              自定义参数（JSON）
              <Textarea
                id={`${kind}-custom-params`}
                rows={4}
                value={draft.customJson}
                disabled={generation.isPending}
                placeholder='{"negative_prompt":"模糊"}'
                onChange={(event) =>
                  setDraft((current) => ({ ...current, customJson: event.target.value }))
                }
              />
            </label>
            {customResult.error && <p role='alert' className='text-destructive text-xs'>{customResult.error}</p>}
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
          <span className='text-muted-foreground'>填入示例</span>
          {examples[kind].map(([name, text]) => (
            <Button
              key={name}
              type='button'
              size='sm'
              variant='outline'
              disabled={generation.isPending}
              onClick={() => updatePrompt(text)}
            >
              {name}
            </Button>
          ))}
        </div>
        {readOnly ? (
          <Link
            className='bg-primary text-primary-foreground mt-3 rounded-lg px-4 py-2 text-center font-medium'
            to='/sign-in'
            search={{ redirect: '/studio' }}
          >
            登录后生成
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
              尚无{kind === 'image' ? '图像' : '视频'}作品
            </p>
            <p className='text-muted-foreground'>
              生成完成后，可在这里预览并下载。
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
