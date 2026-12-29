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
import type { PricingModel } from '../types'
import { evaluateBillingExpression } from './billing-expression/runtime'
import {
  formatTaskUsageUnitPrice,
  isTaskUsagePricingModel,
  type CardExamplePrice,
  type DynamicPriceOptions,
} from './dynamic-price'
import { getDisplayGroupRatio } from './model-helpers'
import { withPluginPricing } from './plugin-pricing'
import { getTaskEnumFields, getTaskNumberFields } from './task-expr'
import { taskEnumLabel, taskUsageUnitLabel } from './task-price-display'

const EXAMPLE_SECONDS = 5

type ExampleRequest = {
  label: string
  facts: Record<string, string | number | boolean>
}

type TranslateCount = (key: string, options?: { count: number }) => string

/**
 * Typical requests of a model whose plugin declares no examples: one image or
 * a five second video without reference media, at the lowest and the highest
 * option. Token and credit quantities depend on the vendor and are not guessed.
 */
function typicalRequests(
  model: PricingModel,
  language: string,
  t: TranslateCount
): ExampleRequest[] {
  const schema = model.billing_usage_schema
  const numberFields = getTaskNumberFields(schema)
  const output = numberFields.find(([field]) => !field.startsWith('input_'))
  if (!schema || !output) return []
  const [outputField, outputDefinition] = output
  if (outputDefinition.unit !== 'second' && outputDefinition.unit !== 'count') {
    return []
  }

  const isSeconds = outputDefinition.unit === 'second'
  const quantity = isSeconds ? EXAMPLE_SECONDS : 1
  const quantityLabel = isSeconds
    ? t('{{count}} s', { count: quantity })
    : `${quantity} ${taskUsageUnitLabel(outputDefinition, language, t('unit'))}`
  const enumFields = getTaskEnumFields(schema)
  const varied =
    enumFields.find(([field]) => field === 'resolution') ?? enumFields[0]
  const options = varied?.[1].enum ?? []
  const picks = options.length > 1 ? [options[0], options.at(-1)] : [undefined]

  return picks.map((pick) => {
    const facts: ExampleRequest['facts'] = {}
    const labels = [quantityLabel]
    for (const [field, definition] of Object.entries(schema)) {
      if (definition.type === 'boolean') facts[field] = false
      if (definition.type === 'number') facts[field] = 0
    }
    facts[outputField] = quantity
    for (const [field, definition] of enumFields) {
      const value =
        field === varied?.[0] && pick ? pick : (definition.enum?.[0] ?? '')
      facts[field] = value
      labels.push(taskEnumLabel(definition, value, language))
    }
    return { label: labels.join(' · '), facts }
  })
}

/**
 * Prices of a few concrete requests, for models whose unit prices do not tell
 * a reader what one image or video costs. Uses the billing expression itself,
 * so expressions the price table cannot expand still get examples.
 */
export function getTaskPriceExamples(
  model: PricingModel,
  options: DynamicPriceOptions,
  language: string,
  t: TranslateCount
): CardExamplePrice[] {
  if (model.billing_plugin_variants?.length) {
    const variant = model.billing_plugin_variants.find(
      (provider) => provider.billing_expr
    )
    if (!variant) return []
    const provider = withPluginPricing(model, variant)
    return getTaskPriceExamples(
      provider,
      options.useProviderGroups
        ? { ...options, groupRatioMultiplier: getDisplayGroupRatio(provider) }
        : options,
      language,
      t
    )
  }
  if (!isTaskUsagePricingModel(model)) return []

  const declared = model.billing_usage_examples ?? []
  const requests = declared.length
    ? declared.slice(0, 2)
    : typicalRequests(model, language, t)
  return requests.flatMap((request) => {
    const result = evaluateBillingExpression(model.billing_expr ?? '', {
      usage: request.facts,
      now: options.now,
    })
    if (result.status !== 'success') return []
    return [
      {
        label: request.label,
        total: result.cost,
        formatted: formatTaskUsageUnitPrice(result.cost, {
          ...options,
          showCurrencySymbol: true,
        }),
      },
    ]
  })
}
