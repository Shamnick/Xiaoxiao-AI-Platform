import { FileAudio, X } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { toIntlLocale } from '@/i18n/languages'
import { formatBytes, formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import type { AudioTask, MediaModel, MediaParameter } from '../api'
import { useDraftStore, type Draft } from '../draft-store'
import { useSubmitLock } from '../hooks/use-submit-lock'
import {
  buildParameterPayload,
  keepValidParams,
  parameterValue,
} from '../params'
import { useWorkStore } from '../work-store'
import { ChoiceGroup } from './choice-group'
import { SubmitBar } from './creation-panel'
import { ModelPicker } from './model-picker'
import { ParameterField } from './parameter-field'

const MAX_TEXT = 10_000
const MAX_AUDIO_MB = 25
// The formats whose length the gateway can read to charge for them.
const AUDIO_FILE = /\.(mp3|wav|flac|m4a|mp4|ogg|oga|opus|aiff?|webm|aac)$/i
const AUDIO_ACCEPT =
  '.mp3,.wav,.flac,.m4a,.mp4,.ogg,.oga,.opus,.aif,.aiff,.webm,.aac'
const AUDIO_RATIO = 1.6

function AudioFileField(props: {
  file: File | null
  onChange: (file: File | null) => void
}) {
  const { t, i18n } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)

  function accept(file: File | undefined) {
    if (!file) return
    if (!AUDIO_FILE.test(file.name)) {
      setError(t('Unsupported audio format: {{name}}.', { name: file.name }))
      return
    }
    if (file.size === 0 || file.size > MAX_AUDIO_MB * 1024 * 1024) {
      setError(
        t('Audio files must be smaller than {{size}} MB.', {
          size: MAX_AUDIO_MB,
        })
      )
      return
    }
    setError('')
    props.onChange(file)
  }

  return (
    <div className='grid gap-2'>
      <label htmlFor='audio-file' className='text-sm font-medium'>
        {t('Audio file')}
      </label>
      <div
        className={cn(
          'bg-muted/20 grid justify-items-center gap-2 rounded-xl border border-dashed p-5 text-center',
          dragging && 'border-primary bg-primary/5'
        )}
        onDragOver={(event: DragEvent) => event.preventDefault()}
        onDragEnter={() => setDragging(true)}
        onDragLeave={() => setDragging(false)}
        onDrop={(event: DragEvent) => {
          event.preventDefault()
          setDragging(false)
          accept(event.dataTransfer.files[0])
        }}
      >
        <input
          ref={input}
          id='audio-file'
          type='file'
          accept={AUDIO_ACCEPT}
          className='sr-only'
          onChange={(event) => {
            accept(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        <FileAudio aria-hidden='true' className='text-muted-foreground' />
        {props.file ? (
          <p className='flex max-w-full items-center gap-1 text-sm'>
            <span className='truncate'>{props.file.name}</span>
            <span className='text-muted-foreground shrink-0'>
              {formatBytes(
                props.file.size,
                toIntlLocale(i18n?.resolvedLanguage || i18n?.language)
              )}
            </span>
            <Button
              type='button'
              variant='ghost'
              size='icon-xs'
              aria-label={t('Remove audio file')}
              onClick={() => props.onChange(null)}
            >
              <X aria-hidden='true' />
            </Button>
          </p>
        ) : (
          <p className='text-muted-foreground text-xs'>
            {t('MP3, WAV, M4A, FLAC, OGG or WebM, up to {{size}} MB', {
              size: MAX_AUDIO_MB,
            })}
          </p>
        )}
        <Button
          type='button'
          size='sm'
          variant='outline'
          onClick={() => input.current?.click()}
        >
          {props.file ? t('Replace file') : t('Upload audio')}
        </Button>
      </div>
      {error && (
        <p role='alert' className='text-destructive text-xs'>
          {error}
        </p>
      )}
    </div>
  )
}

export function VoicePanel(props: {
  models: MediaModel[]
  userId?: number
  onStarted?: () => void
}) {
  const { t, i18n } = useTranslation()
  const readOnly = props.userId === undefined
  const locale = toIntlLocale(i18n?.resolvedLanguage || i18n?.language)
  const draft = useDraftStore((state) => state.drafts.audio)
  const changeDraft = useDraftStore((state) => state.change)
  const task = useDraftStore((state) => state.audioTask)
  const setTask = useDraftStore((state) => state.setAudioTask)
  const start = useWorkStore((state) => state.start)
  const lock = useSubmitLock()
  const change = (next: Partial<Draft>) => changeDraft('audio', next)

  const models = props.models.filter(
    (model) => (model.task ?? 'speech') === task
  )
  const model = models.find((item) => item.name === draft.model) ?? models[0]
  const fields = (model?.parameters ?? []).map((field): MediaParameter => {
    if (field.name !== 'language' || field.labels) return field
    const names = new Intl.DisplayNames(locale, { type: 'language' })
    return {
      ...field,
      labels: Object.fromEntries(
        (field.values ?? []).map((code) => [code, names.of(code) ?? code])
      ),
    }
  })
  const parameters = buildParameterPayload(fields, draft.params, t)
  const speaks = task === 'speech'
  const text = draft.prompt.trim()
  const length = [...draft.prompt].length
  const ready = Boolean(
    !readOnly &&
    model &&
    Object.keys(parameters.errors).length === 0 &&
    (speaks
      ? text && length <= MAX_TEXT && parameters.values.voice
      : draft.audioFile)
  )

  function submit() {
    if (!ready || !model || props.userId === undefined) return
    start({
      userId: props.userId,
      medium: 'audio',
      task,
      model: model.name,
      prompt: speaks ? text : (draft.audioFile?.name ?? ''),
      params: Object.fromEntries(
        fields.flatMap((field) => {
          const value = parameterValue(field, draft.params)
          return value ? [[field.name, value]] : []
        })
      ),
      ratio: AUDIO_RATIO,
      payload: {
        model: model.name,
        ...(speaks ? { input: text } : {}),
        ...parameters.values,
      },
      perRequest: 1,
      requests: 1,
      file: speaks ? undefined : (draft.audioFile ?? undefined),
    })
    props.onStarted?.()
  }

  return (
    <form
      aria-label={t('Voice')}
      className='grid min-w-0 content-start gap-5'
      onSubmit={(event) => {
        event.preventDefault()
        void lock.run(submit)
      }}
    >
      <ChoiceGroup
        label={t('Voice task')}
        value={task}
        choices={[
          { value: 'speech', label: t('Text to speech') },
          { value: 'transcription', label: t('Speech to text') },
        ]}
        onChange={(value) => setTask(value as AudioTask)}
      />
      <div className='grid gap-2'>
        <label htmlFor='audio-model' className='text-sm font-medium'>
          {t('Model')}
        </label>
        <ModelPicker
          id='audio-model'
          medium='audio'
          models={models}
          value={model}
          disabled={readOnly || models.length === 0}
          placeholder={
            readOnly ? t('Sign in to select a model') : t('No models available')
          }
          onChange={(next) =>
            change({
              model: next.name,
              params: keepValidParams(next.parameters, draft.params, t),
            })
          }
        />
      </div>
      {speaks ? (
        <div className='grid gap-2'>
          <div className='flex items-baseline justify-between text-sm'>
            <label htmlFor='audio-prompt' className='font-medium'>
              {t('Text to read')}
            </label>
            <span
              className={cn(
                'text-muted-foreground text-xs tabular-nums',
                length > MAX_TEXT && 'text-destructive'
              )}
            >
              {formatNumber(length, locale)} / {formatNumber(MAX_TEXT, locale)}
            </span>
          </div>
          <Textarea
            id='audio-prompt'
            rows={6}
            className='max-h-72'
            aria-invalid={length > MAX_TEXT || undefined}
            placeholder={t('Enter the text to turn into speech')}
            value={draft.prompt}
            onChange={(event) => change({ prompt: event.target.value })}
          />
        </div>
      ) : (
        <AudioFileField
          file={draft.audioFile}
          onChange={(audioFile) => change({ audioFile })}
        />
      )}
      {fields.map((field) => (
        <ParameterField
          key={`${model?.name}-${field.name}`}
          idPrefix='audio'
          field={field}
          value={parameterValue(field, draft.params)}
          error={parameters.errors[field.name]}
          onChange={(value) =>
            change({ params: { ...draft.params, [field.name]: value } })
          }
        />
      ))}
      <SubmitBar
        readOnly={readOnly}
        ready={ready}
        busy={lock.locked}
        label={speaks ? t('Generate speech') : t('Transcribe')}
        error=''
      />
    </form>
  )
}
