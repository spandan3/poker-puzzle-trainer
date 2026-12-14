/// <reference lib="dom" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  endOpenSession,
  expectBarFits,
  fontsReady,
  showRange,
  sidewaysOverflow,
  wideFont,
} from './helpers'

const FACE_UP = { name: / of (spades|hearts|diamonds|clubs)$/ }

test('the API is up and serves the built frontend', async ({ request }) => {
  const res = await request.get('/api/health')
  expect(res.ok()).toBe(true)
  expect(await res.json()).toMatchObject({ status: 'ok' })
})

test('a puzzle end to end: answer, submit, verdict, reveal, next', async ({ page }) => {
  await showRange(page)
  await page.goto('/')
  const hero = page.getByRole('group', { name: /^Hero,/ })
  const villain = page.getByRole('group', { name: /^Villain,/ })
  await expect(hero.getByRole('img', FACE_UP)).toHaveCount(2)
  await expect(villain.getByRole('img', { name: 'face-down card' })).toHaveCount(2)

  await page.getByRole('textbox', { name: 'Equity' }).fill('50')
  await page.keyboard.press('Escape')
  // the first enabled action, and for a bet or raise its first size
  const action = page.locator('[aria-label="Action"] button:not([aria-disabled])').first()
  await action.click()
  const kind = await action.getAttribute('data-kind')
  if (kind === 'bet' || kind === 'raise') {
    await page.getByRole('group', { name: 'Size' }).getByRole('button').first().click()
  }
  await page.getByRole('button', { name: /^Submit/ }).click()

  await expect(page.getByRole('region', { name: 'Result' })).toContainText(
    /Best|Fine|Mistake|Blunder/,
  )
  await expect(page.getByTestId('announcer')).toHaveText(/^(Best|Fine|Mistake|Blunder)\. .+, /)
  await expect(villain.getByRole('img', { name: 'face-down card' })).toHaveCount(0)
  await expect(villain.getByRole('img', FACE_UP)).toHaveCount(2)
  await expect(page.getByText('your answer')).toBeVisible()
  await expect(page.getByRole('button', { name: /Next puzzle/ })).toBeFocused()

  // the details: closed until asked for; Why opens them on the Why tab, one landmark in each tab
  await expect(page.getByRole('tablist', { name: 'Details' })).toHaveCount(0)
  await page.getByRole('region', { name: 'Result' }).getByRole('button', { name: /^Why/ }).click()
  await expect(page.getByRole('tab', { name: 'Why' })).toBeFocused()
  const panel = page.getByRole('tabpanel')
  await page.getByRole('tab', { name: 'Why' }).click()
  await expect(panel.locator('p').first()).not.toBeEmpty()
  await expect(panel.locator('summary').first()).toBeVisible()
  await page.getByRole('tab', { name: 'Options' }).click()
  await expect(panel.getByRole('table')).toBeVisible()
  await page.getByRole('tab', { name: 'Maths' }).click()
  await expect(panel.getByRole('heading', { level: 3 }).first()).toBeVisible()
  await page.getByRole('tab', { name: 'Range' }).click()
  await expect(panel.getByRole('heading', { level: 3 }).first()).toBeVisible()
  await page.getByRole('tab', { name: 'Hand' }).click()
  await expect(panel.getByRole('heading', { level: 3, name: 'Villain' })).toBeVisible()
  await expect(panel.getByRole('group', { name: "Villain's hand" }).getByRole('img')).toHaveCount(2)
  await page.getByRole('button', { name: /Next puzzle/ }).focus()

  await page.keyboard.press('n')
  await expect(page.getByRole('textbox', { name: 'Equity' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Equity' })).toHaveValue('')
  await expect(villain.getByRole('img', { name: 'face-down card' })).toHaveCount(2)
  await expect(page.getByText('Hero to act')).toBeVisible()
})

test('on a result, N goes to the next puzzle without Next being focused first', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Equity' }).fill('50')
  await page.keyboard.press('Escape')
  const action = page.locator('[aria-label="Action"] button:not([aria-disabled])').first()
  await action.click()
  const kind = await action.getAttribute('data-kind')
  if (kind === 'bet' || kind === 'raise') {
    await page.getByRole('group', { name: 'Size' }).getByRole('button').first().click()
  }
  await page.getByRole('button', { name: /^Submit/ }).click()
  await expect(page.getByRole('region', { name: 'Result' })).toBeVisible()
  // focus leaves Next: a details tab takes it, then nothing does
  await page.getByRole('region', { name: 'Result' }).getByRole('button', { name: /^Why/ }).click()
  await page.getByRole('tab', { name: 'Options' }).click()
  await expect(page.getByRole('button', { name: /Next puzzle/ })).not.toBeFocused()
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('n')
  await expect(page.getByRole('region', { name: 'Result' })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Equity' })).toHaveValue('')
})

test('reduced motion: cards do not animate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const card = page
    .getByRole('group', { name: /^Hero,/ })
    .getByRole('img')
    .first()
  await expect(card).toBeVisible()
  const timing = await card.evaluate((el) => {
    const style = el.ownerDocument.defaultView!.getComputedStyle(el)
    return { duration: style.animationDuration, name: style.animationName }
  })
  expect(timing.name === 'none' || timing.duration === '0s').toBe(true)
})

const FIT_SIZES = [
  [1024, 768],
  [1280, 800],
] as const

const fixtureJson = (name: string) =>
  readFileSync(resolve(import.meta.dirname, `../src/test/fixtures/${name}.json`), 'utf8')

/** Serves one puzzle fixture as the current puzzle; a submit answers 409, as after a model change. */
async function routePuzzle(page: Page, name: string) {
  await page.route('**/api/puzzles/current', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: fixtureJson(name) }),
  )
  await page.route('**/api/puzzles/*/attempts', (route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({
        detail:
          'Villain model changed since this puzzle was generated; custom sizes are disabled for this puzzle',
      }),
    }),
  )
}

/**
 * The Puzzles height budget: no page scroll in either direction, and Submit's box wholly inside
 * the viewport. `slack` is the room below the answer panel's bottom padding, in px.
 */
async function expectFits(
  page: Page,
  width: number,
  height: number,
  state: string,
  { withError = false } = {},
) {
  await fontsReady(page)
  const fit = await page.evaluate(() => {
    const html = document.documentElement
    const form = document.querySelector('form[aria-label="Your answer"]')!.getBoundingClientRect()
    return {
      scrollHeight: html.scrollHeight,
      innerHeight: window.innerHeight,
      formBottom: form.bottom,
    }
  })
  expect(fit.innerHeight, state).toBe(height)
  expect(fit.scrollHeight, `${state}: vertical scroll`).toBeLessThanOrEqual(fit.innerHeight)
  expect(await sidewaysOverflow(page), `${state}: horizontal scroll`).toBeLessThanOrEqual(0)
  const submit = (await page.getByRole('button', { name: /^Submit/ }).boundingBox())!
  expect(submit.y, `${state}: Submit top`).toBeGreaterThanOrEqual(0)
  expect(submit.y + submit.height, `${state}: Submit bottom`).toBeLessThanOrEqual(height)
  expect(submit.x + submit.width, `${state}: Submit right`).toBeLessThanOrEqual(width)
  // The 16 px margin is a measurement, not a guarantee: the error wraps to 5 lines in CI's
  // DejaVu Sans, so the margin is required only where no error is showing.
  if (!withError) {
    expect(height - (fit.formBottom + 16), `${state}: slack`).toBeGreaterThanOrEqual(16)
  }
}

test('a selected action keeps its keyboard focus ring', async ({ page }) => {
  await routePuzzle(page, 'puzzle_flop_unopened')
  await page.goto('/')
  const check = page.getByRole('button', { name: /^Check/ })
  await check.focus()
  await page.keyboard.press('Space')
  await expect(check).toHaveAttribute('aria-pressed', 'true')
  await expect(check).toBeFocused()
  const shadow = await check.evaluate((el) => getComputedStyle(el).boxShadow)
  // --color-focus is brass #d4a85a, drawn as the outer ring beside the inset selected border
  expect(shadow).toContain('rgb(212, 168, 90)')
  expect(shadow.split('rgb(').length - 1).toBeGreaterThanOrEqual(3)
})

test('a selected size and a selected intent keep their keyboard focus ring', async ({ page }) => {
  await routePuzzle(page, 'puzzle_flop_unopened')
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Equity' }).fill('40')
  await page.keyboard.press('Escape')
  await page.keyboard.press('b')
  const size = page.getByRole('group', { name: 'Size' }).getByRole('button').first()
  const intent = page.getByRole('group', { name: 'Intent' }).getByRole('button').first()
  for (const control of [size, intent]) {
    await control.focus()
    await page.keyboard.press('Space')
    await expect(control).toHaveAttribute('aria-pressed', 'true')
    await expect(control).toBeFocused()
    const shadow = await control.evaluate((el) => getComputedStyle(el).boxShadow)
    // --color-focus is brass #d4a85a, drawn beside the selected state's own border
    expect(shadow).toContain('rgb(212, 168, 90)')
    expect(shadow.split('rgb(').length - 1).toBeGreaterThanOrEqual(2)
  }
})

for (const [width, height] of FIT_SIZES) {
  test(`layout: the tallest answer panel fits ${width}×${height} in every state, even with an error showing`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    // the widest size row: five sizes plus the custom box, served from the fixture
    await routePuzzle(page, 'puzzle_flop_unopened')
    await page.goto('/')
    await expect(page.getByRole('textbox', { name: 'Equity' })).toBeVisible()
    await expectFits(page, width, height, 'fresh')

    await page.getByRole('textbox', { name: 'Equity' }).fill('40')
    await page.getByRole('textbox', { name: 'Range read' }).fill('60')
    await page.keyboard.press('Escape')
    await page.keyboard.press('b')
    await page.keyboard.press('1')
    await page.keyboard.press('v')
    await expect(page.getByRole('group', { name: 'Size' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Value', exact: false })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await page.waitForTimeout(400) // the size row slides in
    // the size row is one line (a wrapped row would cost another 48 px)
    const chips = await page.getByRole('group', { name: 'Size' }).getByRole('button').all()
    const tops = new Set<number>()
    for (const chip of chips) tops.add(Math.round((await chip.boundingBox())!.y))
    expect(tops.size).toBe(1)
    await expectFits(page, width, height, 'Bet, size, intent')

    await page.getByRole('button', { name: /^Submit/ }).click()
    await expect(page.getByRole('alert')).toContainText('Villain model changed')
    await expectFits(page, width, height, 'with the 409 error', { withError: true })
  })

  test(`layout: a river puzzle and an action without sizes fit ${width}×${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await routePuzzle(page, 'puzzle_river')
    await page.goto('/')
    await expect(page.getByRole('textbox', { name: 'Equity' })).toBeVisible()
    // the river's one-pixel overflow is gone
    await expectFits(page, width, height, 'river, fresh')

    await page.getByRole('textbox', { name: 'Equity' }).fill('40')
    await page.keyboard.press('Escape')
    const passive = page
      .locator('[aria-label="Action"] button:is([data-kind="check"], [data-kind="call"])')
      .and(page.locator(':not([aria-disabled])'))
      .first()
    await passive.click()
    await expect(passive).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('group', { name: 'Size' })).toHaveCount(0)
    await expectFits(page, width, height, 'river, an action without sizes')
  })

  test(`layout: pre-flop fits ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await routePuzzle(page, 'puzzle_preflop_btn_first_in')
    await page.goto('/')
    await expect(page.getByRole('textbox', { name: 'Equity' })).toBeVisible()
    await expectFits(page, width, height, 'pre-flop, fresh')
  })
}

for (const [width, height] of FIT_SIZES) {
  test(`layout: the Action panel ends with the table column at ${width}×${height}, and a long history scrolls inside it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    // a river puzzle with 40 extra river entries: far more history than the panel is tall
    const view = JSON.parse(fixtureJson('puzzle_river')) as { history: Record<string, unknown>[] }
    const base = view.history.at(-1)!
    for (let i = 0; i < 40; i++) {
      view.history.push({ ...base, actor: i % 2 === 0 ? 'villain' : 'hero', street: 'river' })
    }
    await page.route('**/api/puzzles/current', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(view) }),
    )
    await page.goto('/')
    await expect(page.getByRole('textbox', { name: 'Equity' })).toBeVisible()
    const columns = await page.evaluate(() => {
      const side = document.querySelector('aside')!
      // the column with the table and the answer panel
      const top = document.querySelector('section[aria-label="Poker table"]')!.parentElement!
      return {
        sideBottom: side.getBoundingClientRect().bottom,
        topBottom: top.getBoundingClientRect().bottom,
        sideScroll: side.scrollHeight - side.clientHeight,
        pageScroll: document.documentElement.scrollHeight - window.innerHeight,
      }
    })
    expect(Math.abs(columns.sideBottom - columns.topBottom)).toBeLessThanOrEqual(1)
    expect(columns.sideScroll).toBeGreaterThan(0)
    expect(columns.pageScroll).toBeLessThanOrEqual(0)
  })
}

for (const [width, height] of [
  [1024, 768],
  [1280, 800],
] as const) {
  test(`result page: no horizontal scroll at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await showRange(page)
    const fixtureText = (name: string) =>
      readFileSync(resolve(import.meta.dirname, `../src/test/fixtures/${name}.json`), 'utf8')
    // the widest options table: a custom size among the standard ones
    await page.route('**/api/puzzles/current', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: fixtureText('puzzle_custom_allowed'),
      }),
    )
    await page.route('**/api/puzzles/*/attempts', (route) =>
      route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: fixtureText('attempt_custom'),
      }),
    )
    await page.goto('/')
    await page.getByRole('textbox', { name: 'Equity' }).fill('50')
    await page.keyboard.press('Escape')
    await page.locator('[aria-label="Action"] button:not([aria-disabled])').first().click()
    const size = page.getByRole('group', { name: 'Size' }).getByRole('button')
    if (await size.count()) await size.first().click()
    await page.getByRole('button', { name: /^Submit/ }).click()
    await expect(page.getByRole('region', { name: 'Result' })).toBeVisible()
    await page.getByRole('region', { name: 'Result' }).getByRole('button', { name: /^Why/ }).click()
    for (const tab of ['Why', 'Options', 'Maths', 'Range', 'Hand']) {
      await page.getByRole('tab', { name: tab }).click()
      const overflow = await sidewaysOverflow(page)
      expect(overflow, `${tab} tab`).toBeLessThanOrEqual(0)
    }
  })
}

/** Answers the first action and submits, leaving the result on screen. */
async function submitAnyAnswer(page: Page) {
  await page.getByRole('textbox', { name: 'Equity' }).fill('50')
  await page.keyboard.press('Escape')
  await page.locator('[aria-label="Action"] button:not([aria-disabled])').first().click()
  const size = page.getByRole('group', { name: 'Size' }).getByRole('button')
  if (await size.count()) await size.first().click()
  await page.getByRole('button', { name: /^Submit/ }).click()
  await expect(page.getByRole('region', { name: 'Result' })).toBeVisible()
}

test('Why tab: pending line, then the local model’s text and its footer', async ({ page }) => {
  const read = (name: string) =>
    readFileSync(resolve(import.meta.dirname, `../src/test/fixtures/${name}.json`), 'utf8')
  const settings = {
    ...JSON.parse(read('settings')),
    llm_status: 'ready',
    llm_model: 'llama3.2:3b',
  }
  await page.route('**/api/settings', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(settings),
        })
      : route.fallback(),
  )
  // the rewrite is held until the pending line has been seen, then released
  let release: () => void = () => {}
  const gate = new Promise<void>((r) => {
    release = r
  })
  // explanation_llm.json is attempt_bet's explanation (another spot than the puzzle on screen):
  // the test checks the Why tab's states, not that the text matches this puzzle
  await page.route('**/api/attempts/*/explanation', async (route) => {
    await gate
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: read('explanation_llm'),
    })
  })
  await page.goto('/')
  await submitAnyAnswer(page)
  await page.getByRole('region', { name: 'Result' }).getByRole('button', { name: /^Why/ }).click()
  const panel = page.getByRole('tabpanel')
  await page.getByRole('tab', { name: 'Why' }).click()
  await expect(panel.getByRole('status')).toHaveText('Rewriting in plain English with llama3.2:3b…')
  release()
  await expect(panel.getByText(/^In short: /)).toBeVisible()
  await expect(panel.getByRole('status')).toHaveCount(0)
  await expect(
    panel.getByText(/^Reworded by llama3\.2:3b; every number was checked\./),
  ).toBeVisible()
})

test('progress page: no dead space below the content at 1280×800', async ({ page }) => {
  const stats = readFileSync(
    resolve(import.meta.dirname, '../src/test/fixtures/stats.json'),
    'utf8',
  )
  await page.route('**/api/stats*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: stats }),
  )
  await page.goto('/progress')
  await expect(page.getByTestId('progress-totals')).toBeVisible()
  const scrollHeight = await page.locator('html').evaluate((el) => el.scrollHeight)
  const bottom = await page
    .getByTestId('progress-page')
    .evaluate(
      (el) => el.getBoundingClientRect().bottom + el.ownerDocument.documentElement.scrollTop,
    )
  expect(scrollHeight - Math.max(bottom, 800)).toBeLessThanOrEqual(50)
})

/** Answers the puzzle on screen: equity 50, the first enabled action (and its first size). */
async function answerOnScreen(page: Page) {
  await page.getByRole('textbox', { name: 'Equity' }).fill('50')
  await page.keyboard.press('Escape')
  const action = page.locator('[aria-label="Action"] button:not([aria-disabled])').first()
  await action.click()
  const kind = await action.getAttribute('data-kind')
  if (kind === 'bet' || kind === 'raise') {
    await page.getByRole('group', { name: 'Size' }).getByRole('button').first().click()
  }
  await page.getByRole('button', { name: /^Submit/ }).click()
  await expect(page.getByRole('region', { name: 'Result' })).toBeVisible()
}

/** The Progress totals line as numbers (the DB is shared across tests, so tests compare). */
async function totals(page: Page) {
  const text = await page.getByTestId('progress-totals').innerText()
  const match = /(\d+) puzzles? answered, (\d+) practice attempts?/.exec(text)
  if (!match) throw new Error(`unexpected totals: ${text}`)
  return { answered: Number(match[1]), practice: Number(match[2]) }
}

/** The totals line as the page words it ("1 puzzle", "2 puzzles"). */
function totalsText(answered: number, practice: number) {
  return `${answered} ${answered === 1 ? 'puzzle' : 'puzzles'} answered, ${practice} practice ${practice === 1 ? 'attempt' : 'attempts'}`
}

test('replay from history is practice: it shows in history and changes no stat', async ({
  page,
}) => {
  await page.goto('/')
  await answerOnScreen(page)
  await page.getByRole('link', { name: 'Progress' }).click()
  await expect(page.getByTestId('progress-totals')).toBeVisible()
  const before = await totals(page)
  expect(before.answered).toBeGreaterThan(0)

  // the newest row is the attempt just made: replay it
  const history = page.getByTestId('history')
  await expect(history.getByRole('row').nth(1)).toBeVisible()
  await history
    .getByRole('button', { name: /^Replay puzzle from / })
    .first()
    .click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByTestId('practice-note')).toHaveText(
    'Practice: this attempt won\u2019t count toward your stats.',
  )
  await answerOnScreen(page)

  await page.getByRole('link', { name: 'Progress' }).click()
  await expect(page.getByTestId('progress-totals')).toHaveText(
    totalsText(before.answered, before.practice + 1),
  )
  await expect(
    page.getByTestId('history').getByRole('row').nth(1).getByText('Practice'),
  ).toBeVisible()

  // Result reopens the stored result, and Next puzzle is focused
  await page
    .getByTestId('history')
    .getByRole('button', { name: /^Result of the attempt from / })
    .first()
    .click()
  await expect(page.getByRole('region', { name: 'Result' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Next puzzle/ })).toBeFocused()
})

for (const [width, height] of [
  [1024, 768],
  [1280, 800],
] as const) {
  test(`progress page: no horizontal scroll at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const fixtureText = (name: string) =>
      readFileSync(resolve(import.meta.dirname, `../src/test/fixtures/${name}.json`), 'utf8')
    await page.route('**/api/stats*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: fixtureText('stats') }),
    )
    await page.route('**/api/history*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: fixtureText('history_page'),
      }),
    )
    await page.goto('/progress')
    await expect(page.getByTestId('progress-totals')).toBeVisible()
    await expect(page.getByTestId('history').getByRole('row')).toHaveCount(26)
    const overflow = await sidewaysOverflow(page)
    expect(overflow).toBeLessThanOrEqual(0)

    // the six figures: one row, left to right, each inside the viewport
    const boxes = await page.locator('[data-testid^="tile-"]').evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect()
        return { left: Math.round(r.left), right: Math.round(r.right), y: Math.round(r.top) }
      }),
    )
    expect(boxes).toHaveLength(6)
    expect(new Set(boxes.map((b) => b.y)).size).toBe(1)
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i]!.left).toBeGreaterThan(boxes[i - 1]!.left)
    }
    expect(boxes[0]!.left).toBeGreaterThanOrEqual(0)
    expect(boxes[5]!.right).toBeLessThanOrEqual(width)

    // the tooltip sits 10 px above the hovered point, with "Show data" open below the chart too
    const figure = page
      .locator('figure')
      .filter({ has: page.getByTestId('line-chart') })
      .first()
    await figure.getByText('Show data').click()
    await expect(figure.getByRole('table')).toBeVisible()
    const svg = figure.getByTestId('line-chart')
    const svgBox = (await svg.boundingBox())!
    await page.mouse.move(svgBox.x + svgBox.width * 0.4, svgBox.y + svgBox.height / 2)
    const tip = figure.getByTestId('chart-tooltip')
    await expect(tip).toBeVisible()
    const dot = (await svg.getByTestId('hover-dot').boundingBox())!
    const tipBox = (await tip.boundingBox())!
    const gap = dot.y + dot.height / 2 - (tipBox.y + tipBox.height)
    expect(gap).toBeGreaterThanOrEqual(8)
    expect(gap).toBeLessThanOrEqual(12)
  })
}

// One row means nothing overflows the bar and every control's box lies inside the bar and the
// viewport, with a wide font (see `wideFont` in helpers.ts).
for (const [width, height] of [
  [1024, 768],
  [1280, 800],
] as const) {
  for (const [name, path] of [
    ['Puzzles', '/'],
    ['Play', '/play'],
    ['Progress', '/progress'],
    ['Settings', '/settings'],
  ] as const) {
    test(`layout: the top bar is one row on ${name} at ${width}×${height} with a wide fallback font`, async ({
      page,
      request,
    }) => {
      // Play with a session open carries the bar's longest content: the tally and End session.
      // A session left open by an earlier test would make the start a 409, so end it first.
      if (name === 'Play') {
        await endOpenSession(request)
        expect((await request.post('/api/play/sessions')).ok()).toBe(true)
      }
      try {
        await page.setViewportSize({ width, height })
        await page.goto(path)
        await wideFont(page)
        const header = page.getByRole('banner')
        await expect(header.getByRole('link', { name: 'Settings' })).toBeVisible()
        if (name === 'Puzzles') {
          await expect(header.getByRole('button', { name: /New puzzle/ })).toBeVisible()
        }
        if (name === 'Play') {
          await expect(header.getByRole('button', { name: 'End session' })).toBeVisible()
        }
        await expectBarFits(page, width, `${name} ${width}×${height}`)
      } finally {
        if (name === 'Play') await endOpenSession(request)
      }
    })
  }
}

test('Range tab: absent by default, present after the Settings toggle, and restored', async ({
  page,
  request,
}) => {
  const detailTabs = page.getByRole('tablist', { name: 'Details' }).getByRole('tab')
  try {
    await request.patch('/api/settings', { data: { show_range: false } })
    await page.goto('/')
    await page.getByRole('textbox', { name: 'Equity' }).fill('50')
    await page.keyboard.press('Escape')
    const action = page.locator('[aria-label="Action"] button:not([aria-disabled])').first()
    await action.click()
    const kind = await action.getAttribute('data-kind')
    if (kind === 'bet' || kind === 'raise') {
      await page.getByRole('group', { name: 'Size' }).getByRole('button').first().click()
    }
    await page.getByRole('button', { name: /^Submit/ }).click()
    await expect(page.getByRole('region', { name: 'Result' })).toBeVisible()
    await page.getByRole('region', { name: 'Result' }).getByRole('button', { name: /^Why/ }).click()
    await expect(detailTabs).toHaveText(['Why', 'Options', 'Maths', 'Hand'])

    await page.getByRole('banner').getByRole('link', { name: 'Settings' }).click()
    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/settings') && r.request().method() === 'PATCH',
    )
    const toggle = page.getByRole('switch', { name: /Show Villain's range/ })
    await expect(toggle).not.toBeChecked()
    await toggle.click()
    await saved
    await expect(toggle).toBeChecked()
    await page.getByRole('banner').getByRole('link', { name: 'Puzzles' }).click()
    await expect(detailTabs).toHaveText(['Why', 'Options', 'Maths', 'Range', 'Hand'])
    await page.getByRole('tab', { name: 'Range' }).click()
    await expect(page.getByRole('tabpanel', { name: 'Range' })).toBeVisible()
  } finally {
    // the database is shared across tests
    await request.patch('/api/settings', { data: { show_range: false } })
  }
})

test('a Settings round trip: Pot odds off survives navigation and a reload, and is restored', async ({
  page,
  request,
}) => {
  const fixtureText = (name: string) =>
    readFileSync(resolve(import.meta.dirname, `../src/test/fixtures/${name}.json`), 'utf8')
  // a puzzle that faces a bet, so the table has a pot-odds line to hide
  await page.route('**/api/puzzles/current', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: fixtureText('puzzle_facing_all_in'),
    }),
  )
  try {
    await page.goto('/')
    await expect(page.getByText(/Pot odds: call needs/)).toBeVisible()
    await page.getByRole('link', { name: 'Settings' }).click()
    // the reload below must not race the save: wait for the PATCH's answer
    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/settings') && r.request().method() === 'PATCH',
    )
    await page.getByRole('switch', { name: /Pot odds/ }).click()
    expect((await saved).ok()).toBe(true)
    await expect(page.getByRole('switch', { name: /Pot odds/ })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    await page.getByRole('link', { name: 'Puzzles' }).click()
    await expect(page.getByRole('textbox', { name: 'Equity' })).toBeVisible()
    await expect(page.getByText(/Pot odds: call needs/)).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('textbox', { name: 'Equity' })).toBeVisible()
    await expect(page.getByText(/Pot odds: call needs/)).toHaveCount(0)
  } finally {
    // the database is shared across tests
    await request.patch('/api/settings', { data: { show_pot_odds: true } })
  }
})

for (const [width, height] of FIT_SIZES) {
  test(`results: the Action panel never covers the details, and no tab scrolls sideways at ${width}×${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await showRange(page)
    await page.goto('/')
    await page.getByRole('textbox', { name: 'Equity' }).fill('50')
    await page.keyboard.press('Escape')
    const action = page.locator('[aria-label="Action"] button:not([aria-disabled])').first()
    await action.click()
    const kind = await action.getAttribute('data-kind')
    if (kind === 'bet' || kind === 'raise') {
      await page.getByRole('group', { name: 'Size' }).getByRole('button').first().click()
    }
    await page.getByRole('button', { name: /^Submit/ }).click()
    await expect(page.getByRole('region', { name: 'Result' })).toBeVisible()
    await page.getByRole('region', { name: 'Result' }).getByRole('button', { name: /^Why/ }).click()

    const noSideScroll = async (tab: string) => {
      const over = await page.evaluate(() => {
        const panel = document.querySelector('[role="tabpanel"]:not([hidden])')!
        return {
          panel: panel.scrollWidth - panel.clientWidth,
        }
      })
      expect(await sidewaysOverflow(page), `${tab}: page scrolls sideways`).toBeLessThanOrEqual(0)
      expect(over.panel, `${tab}: tab panel scrolls sideways`).toBeLessThanOrEqual(0)
    }
    for (const tab of ['Why', 'Options', 'Maths', 'Range', 'Hand']) {
      await page.getByRole('tab', { name: tab }).click()
      await noSideScroll(tab)
    }

    await page.getByRole('tab', { name: 'Maths' }).click()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const boxes = await page.evaluate(() => {
      const rect = (el: Element) => el.getBoundingClientRect().toJSON()
      return {
        side: rect(document.querySelector('main:not([hidden]) aside')!),
        details: rect(document.querySelector('main:not([hidden]) section[aria-label="Details"]')!),
      }
    })
    const { side, details } = boxes
    const overlap =
      side.left < details.right &&
      details.left < side.right &&
      side.top < details.bottom &&
      details.top < side.bottom
    expect(overlap, 'the Action panel and the details overlap').toBe(false)
  })
}

/** attempt_bet as a Blunder with a long chosen-play line ("Bet 97.5 bb, 12.34 bb behind All-in"). */
const WORSE_LINE = 'Bet 97.5 bb, 12.34 bb behind All-in'

function worseAttemptJson(): string {
  const r = JSON.parse(fixtureJson('attempt_bet')) as {
    answer: { custom_to: number | null; action: { kind: string; to: number }; chosen_label: string }
    grade: { verdict: string; ev_loss_bb: number; ev_loss_chips: number; best_label: string }
  }
  r.answer.custom_to = 195
  // a bet on the unopened flop, as the puzzle on screen allows
  r.answer.action = { ...r.answer.action, kind: 'bet', to: 195 }
  r.answer.chosen_label = 'bet 195'
  r.grade.verdict = 'blunder'
  r.grade.ev_loss_bb = 12.34
  r.grade.ev_loss_chips = 24.68
  r.grade.best_label = 'all-in'
  return JSON.stringify(r)
}

/** Serves attempt_bet's puzzle as the current one and attempt_bet as its result. */
async function routeBet(page: Page, worse = false) {
  await page.route('**/api/puzzles/current', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: fixtureJson('puzzle_flop_unopened'),
    }),
  )
  await page.route('**/api/puzzles/*/attempts', (route) =>
    route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: worse ? worseAttemptJson() : fixtureJson('attempt_bet'),
    }),
  )
  await page.route('**/api/puzzles', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: fixtureJson('puzzle_river'),
        })
      : route.fallback(),
  )
}

for (const [width, height, worse] of [
  ...FIT_SIZES.map((s) => [...s, false] as const),
  [1024, 768, true] as const,
]) {
  test(`layout: the result panel fits ${width}×${height} with the details closed${worse ? ' (a blunder with a long play line)' : ''}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await routeBet(page, worse)
    await page.goto('/')
    await wideFont(page)
    await submitAnyAnswer(page)
    const result = page.getByRole('region', { name: 'Result' })
    // the tallest result: two gauge rows (equity and the range read) and an intent flag
    await expect(result.locator('[data-gauge]')).toHaveCount(2)
    await expect(result.locator('[data-intent-flag]')).toBeVisible()
    await expect(page.getByRole('tablist', { name: 'Details' })).toHaveCount(0)
    if (worse) {
      // the premise: the blunder and its long line are what is on screen
      await expect(result).toContainText('Blunder')
      await expect(result).toContainText(WORSE_LINE)
    }
    await fontsReady(page)
    const fit = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }))
    const state = `result ${width}×${height}`
    expect(fit.scrollHeight, `${state}: vertical scroll`).toBeLessThanOrEqual(fit.innerHeight)
    expect(await sidewaysOverflow(page), `${state}: horizontal scroll`).toBeLessThanOrEqual(0)
    const next = (await page.getByRole('button', { name: /Next puzzle/ }).boundingBox())!
    expect(next.y, `${state}: Next top`).toBeGreaterThanOrEqual(0)
    expect(next.y + next.height, `${state}: Next bottom`).toBeLessThanOrEqual(height)
    expect(next.x + next.width, `${state}: Next right`).toBeLessThanOrEqual(width)
  })
}

test('reduced motion: after a Submit no animation marker is left on the result panel or the table', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await routeBet(page)
  await page.goto('/')
  await submitAnyAnswer(page)
  const result = page.getByRole('region', { name: 'Result' })
  await expect(result).toBeVisible()
  // the whole visible page (the table and the result panel, itself included)
  const left = () =>
    page.evaluate(() =>
      [
        ...document.querySelectorAll(
          'main:not([hidden]) :is([data-enter], [data-draw], [data-dealing], [data-flip], [data-fade], [data-new], [data-bump], [data-entering])',
        ),
      ].map(
        (el) =>
          el.tagName + JSON.stringify(el.getAttributeNames().filter((n) => n.startsWith('data-'))),
      ),
    )
  await expect.poll(left).toEqual([])
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})

test('acting mid-animation: X and Enter during the deal, N during the result, each act at once', async ({
  page,
}) => {
  await routeBet(page)
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Equity' }).fill('50')
  await page.keyboard.press('Escape')
  // the key goes in while the cards are still being dealt (checked in the same task)
  const dealing = await page.evaluate(() => {
    const busy = document.querySelector('[data-dealing]') !== null
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }))
    return busy
  })
  expect(dealing, 'the deal was still running').toBe(true)
  await expect(page.locator('[aria-label="Action"] [aria-pressed="true"]')).toHaveCount(1)
  const submitted = page.waitForRequest(
    (r) => r.url().endsWith('/attempts') && r.method() === 'POST',
  )
  await page.keyboard.press('Enter')
  await submitted
  await expect(page.getByRole('region', { name: 'Result' })).toBeVisible()
  // N while the result is still animating in: the next puzzle loads at once
  const next = page.waitForRequest((r) => r.url().endsWith('/api/puzzles') && r.method() === 'POST')
  const animating = await page.evaluate(() => {
    const busy = document.getAnimations().length > 0
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true }))
    return busy
  })
  expect(animating, 'the result was still animating').toBe(true)
  await next
  await expect(page.getByRole('textbox', { name: 'Equity' })).toHaveValue('')
})

test('nothing replays: back on Puzzles after Progress, the table and the result are still', async ({
  page,
}) => {
  await routeBet(page)
  await page.goto('/')
  await submitAnyAnswer(page)
  const still = () =>
    page.evaluate(
      () =>
        document.getAnimations().filter((a) => {
          const target = (a.effect as KeyframeEffect | null)?.target
          return (
            target instanceof Element &&
            target.closest('section[aria-label="Poker table"], section[aria-label="Result"]') !==
              null
          )
        }).length,
    )
  // the Submit animations run once and finish
  await expect.poll(still, { timeout: 5000 }).toBe(0)
  await page.getByRole('banner').getByRole('link', { name: 'Progress' }).click()
  await expect(page.getByRole('heading', { name: 'Progress' }).first()).toBeVisible()
  await page.getByRole('banner').getByRole('link', { name: 'Puzzles' }).click()
  await expect(page.getByRole('region', { name: 'Result' })).toBeVisible()
  expect(await still()).toBe(0)
})
