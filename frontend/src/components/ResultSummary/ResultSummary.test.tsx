import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AttemptResult } from '../../api/types'
import { formatPct } from '../../lib/format'
import { pts } from '../../lib/stats'
import { attemptFixture } from '../../test/fixture'
import type { ResultSummaryProps } from './ResultSummary'
import { ResultSummary } from './ResultSummary'

function summary(props: Partial<ResultSummaryProps> & { result?: AttemptResult } = {}) {
  return (
    <ResultSummary
      result={attemptFixture('bet')}
      onNext={() => {}}
      onWhy={() => {}}
      whyExpanded={false}
      animate={false}
      detailsId="details"
      shortcutsOn
      {...props}
    />
  )
}

const gauges = () => Array.from(document.querySelectorAll<HTMLElement>('[data-gauge]'))

describe('ResultSummary', () => {
  it('the verdict and one line of facts, with no middle dot', () => {
    render(summary())
    const region = screen.getByRole('region', { name: 'Result' })
    expect(region).toHaveAttribute('data-verdict', 'best')
    expect(within(region).getByText('Best')).toHaveAttribute('data-verdict', 'best')
    expect(region).toHaveTextContent('Bet 33%, the top play')
    expect(region.textContent).not.toContain('·')
    // Villain and the run-out are on the Hand tab, not here
    expect(screen.queryByText('LAG')).toBeNull()
    expect(screen.queryByText(/Hero wins/)).toBeNull()
  })

  it('colour-codes each verdict', () => {
    render(summary({ result: attemptFixture('fold') }))
    expect(screen.getByText('Mistake')).toHaveAttribute('data-verdict', 'mistake')
    expect(screen.getByRole('region', { name: 'Result' })).toHaveTextContent(
      'Fold, 2.26 bb behind Call',
    )
  })

  it('an equity gauge row: the estimate, the actual, the gap and a neutral score tag', () => {
    const result = attemptFixture('bet')
    const { grade } = result
    render(summary({ result }))
    const [equity] = gauges()
    expect(equity).toHaveAttribute('data-gauge', 'equity')
    expect(within(equity!).getByText('Equity')).toBeInTheDocument()
    // every number is the API's, formatted on its own, and complete for screen readers
    expect(
      within(equity!).getByText(
        `Your estimate ${formatPct(grade.equity_guess)}, actual ${formatPct(grade.equity, 1)}, off by ${pts(grade.equity_error)}`,
      ),
    ).toBeInTheDocument()
    expect(
      within(equity!).getByText('Your estimate 45%, actual 46.4%, off by 1.4 pts'),
    ).toBeTruthy()
    // the marks sit at the estimate and the actual, the gap spans them
    const mark = (name: string) => equity!.querySelector<HTMLElement>(`[data-mark="${name}"]`)!
    expect(mark('estimate').style.getPropertyValue('--at')).toBe('45%')
    expect(mark('actual').style.getPropertyValue('--at')).toBe('46.38375%')
    expect(mark('gap').style.getPropertyValue('--from')).toBe('45%')
    expect(mark('gap').style.getPropertyValue('--to')).toBe('46.38375%')
    const tag = within(equity!).getByText('great')
    expect(tag).toHaveAttribute('data-tone', 'neutral')
    expect(tag).toHaveAttribute('title', 'How close your equity estimate was')
  })

  it('a range-read row only when the range read was asked', () => {
    const result = attemptFixture('bet')
    const { rerender } = render(summary({ result }))
    expect(gauges().map((g) => g.dataset.gauge)).toEqual(['equity', 'range-read'])
    const read = gauges()[1]!
    expect(within(read).getByText('Range read')).toBeInTheDocument()
    expect(within(read).getByText('great')).toHaveAttribute(
      'title',
      'How close your range read was',
    )
    const noRead: AttemptResult = {
      ...result,
      grade: { ...result.grade, range_read_guess: null, range_read_score: null },
    }
    rerender(summary({ result: noRead }))
    expect(gauges().map((g) => g.dataset.gauge)).toEqual(['equity'])
  })

  it('an off estimate is a neutral tag too, not a verdict colour', () => {
    const base = attemptFixture('bet')
    render(summary({ result: { ...base, grade: { ...base.grade, equity_score: 'off' } } }))
    expect(screen.getByText('off')).toHaveAttribute('data-tone', 'neutral')
  })

  it('the intent flag as one line, only when there is one', () => {
    const result = attemptFixture('fold')
    const { rerender } = render(
      summary({ result: { ...result, grade: { ...result.grade, intent_flag: null } } }),
    )
    expect(document.querySelector('[data-intent-flag]')).toBeNull()
    const flag = 'You labelled this a bluff, but it is not.'
    rerender(summary({ result: { ...result, grade: { ...result.grade, intent_flag: flag } } }))
    const line = screen.getByText(flag)
    expect(line.tagName).toBe('P')
    expect(line).toHaveAttribute('data-intent-flag')
  })

  it('the judged note is the API note', () => {
    const result = attemptFixture('fold')
    render(summary({ result }))
    expect(screen.getByText(result.judged_on_range_note)).toBeVisible()
    expect(result.judged_on_range_note).toBe('Graded against Villain’s range.')
  })

  it('Why is a toggle for the details: aria-expanded, aria-controls, onWhy', async () => {
    const user = userEvent.setup()
    const onWhy = vi.fn()
    const { rerender } = render(summary({ onWhy }))
    const why = screen.getByRole('button', { name: /^Why/ })
    expect(why).toHaveAttribute('aria-expanded', 'false')
    expect(why).toHaveAttribute('aria-controls', 'details')
    expect(why).toHaveAttribute('aria-keyshortcuts', 'W')
    await user.click(why)
    expect(onWhy).toHaveBeenCalledTimes(1)
    rerender(summary({ onWhy, whyExpanded: true }))
    expect(screen.getByRole('button', { name: /^Why/ })).toHaveAttribute('aria-expanded', 'true')
  })

  it('Next calls onNext, shows N, is the primary focus, and does nothing while loading', async () => {
    const user = userEvent.setup()
    const onNext = vi.fn()
    const { rerender } = render(summary({ onNext }))
    const next = screen.getByRole('button', { name: /Next puzzle/ })
    expect(next).toHaveAttribute('aria-keyshortcuts', 'N')
    expect(next).toHaveAttribute('data-primary-focus')
    expect(next.querySelector('kbd')).toHaveTextContent('N')
    await user.click(next)
    expect(onNext).toHaveBeenCalledTimes(1)
    rerender(summary({ onNext, loading: true }))
    await user.click(screen.getByRole('button', { name: /Dealing/ }))
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('no key hints with shortcuts off', () => {
    render(summary({ shortcutsOn: false }))
    for (const name of [/Next puzzle/, /^Why/]) {
      const button = screen.getByRole('button', { name })
      expect(button).not.toHaveAttribute('aria-keyshortcuts')
      expect(button.querySelector('kbd')).toBeNull()
    }
  })

  it('a fresh result animates once: markers on the panel, the verdict and the gaps, each cleared when its animation ends', () => {
    render(summary({ animate: true }))
    const region = screen.getByRole('region', { name: 'Result' })
    const verdict = within(region).getByText('Best')
    const gap = region.querySelector<HTMLElement>('[data-mark="gap"]')!
    expect(region).toHaveAttribute('data-enter')
    expect(verdict).toHaveAttribute('data-enter')
    expect(gap).toHaveAttribute('data-draw')
    // an animation of a child bubbles up: it must not clear the panel's marker
    fireEvent.animationEnd(verdict)
    expect(verdict).not.toHaveAttribute('data-enter')
    expect(region).toHaveAttribute('data-enter')
    fireEvent.animationEnd(region)
    expect(region).not.toHaveAttribute('data-enter')
    // a hidden page cancels the animation instead of ending it
    act(() => gap.dispatchEvent(new Event('animationcancel')))
    expect(region.querySelector('[data-mark="gap"]')).not.toHaveAttribute('data-draw')
  })

  it('a stored result does not animate: no markers at all', () => {
    render(summary({ animate: false }))
    const region = screen.getByRole('region', { name: 'Result' })
    expect(region.querySelectorAll('[data-enter], [data-draw]')).toHaveLength(0)
    expect(region).not.toHaveAttribute('data-enter')
  })
})
