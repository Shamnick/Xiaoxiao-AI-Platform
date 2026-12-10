import { describe, expect, it } from 'vitest'

import { getPetPageMessages } from '../components/pet-page-messages'

describe('页面宠物提示', () => {
  it.each(['/', '/?aff=abc', '/keys-extra', '/chat/a/b', '/system-settings/missing'])('%s 保留默认台词', (path) => {
    expect(getPetPageMessages(path, 'crab')).toEqual([])
    expect(getPetPageMessages(path, 'robot')).toEqual([])
  })

  it.each([
    ['/pricing/model-x/?tab=price', '/pricing'],
    ['/system-settings/billing/payments', '/system-settings'],
    ['/oauth/plugin/example/callback', '/oauth'],
    ['/chat/123', '/playground'],
    ['/usage-logs/audit', '/usage-logs'],
  ])('%s 命中对应场景并区分角色', (path, base) => {
    for (const kind of ['crab', 'robot'] as const) {
      expect(getPetPageMessages(path, kind)).toHaveLength(1)
      expect(getPetPageMessages(path, kind)).toEqual(getPetPageMessages(base, kind))
    }
    expect(getPetPageMessages(path, 'crab')).not.toEqual(getPetPageMessages(path, 'robot'))
  })
})
