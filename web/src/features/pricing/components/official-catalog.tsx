import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MODEL_GRID_CLASS } from '../constants'
import globalPrices from '../official/global.json'
import mediaPrices from '../official/media.json'
import textPrices from '../official/text.json'
import { SearchBar } from './search-bar'

const prices = new Map(
  [...globalPrices, ...mediaPrices, ...textPrices].map((entry) => [
    entry.id,
    entry,
  ])
)

export function OfficialReferencePrice({ modelName }: { modelName?: string }) {
  const { t } = useTranslation()
  const entry = prices.get(modelName ?? '')
  if (!entry) return null

  return (
    <details className='text-muted-foreground min-w-0 text-xs'>
      <summary className='cursor-pointer'>
        {t('Official reference prices')}
      </summary>
      <div className='mt-2 space-y-2 border-t pt-2'>
        <p>
          {entry.vendor} · {entry.market}
        </p>
        <dl className='space-y-1'>
          {entry.rates.map((rate) => (
            <div
              key={`${rate.label}/${rate.unit}`}
              className='flex flex-wrap justify-between gap-x-2'
            >
              <dt>{rate.label}</dt>
              <dd className='text-foreground tabular-nums'>
                {entry.currency} {rate.price}
                {rate.unit.replace(/^(元\/|每)/, '/')}
              </dd>
            </div>
          ))}
        </dl>
        <p>
          {t('Verified on')}{' '}
          <time dateTime={entry.checkedAt}>{entry.checkedAt}</time>
        </p>
        {entry.sources
          .filter((url) => /^https?:\/\//i.test(url))
          .map((url) => (
            <a
              key={url}
              href={url}
              target='_blank'
              rel='noopener noreferrer'
              className='block break-all underline'
            >
              {url}
            </a>
          ))}
      </div>
    </details>
  )
}

const catalog = [...prices.values()]
const vendors = [...new Set(catalog.map((entry) => entry.vendor))]
export const officialCount = catalog.length

export function OfficialCatalog() {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [vendor, setVendor] = useState('')
  const filtered = catalog.filter(
    (entry) =>
      (!vendor || entry.vendor === vendor) &&
      [entry.id, entry.vendor, entry.modality, entry.market].some((value) =>
        value.toLowerCase().includes(search.trim().toLowerCase())
      )
  )
  return (
    <section className='mx-auto max-w-7xl space-y-4'>
      <div className='flex flex-wrap items-center gap-2'>
        <SearchBar
          className='min-w-44 flex-1'
          value={search}
          onChange={setSearch}
          onClear={() => setSearch('')}
        />
        <select
          className='bg-background h-10 rounded-lg border px-2 text-sm'
          aria-label={t('Provider')}
          value={vendor}
          onChange={(e) => setVendor(e.target.value)}
        >
          <option value=''>{t('All providers')}</option>
          {vendors.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <span role='status' className='text-muted-foreground text-sm'>
          {filtered.length} / {officialCount}
        </span>
      </div>
      {!filtered.length && <p>{t('No matching models')}</p>}
      <div className={MODEL_GRID_CLASS}>
        {filtered.map((entry) => (
          <article
            key={entry.id}
            className='bg-card min-w-0 space-y-3 rounded-xl border p-4'
          >
            <p className='text-muted-foreground text-xs'>
              {entry.vendor} · {t(entry.modality)}
            </p>
            <h2 className='font-semibold break-words'>{entry.id}</h2>
            <p className='text-muted-foreground text-sm'>{entry.market}</p>
            <OfficialReferencePrice modelName={entry.id} />
          </article>
        ))}
      </div>
    </section>
  )
}
