import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { answerEntry } from '../../lib/result'
import {
  attemptFixture,
  play5SessionFixture,
  playSessionFixture,
  puzzleFixture,
} from '../../test/fixture'
import { HistoryPanel } from './HistoryPanel'

describe('HistoryPanel', () => {
  it('only appended lines animate', () => {
    const full = puzzleFixture('history_3bet_and_all_in')
    const three = { ...full, history: full.history.slice(0, 3) }
    const four = { ...full, history: full.history.slice(0, 4) }
    expect(full.history.length).toBeGreaterThanOrEqual(4)
    const fresh = () => document.querySelectorAll('[data-new]')
    const { rerender } = render(<HistoryPanel view={three} resetKey="a" />)
    expect(fresh()).toHaveLength(0)
    rerender(<HistoryPanel view={four} resetKey="a" />)
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(4)
    expect(fresh()).toHaveLength(1)
    expect(items[3]).toHaveAttribute('data-new', 'true')
    // a re-render with the same lines, before the animation ends, keeps the one marker
    rerender(<HistoryPanel view={{ ...four }} resetKey="a" />)
    expect(fresh()).toHaveLength(1)
    fireEvent.animationEnd(items[3]!)
    expect(fresh()).toHaveLength(0)
    rerender(<HistoryPanel view={{ ...four }} resetKey="a" />)
    expect(fresh()).toHaveLength(0)
  })

  it('a cancelled animation clears the marker, and a new puzzle animates nothing', () => {
    const full = puzzleFixture('history_3bet_and_all_in')
    const three = { ...full, history: full.history.slice(0, 3) }
    const four = { ...full, history: full.history.slice(0, 4) }
    const { rerender } = render(<HistoryPanel view={three} resetKey="a" />)
    rerender(<HistoryPanel view={four} resetKey="a" />)
    fireEvent(screen.getAllByRole('listitem')[3]!, new Event('animationcancel'))
    expect(document.querySelectorAll('[data-new]')).toHaveLength(0)
    rerender(<HistoryPanel view={three} resetKey="b" />)
    rerender(<HistoryPanel view={four} resetKey="c" />)
    expect(document.querySelectorAll('[data-new]')).toHaveLength(0)
  })

  it('the heading is visually hidden', () => {
    render(<HistoryPanel view={puzzleFixture('history_3bet_and_all_in')} />)
    expect(screen.getByRole('heading', { name: 'Action' })).toHaveClass('srOnly')
    expect(screen.getByRole('complementary', { name: 'Action' })).toBeInTheDocument()
  })

  it('has a region heading and one heading and list per street', () => {
    render(<HistoryPanel view={puzzleFixture('history_3bet_and_all_in')} />)
    expect(screen.getByRole('heading', { name: 'Action' })).toBeInTheDocument()
    const headings = screen.getAllByRole('heading', { level: 3 })
    expect(headings.map((h) => h.textContent)).toEqual([
      expect.stringContaining('Pre-flop'),
      expect.stringContaining('Flop'),
      expect.stringContaining('Turn'),
    ])
    expect(screen.getAllByRole('list')).toHaveLength(3)
  })

  it('lists entries in bb with actor and position', () => {
    render(<HistoryPanel view={puzzleFixture('history_3bet_and_all_in')} />)
    const preflop = screen.getByRole('list', { name: 'Pre-flop actions' })
    const items = within(preflop).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Hero')
    expect(items[0]).toHaveTextContent('opens to 2.5 bb')
    expect(items[0]).toHaveAttribute('data-actor', 'hero')
    expect(items[1]).toHaveTextContent('Villain')
    expect(items[1]).toHaveTextContent('3-bets to 7.5 bb')
    expect(items[1]).toHaveAttribute('data-actor', 'villain')
    const turn = within(screen.getByRole('list', { name: 'Turn actions' })).getAllByRole('listitem')
    expect(turn.at(-1)).toHaveTextContent('all-in to 87.5 bb')
  })

  it('keeps an amount and its unit on one line', () => {
    render(<HistoryPanel view={puzzleFixture('history_3bet_and_all_in')} />)
    const preflop = screen.getByRole('list', { name: 'Pre-flop actions' })
    const first = within(preflop).getAllByRole('listitem')[0]!
    // a no-break space before "bb", so the amount never splits from its unit
    expect(first.textContent).toContain('opens to 2.5\u00a0bb')
    // testing-library normalises whitespace, no-break space included
    expect(within(preflop).getByText(/opens to 2.5 bb/)).toBeInTheDocument()
  })

  it('starts a scrolling history at its end, so who acts next is on show', () => {
    // jsdom has no layout: say the panel's content is taller than the panel
    const heights = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(900)
    const client = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)
    try {
      render(<HistoryPanel view={puzzleFixture('history_3bet_and_all_in')} />)
      expect(screen.getByRole('complementary')).toHaveProperty('scrollTop', 900)
    } finally {
      heights.mockRestore()
      client.mockRestore()
    }
  })

  it('scrolls back to the end for a new puzzle with an identical history', () => {
    const heights = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(900)
    const client = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)
    try {
      const view = puzzleFixture('history_3bet_and_all_in')
      const { rerender } = render(<HistoryPanel view={view} resetKey="a" />)
      const panel = screen.getByRole('complementary')
      panel.scrollTop = 0 // the user scrolled up
      rerender(<HistoryPanel view={view} resetKey="a" />)
      expect(panel.scrollTop).toBe(0)
      rerender(<HistoryPanel view={view} resetKey="b" />)
      expect(panel.scrollTop).toBe(900)
    } finally {
      heights.mockRestore()
      client.mockRestore()
    }
  })

  it('shows positions', () => {
    const view = puzzleFixture('flop_unopened')
    render(<HistoryPanel view={view} />)
    const items = within(screen.getByRole('list', { name: 'Pre-flop actions' })).getAllByRole(
      'listitem',
    )
    expect(items[0]).toHaveTextContent(view.villain_position)
    expect(items[1]).toHaveTextContent(view.hero_position)
  })

  it('shows the board cards that arrived on each street', () => {
    render(<HistoryPanel view={puzzleFixture('history_3bet_and_all_in')} />)
    const flop = screen.getByRole('region', { name: 'Flop' })
    expect(
      within(flop)
        .getAllByRole('img')
        .map((c) => c.getAttribute('aria-label')),
    ).toEqual(['Nine of diamonds', 'Jack of diamonds', 'Two of clubs'])
    const turn = screen.getByRole('region', { name: 'Turn' })
    expect(within(turn).getAllByRole('img')).toHaveLength(1)
    const pre = screen.getByRole('region', { name: 'Pre-flop' })
    expect(within(pre).queryAllByRole('img')).toHaveLength(0)
  })

  it('shows an empty decision street with Hero to act', () => {
    render(<HistoryPanel view={puzzleFixture('flop_unopened')} />)
    const flop = screen.getByRole('region', { name: 'Flop' })
    expect(within(flop).queryByRole('list')).not.toBeInTheDocument()
    expect(within(flop).getByText('No action yet')).toBeInTheDocument()
    expect(screen.getAllByText('Hero to act')).toHaveLength(1)
    expect(flop).toHaveTextContent('Hero to act')
  })

  it('shows no "No action yet" under the streets of an all-in run-out', () => {
    const view = play5SessionFixture('side_pot').hand!.table
    render(<HistoryPanel view={view} toAct={null} />)
    for (const street of ['Flop', 'Turn', 'River']) {
      const section = screen.getByRole('region', { name: street })
      expect(within(section).getAllByRole('img').length).toBeGreaterThan(0)
      expect(within(section).queryByText('No action yet')).toBeNull()
    }
    expect(screen.queryByText('No action yet')).toBeNull()
  })

  it('uses unique ids when two panels are rendered together', () => {
    const { container } = render(
      <>
        <HistoryPanel view={puzzleFixture('flop_unopened')} />
        <HistoryPanel view={puzzleFixture('flop_unopened')} />
      </>,
    )
    const ids = [...container.querySelectorAll('[id]')].map((el) => el.id)
    expect(ids.length).toBeGreaterThan(2)
    expect(new Set(ids).size).toBe(ids.length)
    expect(screen.getAllByRole('region', { name: 'Flop' })).toHaveLength(2)
  })

  it('never reveals anything beyond the board', () => {
    const view = puzzleFixture('flop_unopened')
    const { container } = render(<HistoryPanel view={view} />)
    expect(container.querySelectorAll('[data-face="up"]')).toHaveLength(view.board.length)
  })

  it("after a submit, shows Hero's answer instead of Hero to act", () => {
    const view = puzzleFixture('flop_unopened')
    render(<HistoryPanel view={view} answer={answerEntry(view, attemptFixture('bet'))} />)
    expect(screen.queryByText('Hero to act')).toBeNull()
    expect(screen.getByText('bets 1.5 bb (30% pot)')).toBeVisible()
    expect(screen.getByText('your answer')).toBeVisible()
    expect(screen.queryByText('No action yet')).toBeNull()
  })
})

describe('HistoryPanel with a play table', () => {
  const table = playSessionFixture('hero_to_act').hand!.table

  it('renders a play table and says Hero to act by default', () => {
    render(<HistoryPanel view={table} />)
    expect(screen.getByText('Hero to act')).toBeInTheDocument()
  })

  it('says Villain to act, or nothing when the hand is over', () => {
    const { rerender } = render(<HistoryPanel view={table} toAct="villain" />)
    expect(screen.getByText('Villain to act')).toBeInTheDocument()
    expect(screen.queryByText('Hero to act')).toBeNull()
    rerender(<HistoryPanel view={table} toAct={null} />)
    expect(screen.queryByText(/to act/)).toBeNull()
  })
})
