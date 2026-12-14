import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatPct } from './format'
import { useCountUp } from './useCountUp'

const pct1 = (n: number) => formatPct(n, 1)

function setReducedMotion(reduced: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduced && query.includes('reduce'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia
}

describe('useCountUp', () => {
  const original = window.matchMedia
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    })
  })
  afterEach(() => {
    vi.useRealTimers()
    window.matchMedia = original
  })

  it('shows the final value at once under reduced motion', () => {
    setReducedMotion(true)
    const { result } = renderHook(() => useCountUp(0.692, { format: pct1, animate: true }))
    expect(result.current).toBe('69.2%')
  })

  it('shows the final value at once when not animating (a stored result)', () => {
    setReducedMotion(false)
    const { result } = renderHook(() => useCountUp(0.692, { format: pct1, animate: false }))
    expect(result.current).toBe('69.2%')
  })

  it('counts up from 0 and ends exactly on the target', () => {
    setReducedMotion(false)
    const { result } = renderHook(() =>
      useCountUp(0.692, { format: pct1, animate: true, durationMs: 700 }),
    )
    expect(result.current).toBe('0.0%')
    act(() => {
      vi.advanceTimersByTime(300)
    })
    const mid = parseFloat(result.current)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(69.2)
    act(() => {
      vi.advanceTimersByTime(800)
    })
    expect(result.current).toBe(formatPct(0.692, 1))
  })

  it('does not restart on a re-render with the same target', () => {
    setReducedMotion(false)
    const { result, rerender } = renderHook(
      ({ target }) => useCountUp(target, { format: pct1, animate: true, durationMs: 700 }),
      { initialProps: { target: 0.692 } },
    )
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(result.current).toBe('69.2%')
    rerender({ target: 0.692 })
    expect(result.current).toBe('69.2%')
    act(() => {
      vi.advanceTimersByTime(50)
    })
    expect(result.current).toBe('69.2%')
  })

  it('counts again from 0 when the target changes', () => {
    setReducedMotion(false)
    const { result, rerender } = renderHook(
      ({ target }) => useCountUp(target, { format: pct1, animate: true, durationMs: 700 }),
      { initialProps: { target: 0.692 } },
    )
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    rerender({ target: 0.5 })
    expect(result.current).toBe('0.0%')
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(result.current).toBe('50.0%')
  })
})
