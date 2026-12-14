import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('seenThisLoad', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('is false on the first call for a key and true after', async () => {
    const { seenThisLoad } = await import('./onceFlag')
    expect(seenThisLoad('a')).toBe(false)
    expect(seenThisLoad('a')).toBe(true)
    expect(seenThisLoad('a')).toBe(true)
  })

  it('keeps each key apart', async () => {
    const { seenThisLoad } = await import('./onceFlag')
    expect(seenThisLoad('a')).toBe(false)
    expect(seenThisLoad('b')).toBe(false)
    expect(seenThisLoad('b')).toBe(true)
  })

  it('a module reset restores the first-call answer', async () => {
    const first = await import('./onceFlag')
    expect(first.seenThisLoad('a')).toBe(false)
    vi.resetModules()
    const second = await import('./onceFlag')
    expect(second.seenThisLoad('a')).toBe(false)
  })
})
