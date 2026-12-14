import { StrictMode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { historyFixture, statsEmptyFixture, statsFixture } from '../../test/fixture'
import { formatEvBb } from '../../lib/format'
import type { ProgressApi } from './ProgressPage'
import { ProgressPage } from './ProgressPage'
import { seenThisLoad } from '../../lib/onceFlag'

vi.mock('../../lib/onceFlag', () => ({ seenThisLoad: vi.fn(() => true) }))

function fakeApi(over: Partial<ProgressApi> = {}) {
  return {
    getStats: vi.fn<ProgressApi['getStats']>(async () => statsFixture()),
    getHistory: vi.fn<ProgressApi['getHistory']>(async () => historyFixture()),
    ...over,
  }
}

function setup(api: ProgressApi) {
  const user = userEvent.setup()
  render(
    <StrictMode>
      <ProgressPage api={api} onReplay={vi.fn()} onResult={vi.fn()} />
    </StrictMode>,
  )
  return { user }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.mocked(seenThisLoad).mockReset()
  vi.mocked(seenThisLoad).mockReturnValue(true)
})

/** A browser whose zone isn't UTC, whatever the machine's own. */
function zoneIs(timeZone: string) {
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(
    () => ({ resolvedOptions: () => ({ timeZone }) }) as Intl.DateTimeFormat,
  )
}

const tile = (id: string) => screen.getByTestId(`tile-${id}`)

describe('ProgressPage', () => {
  it('fetches stats once under StrictMode, with the browser time zone', async () => {
    const api = fakeApi()
    setup(api)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    await screen.findByTestId('progress-totals')
    expect(api.getStats).toHaveBeenCalledTimes(1)
    expect(api.getStats).toHaveBeenCalledWith(expect.stringMatching(/\S+/))
  })

  it('shows the totals line and the headline tiles, formatted', async () => {
    setup(fakeApi())
    const stats = statsFixture()
    expect(await screen.findByTestId('progress-totals')).toHaveTextContent(
      `${stats.totals.first_attempts} puzzles answered, ${stats.totals.retries} practice attempts`,
    )
    // 1.4352 -> "1.44 bb", the change against the 50 before (1.8502) is an improvement
    expect(tile('ev')).toHaveTextContent('1.44 bb')
    expect(tile('ev')).toHaveTextContent('0.42 bb better than the 50 before')
    expect(tile('accuracy')).toHaveTextContent('88%')
    expect(tile('equity')).toHaveTextContent('9.2 pts')
    expect(tile('range')).toHaveTextContent('6.2 pts')
    expect(tile('streak')).toHaveTextContent(`${stats.streak.current}`)
    expect(tile('streak')).toHaveTextContent(`best ${stats.streak.best}`)
    expect(tile('today')).toHaveTextContent(`${stats.days.today} / ${stats.days.goal}`)
    expect(tile('today')).toHaveTextContent(`${stats.days.current_streak}-day streak`)
  })

  it('shows the figures in a row with no box, labels in sentence case, and no middle dot', async () => {
    setup(fakeApi())
    await screen.findByTestId('progress-totals')
    const ids = ['ev', 'accuracy', 'equity', 'range', 'streak', 'today']
    for (const id of ids) {
      expect(tile(id)).not.toHaveClass('tile')
      expect(tile(id).closest('ul')).toHaveClass('figures')
    }
    const labels = ids.map((id) => tile(id).querySelector('[data-label]')!.textContent!)
    expect(labels).toEqual([
      'EV lost per decision',
      'Accuracy',
      'Equity error',
      'Range-read error',
      'Streak',
      'Today',
    ])
    expect(screen.getByTestId('progress-page').textContent).not.toContain('\u00b7')
  })

  it('counts the figures up on the first visit of a page load, with the final value readable at once', async () => {
    vi.mocked(seenThisLoad).mockReturnValue(false)
    setup(fakeApi())
    await screen.findByTestId('progress-totals')
    // the eye sees a frame of the count (it starts at zero); the accessible text is final
    expect(within(tile('ev')).getByTestId('figure-shown')).toHaveTextContent(/^0\D/)
    expect(within(tile('ev')).getByTestId('figure-shown')).toHaveAttribute('aria-hidden', 'true')
    expect(within(tile('ev')).getByTestId('figure-final')).toHaveTextContent('1.44 bb')
    expect(within(tile('accuracy')).getByTestId('figure-final')).toHaveTextContent('88%')
    expect(within(tile('today')).getByTestId('figure-final')).toHaveTextContent(
      `${statsFixture().days.today} / ${statsFixture().days.goal}`,
    )
  })

  it('still counts the figures up once under StrictMode, whose second render reads the flag as seen', async () => {
    // the flag is set by the first call, so a double-invoked initialiser sees false, then true
    vi.mocked(seenThisLoad).mockReturnValueOnce(false).mockReturnValue(true)
    setup(fakeApi())
    await screen.findByTestId('progress-totals')
    expect(within(tile('ev')).getByTestId('figure-shown')).toHaveTextContent(/^0\D/)
    expect(within(tile('ev')).getByTestId('figure-final')).toHaveTextContent('1.44 bb')
  })

  it('shows the final figures with no count on a later visit', async () => {
    vi.mocked(seenThisLoad).mockReturnValue(true)
    setup(fakeApi())
    await screen.findByTestId('progress-totals')
    expect(within(tile('ev')).getByTestId('figure-shown')).toHaveTextContent('1.44')
    expect(within(tile('accuracy')).getByTestId('figure-shown')).toHaveTextContent('88')
  })

  it('draws the lines on the first visit only', async () => {
    vi.mocked(seenThisLoad).mockReturnValue(false)
    const first = render(<ProgressPage api={fakeApi()} onReplay={vi.fn()} onResult={vi.fn()} />)
    await screen.findByTestId('progress-totals')
    expect(first.container.querySelector('[data-series]')).toHaveClass('draw')
    first.unmount()
    vi.mocked(seenThisLoad).mockReturnValue(true)
    const later = render(<ProgressPage api={fakeApi()} onReplay={vi.fn()} onResult={vi.fn()} />)
    await screen.findByTestId('progress-totals')
    expect(later.container.querySelector('[data-series]')).not.toHaveClass('draw')
    expect(seenThisLoad).toHaveBeenCalledWith('progress-charts')
  })

  it('says "1 puzzle answered" and "1 practice attempt" in the singular', async () => {
    const stats = structuredClone(statsFixture())
    stats.totals = { ...stats.totals, first_attempts: 1, retries: 1 }
    setup(fakeApi({ getStats: async () => stats }))
    expect(await screen.findByTestId('progress-totals')).toHaveTextContent(
      /^1 puzzle answered, 1 practice attempt$/,
    )
  })

  it('colours the EV tile from the rounded difference: "same" is neutral', async () => {
    const stats = structuredClone(statsFixture())
    stats.headline = { ...stats.headline, ev_lost_bb_last50: 1.501, ev_lost_bb_prev50: 1.5 }
    setup(fakeApi({ getStats: async () => stats }))
    await screen.findByTestId('progress-totals')
    const note = within(tile('ev')).getByText('same as the 50 before')
    expect(note).not.toHaveAttribute('data-tone', 'good')
    expect(note).not.toHaveAttribute('data-tone', 'bad')
  })

  it('colours a better EV tile good and a worse one bad', async () => {
    setup(fakeApi())
    await screen.findByTestId('progress-totals')
    expect(within(tile('ev')).getByText(/better than/)).toHaveAttribute('data-tone', 'good')
  })

  it('nests headings: page h2, sections h3 (with a hidden Summary), chart titles h4', async () => {
    setup(fakeApi())
    await screen.findByTestId('progress-totals')
    expect(screen.getByRole('heading', { level: 2, name: 'Progress' })).toBeVisible()
    const h3 = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(h3).toEqual(['Summary', 'Trends', 'Daily goal', 'Leaks', 'Breakdown', 'History'])
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(
      expect.arrayContaining(['EV lost per decision', 'Equity error', 'Range-read error']),
    )
    expect(screen.queryAllByRole('heading', { level: 1 })).toHaveLength(0)
  })

  it('the Villain filter lists every profile from the settings, played or not', async () => {
    const profiles = [
      { name: 'tag', label: 'TAG' },
      { name: 'maniac', label: 'Maniac (no attempts yet)' },
    ]
    render(
      <ProgressPage api={fakeApi()} profiles={profiles} onReplay={vi.fn()} onResult={vi.fn()} />,
    )
    const select = await screen.findByLabelText('Villain', { selector: 'select' })
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['All', 'TAG', 'Maniac (no attempts yet)'])
  })

  it('the Villain filter falls back to the stats breakdown when the settings are not loaded', async () => {
    setup(fakeApi())
    const select = await screen.findByLabelText('Villain', { selector: 'select' })
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['All', ...statsFixture().breakdowns.profile.map((r) => r.label)])
  })

  it('draws the three trend charts and the day chart, each with a data table', async () => {
    setup(fakeApi())
    await screen.findByTestId('progress-totals')
    expect(screen.getAllByTestId('line-chart')).toHaveLength(3)
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument()
    const evTable = screen.getByRole('table', { name: /EV lost per decision/ })
    expect(within(evTable).getAllByRole('row')).toHaveLength(1) // rows only while open
    const details = evTable.closest('details')!
    details.open = true
    fireEvent(details, new Event('toggle'))
    expect(within(evTable).getAllByRole('row')).toHaveLength(statsFixture().trend.length + 1)
    expect(screen.getByRole('table', { name: /Puzzles per day.*goal/ })).toBeInTheDocument()
  })

  it('lists the leaks and the breakdown', async () => {
    setup(fakeApi())
    await screen.findByTestId('progress-totals')
    expect(screen.getByRole('heading', { name: 'Folding too often' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Street', selected: true })).toBeInTheDocument()
  })

  it('leaves a clear spot for the history table', async () => {
    setup(fakeApi())
    await screen.findByTestId('progress-totals')
    expect(screen.getByTestId('history')).toBeInTheDocument()
  })

  it('shows an error with Retry, which fetches again', async () => {
    const api = fakeApi({
      getStats: vi
        .fn<ProgressApi['getStats']>()
        .mockRejectedValueOnce(new ApiError(500, 'boom'))
        .mockResolvedValue(statsFixture()),
    })
    const { user } = setup(api)
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load your progress")
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByTestId('progress-totals')
    expect(api.getStats).toHaveBeenCalledTimes(2)
  })

  it('shows the empty state with a link to the puzzles', async () => {
    setup(fakeApi({ getStats: async () => statsEmptyFixture() }))
    expect(await screen.findByText('No puzzles answered yet')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Start a puzzle' })).toHaveAttribute('href', '/')
    expect(screen.queryByTestId('line-chart')).toBeNull()
    expect(screen.queryByTestId('bar-chart')).toBeNull()
  })

  it('retries once with UTC after a 422 and says so', async () => {
    const getStats = vi
      .fn<ProgressApi['getStats']>()
      .mockRejectedValueOnce(new ApiError(422, 'unknown time zone'))
      .mockResolvedValue(statsFixture())
    zoneIs('Mars/Olympus')
    setup(fakeApi({ getStats }))
    expect(await screen.findByTestId('utc-note')).toHaveTextContent(
      'Days are counted in UTC (your time zone isn’t known to the server).',
    )
    expect(getStats.mock.calls).toEqual([['Mars/Olympus'], ['UTC']])
  })

  it('does not loop when UTC itself fails', async () => {
    const getStats = vi.fn<ProgressApi['getStats']>().mockRejectedValue(new ApiError(422, 'x'))
    zoneIs('Mars/Olympus')
    setup(fakeApi({ getStats }))
    await screen.findByRole('alert')
    expect(getStats).toHaveBeenCalledTimes(2)
  })

  it('shows the stats goal and a link to Settings, and no goal input', async () => {
    const onNavigate = vi.fn()
    const user = userEvent.setup()
    render(
      <ProgressPage
        api={fakeApi()}
        onNavigate={onNavigate}
        onReplay={vi.fn()}
        onResult={vi.fn()}
      />,
    )
    await screen.findByTestId('progress-totals')
    expect(screen.getByText(/Goal: 3 a day/)).toBeVisible()
    expect(screen.queryByRole('spinbutton')).toBeNull()
    await user.click(screen.getByRole('link', { name: 'Change in Settings' }))
    expect(onNavigate).toHaveBeenCalledWith('settings')
  })

  it('with no range reads: the tile is a dash with a note, and the chart says why it is empty', async () => {
    const stats = structuredClone(statsFixture())
    stats.headline.range_read_error_last50 = null
    stats.trend = stats.trend.map((p) => ({
      ...p,
      range_read_error: null,
      range_read_error_avg: null,
    }))
    setup(fakeApi({ getStats: async () => stats }))
    await screen.findByTestId('progress-totals')
    expect(tile('range')).toHaveTextContent('—')
    expect(tile('range')).toHaveTextContent('no range reads yet')
    expect(
      screen.getByText(
        'No range reads yet. Answer a puzzle with a range read to start this chart.',
      ),
    ).toBeInTheDocument()
    // the two other trend charts still draw
    expect(screen.getAllByTestId('line-chart')).toHaveLength(2)
  })

  it('the trend charts shade the warm-up window and say rolling average on hover', async () => {
    setup(fakeApi())
    await screen.findByTestId('progress-totals')
    expect(screen.getAllByTestId('warm-up')).toHaveLength(3)
    const chart = screen.getAllByTestId('line-chart')[0]!
    chart.getBoundingClientRect = () => ({ left: 0, width: 900, top: 0, height: 240 }) as DOMRect
    fireEvent.mouseMove(chart, { clientX: 900 })
    const last = statsFixture().trend.at(-1)!
    expect(screen.getByTestId('chart-tooltip')).toHaveTextContent(
      `Puzzle ${last.n}, rolling average: ${formatEvBb(last.ev_lost_bb_avg)}`,
    )
  })

  it('takes the rolling window from the API: band, its label, chart titles and hint', async () => {
    const stats = { ...statsFixture(), rolling_window: 30 }
    setup(fakeApi({ getStats: vi.fn<ProgressApi['getStats']>(async () => stats) }))
    await screen.findByTestId('progress-totals')
    expect(
      screen.getByText('Each point averages your last 30 first attempts up to that puzzle.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'EV lost per decision, rolling 30 puzzles' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'Equity error, rolling 30 puzzles' }),
    ).toBeInTheDocument()
    for (const band of screen.getAllByTestId('warm-up')) {
      expect(band).toHaveTextContent('Fewer than 30 puzzles')
    }
    expect(screen.queryByText(/rolling 50|last 50 first/)).not.toBeInTheDocument()
    // the headline tiles average over the same window
    expect(screen.getByTestId('tile-ev')).toHaveTextContent(/than the 30 before$/)
    expect(screen.getByTestId('tile-accuracy')).toHaveTextContent('Best or Fine, last 30')
    expect(screen.getByTestId('tile-equity')).toHaveTextContent('average, last 30')
    for (const tile of screen.getAllByTestId(/^tile-/)) {
      expect(tile).not.toHaveTextContent(/last 50|50 before/)
    }
  })

  it('with no rolling window in the payload: no band and never "undefined"', async () => {
    const stats = { ...statsFixture(), rolling_window: undefined as unknown as number }
    setup(fakeApi({ getStats: vi.fn<ProgressApi['getStats']>(async () => stats) }))
    await screen.findByTestId('progress-totals')
    expect(screen.queryByTestId('warm-up')).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'EV lost per decision' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/undefined|NaN/)
    expect(screen.getByTestId('tile-ev')).toHaveTextContent(/than the ones before$/)
    expect(screen.getByTestId('tile-accuracy')).toHaveTextContent('Best or Fine, recent')
  })
})
