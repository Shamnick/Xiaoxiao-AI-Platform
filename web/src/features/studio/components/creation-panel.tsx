import { Link } from '@tanstack/react-router'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Textarea } from '@/components/ui/textarea'
import { getServerErrorMessage } from '@/lib/server-error-message'

import { generationPayload, type MediaModel } from '../api'
import { useDraftStore, type Draft } from '../draft-store'
import { useSubmitLock } from '../hooks/use-submit-lock'
import { modeFields, modeSlots, studioModes, type ModeSlots } from '../modes'
import {
  buildParameterPayload,
  expectedRatio,
  keepValidParams,
  parameterValue,
  validateCustomParamsJson,
} from '../params'
import { useWorkStore } from '../work-store'
import { ChoiceGroup } from './choice-group'
import { ModePicker } from './mode-picker'
import { ModelPicker } from './model-picker'
import { ParameterField } from './parameter-field'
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
} as const

const SECONDARY_PARAMETERS = new Set([
  'seed',
  'watermark',
  'response_format',
  'negative_prompt',
  'prompt_extend',
  'background',
  'output_format',
])
const REQUEST_COUNTS = ['1', '2', '3', '4']

function useMissingReference() {
  const { t } = useTranslation()
  return (slots: ModeSlots, draft: Draft): string | undefined => {
    if (slots.firstFrame && !draft.firstFrame) return t('Add the first frame.')
    if (slots.lastFrame && !draft.lastFrame) return t('Add the last frame.')
    if (slots.video && !draft.refVideo) return t('Add a reference video.')
    if (draft.refImages.length < slots.minImages) {
      return t('Add at least {{count}} reference images.', {
        count: slots.minImages,
      })
    }
    return undefined
  }
}

export function CreationPanel(props: {
  medium: 'image' | 'video'
  models: MediaModel[]
  userId?: number
  onStarted?: () => void
}) {
  const { t } = useTranslation()
  const { medium, models } = props
  const readOnly = props.userId === undefined
  const draft = useDraftStore((state) => state.drafts[medium])
  const changeDraft = useDraftStore((state) => state.change)
  const start = useWorkStore((state) => state.start)
  const change = (next: Partial<Draft>) => changeDraft(medium, next)
  const lock = useSubmitLock()
  const [error, setError] = useState('')
  const missingReference = useMissingReference()

  const model = models.find((item) => item.name === draft.model) ?? models[0]
  const modes = model ? studioModes(model, medium) : []
  const mode = modes.find((item) => item.name === draft.mode) ?? modes[0]
  const slots = modeSlots(mode)
  const fields = model ? modeFields(model, mode) : []
  const parameters = buildParameterPayload(fields, draft.params, t)
  const custom = validateCustomParamsJson(
    model?.allow_custom_params ? draft.customJson : '',
    t
  )
  const missing = missingReference(slots, draft)
  const countsItself = fields.some((field) => field.name === 'n')
  const ready = Boolean(
    !readOnly &&
    model &&
    draft.prompt.trim() &&
    !missing &&
    !custom.error &&
    Object.keys(parameters.errors).length === 0
  )
  const maxImageMb = model?.upload ? 30 : (model?.reference?.max_image_mb ?? 15)
  const maxVideoMb = model?.upload ? 100 : (model?.reference?.max_video_mb ?? 25)

  async function submit() {
    if (!ready || !model || !mode || props.userId === undefined) return
    setError('')
    const values = { ...parameters.values, ...custom.value }
    try {
      const payload = await generationPayload(
        model,
        { model: model.name, prompt: draft.prompt.trim(), ...values },
        {
          firstFrame: slots.firstFrame ? draft.firstFrame : null,
          lastFrame: slots.lastFrame ? draft.lastFrame : null,
          images: slots.images > 0 ? draft.refImages.slice(0, slots.images) : [],
          video: slots.video ? draft.refVideo : null,
          mask:
            mode.name === 'reference_images' && model.reference?.mask
              ? draft.mask
              : null,
        },
        medium,
        mode.name === 'edit_video'
      )
      start({
        userId: props.userId,
        medium,
        model: model.name,
        prompt: draft.prompt.trim(),
        mode: mode.name,
        params: Object.fromEntries(
          fields.flatMap((field) => {
            const value = parameterValue(field, draft.params)
            return value ? [[field.name, value]] : []
          })
        ),
        ratio: expectedRatio(values, medium === 'image' ? 1 : 16 / 9),
        payload,
        perRequest: typeof values.n === 'number' ? values.n : 1,
        requests: countsItself ? 1 : draft.count,
      })
      props.onStarted?.()
    } catch (cause) {
      setError(getServerErrorMessage(cause))
    }
  }

  const renderField = (field: (typeof fields)[number]) => (
    <ParameterField
      key={`${model?.name}-${field.name}`}
      idPrefix={medium}
      field={field}
      value={parameterValue(field, draft.params)}
      error={parameters.errors[field.name]}
      onChange={(value) =>
        change({ params: { ...draft.params, [field.name]: value } })
      }
    />
  )
  const main = fields.filter((field) => !SECONDARY_PARAMETERS.has(field.name))
  const secondary = fields.filter((field) =>
    SECONDARY_PARAMETERS.has(field.name)
  )

  return (
    <form
      aria-label={medium === 'image' ? t('Image') : t('Video')}
      className='grid min-w-0 content-start gap-5'
      onSubmit={(event) => {
        event.preventDefault()
        void lock.run(submit)
      }}
    >
      <div className='grid gap-2'>
        <label htmlFor={`${medium}-model`} className='text-sm font-medium'>
          {t('Model')}
        </label>
        <ModelPicker
          id={`${medium}-model`}
          medium={medium}
          models={models}
          value={model}
          disabled={readOnly || models.length === 0}
          placeholder={
            readOnly ? t('Sign in to select a model') : t('No models available')
          }
          onChange={(next) => {
            const nextModes = studioModes(next, medium)
            const nextMode =
              nextModes.find((item) => item.name === draft.mode) ?? nextModes[0]
            change({
              model: next.name,
              mode: nextMode.name,
              customJson: '',
              params: keepValidParams(
                modeFields(next, nextMode),
                draft.params,
                t
              ),
            })
          }}
        />
      </div>
      {mode && (
        <ModePicker
          medium={medium}
          modes={modes}
          value={mode.name}
          onChange={(name) => change({ mode: name })}
        />
      )}
      {slots.firstFrame && (
        <div
          className={slots.lastFrame ? 'grid gap-3 sm:grid-cols-2' : 'grid'}
        >
          <SingleImageSlot
            idPrefix={medium}
            fieldKey='first-frame'
            title={t('First frame')}
            hint={t('Sets the picture the video starts from.')}
            uploadLabel={t('Upload first frame')}
            urlTriggerLabel={t('Or enter an image link')}
            urlInputLabel={t('Image link')}
            removeLabel={t('Remove first frame')}
            maxImageMb={maxImageMb}
            item={draft.firstFrame}
            onChange={(item) => change({ firstFrame: item })}
          />
          {slots.lastFrame && (
            <SingleImageSlot
              idPrefix={medium}
              fieldKey='last-frame'
              title={t('Last frame')}
              hint={t('Sets the picture the video ends on.')}
              uploadLabel={t('Upload last frame')}
              urlTriggerLabel={t('Or enter an image link')}
              urlInputLabel={t('Image link')}
              removeLabel={t('Remove last frame')}
              maxImageMb={maxImageMb}
              item={draft.lastFrame}
              onChange={(item) => change({ lastFrame: item })}
            />
          )}
        </div>
      )}
      {slots.video && (
        <ReferenceVideoSlot
          idPrefix={medium}
          maxVideoMb={maxVideoMb}
          maxSeconds={mode?.max_video_seconds}
          acceptsWebm={!model?.upload}
          item={draft.refVideo}
          onChange={(item) => change({ refVideo: item })}
        />
      )}
      {slots.images > 0 && (
        <ReferenceImagesField
          idPrefix={medium}
          maxImages={slots.images}
          maxImageMb={maxImageMb}
          items={draft.refImages}
          onChange={(items) => change({ refImages: items })}
        />
      )}
      {model?.reference?.mask && slots.images > 0 && (
        <SingleImageSlot
          idPrefix={medium}
          fieldKey='mask'
          title={t('Mask')}
          hint={t('Only editing models accept a mask.')}
          uploadLabel={t('Upload mask')}
          urlTriggerLabel={t('Or enter an image link')}
          urlInputLabel={t('Image link')}
          removeLabel={t('Remove mask')}
          maxImageMb={maxImageMb}
          item={draft.mask}
          onChange={(item) => change({ mask: item })}
        />
      )}
      <div className='grid gap-2'>
        <label htmlFor={`${medium}-prompt`} className='text-sm font-medium'>
          {t('Generation prompt')}
        </label>
        <Textarea
          id={`${medium}-prompt`}
          rows={5}
          className='max-h-72'
          placeholder={
            medium === 'image'
              ? t('Describe the image you want to create')
              : t('Describe the scene and camera movement')
          }
          value={draft.prompt}
          onChange={(event) => change({ prompt: event.target.value })}
        />
        {!draft.prompt && (
          <div className='flex flex-wrap items-center gap-1.5 text-xs'>
            <span className='text-muted-foreground'>{t('Try an example')}</span>
            {EXAMPLES[medium].map((example) => (
              <Button
                key={example.nameKey}
                type='button'
                size='xs'
                variant='outline'
                onClick={() => change({ prompt: t(example.promptKey) })}
              >
                {t(example.nameKey)}
              </Button>
            ))}
          </div>
        )}
      </div>
      {main.map(renderField)}
      {model && !countsItself && (
        <div className='grid gap-2'>
          <span className='text-sm font-medium'>{t('Number of results')}</span>
          <ChoiceGroup
            label={t('Number of results')}
            value={String(draft.count)}
            choices={REQUEST_COUNTS.map((value) => ({ value, label: value }))}
            onChange={(value) => change({ count: Number(value) })}
          />
        </div>
      )}
      {(secondary.length > 0 || model?.allow_custom_params) && (
        <Collapsible>
          <CollapsibleTrigger
            type='button'
            className='text-muted-foreground hover:text-foreground focus-visible:ring-ring w-fit rounded text-sm outline-none focus-visible:ring-2'
          >
            {t('Advanced parameters')}
          </CollapsibleTrigger>
          <CollapsibleContent className='grid gap-5 pt-4'>
            {secondary.map(renderField)}
            {model?.allow_custom_params && (
              <div className='grid gap-1.5 text-sm'>
                <label
                  htmlFor={`${medium}-custom-params`}
                  className='font-medium'
                >
                  {t('Custom parameters (JSON)')}
                </label>
                <Textarea
                  id={`${medium}-custom-params`}
                  rows={3}
                  value={draft.customJson}
                  placeholder='{"negative_prompt":"blurry"}'
                  onChange={(event) =>
                    change({ customJson: event.target.value })
                  }
                />
                <p className='text-muted-foreground text-xs'>
                  {t(
                    'Parameters are forwarded as entered. The upstream model decides which ones it accepts.'
                  )}
                </p>
                {custom.error && (
                  <p role='alert' className='text-destructive text-xs'>
                    {custom.error}
                  </p>
                )}
              </div>
            )}
          </CollapsibleContent>
        </Collapsible>
      )}
      <SubmitBar
        readOnly={readOnly}
        ready={ready}
        busy={lock.locked}
        label={t('Generate')}
        hint={draft.prompt.trim() ? missing : undefined}
        error={error}
      />
    </form>
  )
}

export function SubmitBar(props: {
  readOnly: boolean
  ready: boolean
  busy: boolean
  label: string
  hint?: string
  error: string
}) {
  const { t } = useTranslation()
  if (props.readOnly) {
    return (
      <Button
        render={<Link to='/sign-in' search={{ redirect: '/studio' }} />}
        nativeButton={false}
        role='link'
        size='lg'
      >
        {t('Sign in to generate')}
      </Button>
    )
  }
  return (
    <div className='bg-card/95 sticky bottom-0 -mx-1 grid gap-2 px-1 py-3 backdrop-blur'>
      {props.error && (
        <p role='alert' className='text-destructive text-sm'>
          {props.error}
        </p>
      )}
      {props.hint && (
        <p className='text-muted-foreground text-xs'>{props.hint}</p>
      )}
      <Button type='submit' size='lg' disabled={!props.ready || props.busy}>
        <Sparkles aria-hidden='true' />
        {props.busy ? t('Starting…') : props.label}
      </Button>
    </div>
  )
}
