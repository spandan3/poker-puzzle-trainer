import { createRef } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { decisionFromAttempt } from '../../lib/decision'
import { attemptFixture, puzzleFixture } from '../../test/fixture'
import type { DecisionDetailsHandle } from './DecisionDetails'
import { DecisionDetails } from './DecisionDetails'

const decision = decisionFromAttempt(puzzleFixture('flop_unopened'), attemptFixture('bet'))

beforeEach(() => window.localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('DecisionDetails', () => {
  it('reveal(tab) selects and stores that tab and focuses it; reveal() focuses the selected one', () => {
    window.localStorage.setItem('ppt.resultTab.v2', 'options')
    const ref = createRef<DecisionDetailsHandle>()
    render(<DecisionDetails ref={ref} decision={decision} whyTab={<p>w</p>} handTab={<p>h</p>} />)
    expect(screen.getByRole('tab', { name: 'Options' })).toHaveAttribute('aria-selected', 'true')
    act(() => ref.current!.reveal('why'))
    const why = screen.getByRole('tab', { name: 'Why' })
    expect(why).toHaveAttribute('aria-selected', 'true')
    expect(why).toHaveFocus()
    expect(window.localStorage.getItem('ppt.resultTab.v2')).toBe('why')
    act(() => screen.getByRole('tab', { name: 'Maths' }).click())
    act(() => ref.current!.reveal())
    expect(screen.getByRole('tab', { name: 'Maths' })).toHaveFocus()
  })

  it('has no Range tab by default (the setting is off)', () => {
    render(<DecisionDetails decision={decision} whyTab={<p>w</p>} handTab={<p>h</p>} />)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Why',
      'Options',
      'Maths',
      'Hand',
    ])
    expect(screen.queryByRole('tab', { name: 'Range' })).toBeNull()
  })

  it('with the setting off, the arrow keys, Home and End cycle the remaining tabs', async () => {
    const user = userEvent.setup()
    render(<DecisionDetails decision={decision} whyTab={<p>w</p>} handTab={<p>h</p>} />)
    screen.getByRole('tab', { name: 'Why' }).focus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Hand' })).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Maths' })).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Hand' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Why' })).toHaveAttribute('aria-selected', 'true')
    // roving focus: only the selected tab is in the tab order
    expect(screen.getByRole('tab', { name: 'Options' })).toHaveAttribute('tabindex', '-1')
  })

  it('falls back to the first tab when Range was stored but is switched off', () => {
    window.localStorage.setItem('ppt.resultTab.v2', 'range')
    render(<DecisionDetails decision={decision} whyTab={<p>the why</p>} />)
    expect(screen.getByRole('tab', { name: 'Why' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('the why')).toBeVisible()
  })

  it('brings the Range tab back, in place, when the setting turns on', () => {
    const view = render(<DecisionDetails decision={decision} handTab={<p>h</p>} />)
    expect(screen.queryByRole('tab', { name: 'Range' })).toBeNull()
    view.rerender(<DecisionDetails showRange decision={decision} handTab={<p>h</p>} />)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Options',
      'Maths',
      'Range',
      'Hand',
    ])
  })

  it('returns to Why when Range was selected and the setting turns off, with one tab stop', async () => {
    const user = userEvent.setup()
    const view = render(<DecisionDetails showRange decision={decision} whyTab={<p>the why</p>} />)
    await user.click(screen.getByRole('tab', { name: 'Range' }))
    expect(screen.getByRole('tab', { name: 'Range' })).toHaveAttribute('aria-selected', 'true')
    view.rerender(<DecisionDetails decision={decision} whyTab={<p>the why</p>} />)
    expect(screen.queryByRole('tab', { name: 'Range' })).toBeNull()
    expect(screen.getByRole('tab', { name: 'Why' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('the why')).toBeVisible()
    const stops = screen.getAllByRole('tab').filter((t) => t.getAttribute('tabindex') === '0')
    expect(stops).toHaveLength(1)
    expect(stops[0]).toBe(screen.getByRole('tab', { name: 'Why' }))
  })

  it('leaves the Options and Maths tabs the same with or without the Range setting', async () => {
    const user = userEvent.setup()
    const text = async (showRange: boolean, tab: string) => {
      const view = render(<DecisionDetails showRange={showRange} decision={decision} />)
      await user.click(screen.getByRole('tab', { name: tab }))
      const out = screen.getByRole('tabpanel').textContent
      view.unmount()
      return out
    }
    for (const tab of ['Options', 'Maths']) {
      const off = await text(false, tab)
      expect(off).toBeTruthy()
      expect(await text(true, tab)).toBe(off)
    }
  })

  it('has Options, Maths and Range tabs, Options selected, without a Hand tab', () => {
    render(<DecisionDetails showRange decision={decision} />)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Options',
      'Maths',
      'Range',
    ])
    expect(screen.getByRole('tab', { name: 'Options' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('table')).toBeVisible()
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Options')
  })

  it('has a hidden Details heading and a focusable selected panel', () => {
    render(<DecisionDetails showRange decision={decision} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Details' })).toBeInTheDocument()
    expect(screen.getByRole('tabpanel')).toHaveAttribute('tabindex', '0')
  })

  it('adds a Hand tab when given its content', async () => {
    const user = userEvent.setup()
    render(<DecisionDetails showRange decision={decision} handTab={<p>the hand</p>} />)
    expect(screen.getAllByRole('tab')).toHaveLength(4)
    await user.click(screen.getByRole('tab', { name: 'Hand' }))
    expect(screen.getByText('the hand')).toBeVisible()
  })

  it('puts Why first and selected when given, and still honours a stored tab', async () => {
    const user = userEvent.setup()
    const first = render(
      <DecisionDetails
        showRange
        decision={decision}
        whyTab={<p>the why</p>}
        handTab={<p>the hand</p>}
      />,
    )
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Why',
      'Options',
      'Maths',
      'Range',
      'Hand',
    ])
    expect(screen.getByRole('tab', { name: 'Why' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('the why')).toBeVisible()
    await user.click(screen.getByRole('tab', { name: 'Options' }))
    first.unmount()
    render(<DecisionDetails showRange decision={decision} whyTab={<p>the why</p>} />)
    expect(screen.getByRole('tab', { name: 'Options' })).toHaveAttribute('aria-selected', 'true')
  })

  it('cycles five tabs with the arrow keys', async () => {
    const user = userEvent.setup()
    render(<DecisionDetails showRange decision={decision} whyTab={<p>w</p>} handTab={<p>h</p>} />)
    screen.getByRole('tab', { name: 'Why' }).focus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Hand' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Why' })).toHaveFocus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Maths' })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: 'Why' })).toHaveFocus()
  })

  it('moves the selection with the arrow keys', async () => {
    const user = userEvent.setup()
    render(<DecisionDetails showRange decision={decision} />)
    screen.getByRole('tab', { name: 'Options' }).focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Maths' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Maths' })).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Range' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Options' })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Range' })).toHaveAttribute('aria-selected', 'true')
  })

  it('links each tab to its panel', () => {
    render(<DecisionDetails showRange decision={decision} />)
    const tab = screen.getByRole('tab', { name: 'Options' })
    expect(document.getElementById(tab.getAttribute('aria-controls')!)).toHaveAttribute(
      'role',
      'tabpanel',
    )
  })

  it('restores the selected tab from storage', async () => {
    const user = userEvent.setup()
    const first = render(<DecisionDetails showRange decision={decision} />)
    await user.click(screen.getByRole('tab', { name: 'Range' }))
    expect(window.localStorage.getItem('ppt.resultTab.v2')).toBe('range')
    first.unmount()
    render(<DecisionDetails showRange decision={decision} />)
    expect(screen.getByRole('tab', { name: 'Range' })).toHaveAttribute('aria-selected', 'true')
  })

  it('falls back to Options when the stored tab is not there', () => {
    window.localStorage.setItem('ppt.resultTab.v2', 'hand')
    render(<DecisionDetails showRange decision={decision} />)
    expect(screen.getByRole('tab', { name: 'Options' })).toHaveAttribute('aria-selected', 'true')
  })

  it('still works when storage throws', async () => {
    const user = userEvent.setup()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    render(<DecisionDetails showRange decision={decision} />)
    expect(screen.getByRole('tab', { name: 'Options' })).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('tab', { name: 'Maths' }))
    expect(screen.getByRole('tab', { name: 'Maths' })).toHaveAttribute('aria-selected', 'true')
  })
})
