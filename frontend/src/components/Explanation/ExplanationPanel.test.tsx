import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Explanation } from '../../api/types'
import { formatEvBb, formatPct } from '../../lib/format'
import { guessLines } from '../../lib/result'
import { attemptFixture, explanationLlmFixture, fixtureNames } from '../../test/fixture'
import { ExplanationPanel } from './ExplanationPanel'

const explanation: Explanation = {
  source: 'template',
  model: null,
  fallback: null,
  headline: 'Best play: call.',
  sections: [
    { id: 'verdict', title: 'Verdict', paragraphs: ['First <b>not bold</b>.', 'Second.'] },
    { id: 'hand', title: 'Your hand', paragraphs: ['Third.'] },
    { id: 'villain', title: 'Villain', paragraphs: ['Fourth.'] },
  ],
}

describe('ExplanationPanel', () => {
  it('headline, then verdict first and open, hand and villain collapsed', () => {
    const { container } = render(<ExplanationPanel explanation={explanation} />)
    const sections = Array.from(container.querySelectorAll('details'))
    expect(sections.map((d) => d.querySelector('summary')?.textContent)).toEqual([
      'Verdict',
      'Your hand',
      'Villain',
    ])
    expect(sections.map((d) => d.open)).toEqual([true, false, false])
    const paragraphs = Array.from(container.querySelectorAll('p')).map((p) => p.textContent)
    expect(paragraphs).toEqual([
      'Best play: call.',
      'First <b>not bold</b>.',
      'Second.',
      'Third.',
      'Fourth.',
      'Written by the trainer from the graded numbers.',
    ])
  })

  it('the same with LLM text', () => {
    const llm = explanationLlmFixture()
    const { container } = render(<ExplanationPanel explanation={llm} />)
    const sections = Array.from(container.querySelectorAll('details'))
    // the API sends the hand section first; the verdict still leads
    const verdict = llm.sections.find((x) => x.id === 'verdict')
    expect(sections[0]?.querySelector('summary')?.textContent).toBe(verdict?.title)
    expect(sections.map((d) => d.open)).toEqual(sections.map((_, i) => i === 0))
  })

  it('shows markup in the text literally', () => {
    const { container } = render(<ExplanationPanel explanation={explanation} />)
    expect(container.querySelector('b')).toBeNull()
  })
})

/** a RegExp matching `value` only as a whole number ("9.7%" must not match inside "19.7%") */
const standalone = (value: string) =>
  new RegExp(`(?<![\\d.])${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\d])`)

describe('Why text and the summary agree (every attempt fixture)', () => {
  const names = fixtureNames().filter((n) => n.startsWith('attempt_'))
  it('has attempt fixtures', () => expect(names.length).toBeGreaterThan(0))

  for (const name of names) {
    it(`${name}: equity, EV lost, pot odds and fold frequencies appear verbatim`, () => {
      const result = attemptFixture(name.replace(/^attempt_/, ''))
      const { container } = render(<ExplanationPanel explanation={result.explanation} />)
      const text = container.textContent ?? ''
      const equity = guessLines(result).find((l) => l.label === 'Equity')!.actual
      expect(text).toMatch(standalone(equity))
      if (result.grade.ev_loss_bb >= 0.005) {
        expect(text).toMatch(standalone(formatEvBb(result.grade.ev_loss_bb)))
      }
      // pot odds: stated when facing a bet (a call option exists), as the Maths tab shows them
      if (result.grade.pot_odds !== null && result.options.some((o) => o.kind === 'call')) {
        expect(text).toMatch(standalone(formatPct(result.grade.pot_odds, 1)))
      }
      // fold frequency: stated for the best and chosen bet/raise unless Villain never continues
      for (const o of result.options) {
        const stated = o.is_best || o.is_chosen
        const continues = o.equity_vs_continue !== null || o.ahead_vs_continue !== null
        if ((o.kind === 'bet' || o.kind === 'raise') && stated && continues) {
          if (o.fold_freq !== null) expect(text).toMatch(standalone(formatPct(o.fold_freq)))
        }
      }
    })
  }
})

describe('suits', () => {
  it('asks for the text style of a suit, never the emoji one', () => {
    const e: Explanation = {
      ...explanation,
      headline: 'A♥ K♠',
      sections: [{ id: 'hand', title: 'The hand', paragraphs: ['Q♥\uFE0F J♦ T♥.'] }],
    }
    const { container } = render(<ExplanationPanel explanation={e} />)
    const text = container.textContent ?? ''
    expect(text).toContain('A♥\uFE0E K♠\uFE0E')
    expect(text).toContain('Q♥\uFE0E J♦\uFE0E T♥\uFE0E.')
    expect(text).not.toContain('\uFE0F')
  })
})

describe('status line and footer', () => {
  const footer = (container: HTMLElement) =>
    container.firstElementChild?.lastElementChild?.textContent
  const llm = explanationLlmFixture()
  const fallback = (f: Explanation['fallback']): Explanation => ({ ...explanation, fallback: f })

  it('shows a status line while the rewrite is pending', () => {
    render(<ExplanationPanel explanation={explanation} pendingModel="llama3.2:3b" />)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Rewriting in plain English with llama3.2:3b…',
    )
  })

  it('has no status line otherwise', () => {
    render(<ExplanationPanel explanation={explanation} />)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('template: the trainer wrote it', () => {
    const { container } = render(<ExplanationPanel explanation={explanation} llmStatus="ready" />)
    expect(footer(container)).toBe('Written by the trainer from the graded numbers.')
  })

  it('llm: names the model', () => {
    const { container } = render(<ExplanationPanel explanation={llm} llmStatus="ready" />)
    expect(llm.source).toBe('llm')
    expect(footer(container)).toBe(`Reworded by ${llm.model}; every number was checked.`)
  })

  it('off: points to the setup', () => {
    const { container } = render(<ExplanationPanel explanation={explanation} llmStatus="off" />)
    expect(footer(container)).toBe(
      "Explanations come from the trainer's templates. A local model can reword them: see Settings.",
    )
  })

  it('the footer links "Settings" to the Settings page, through onNavigate on a plain click', async () => {
    const onNavigate = vi.fn()
    render(<ExplanationPanel explanation={explanation} llmStatus="off" onNavigate={onNavigate} />)
    const link = screen.getByRole('link', { name: 'Settings' })
    expect(link).toHaveAttribute('href', '/settings')
    await userEvent.click(link)
    expect(onNavigate).toHaveBeenCalledWith('settings')
  })

  it('an unavailable note links the word too', () => {
    render(<ExplanationPanel explanation={explanation} llmStatus="unavailable" />)
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
  })

  it('no footer names a file or a path', () => {
    const cases: [Explanation, 'off' | 'unavailable' | 'ready'][] = [
      [explanation, 'off'],
      [explanation, 'unavailable'],
      [fallback('off'), 'ready'],
      [fallback('unavailable'), 'ready'],
    ]
    for (const [e, status] of cases) {
      const { container, unmount } = render(<ExplanationPanel explanation={e} llmStatus={status} />)
      expect(footer(container)).not.toMatch(/\.env|\.example|backend\/|\//)
      unmount()
    }
  })

  it('the off and unavailable footers point to Settings', () => {
    const off = render(<ExplanationPanel explanation={explanation} llmStatus="off" />)
    expect(footer(off.container)).toContain('Settings')
    off.unmount()
    const un = render(<ExplanationPanel explanation={explanation} llmStatus="unavailable" />)
    expect(footer(un.container)).toContain('Settings')
  })

  // the backend's probe details (explain/ollama.py), each a sentence ending with a full stop
  it.each([
    [
      'Ollama is running but the model llama3.2:3b isn\'t pulled: run "ollama pull llama3.2:3b".',
      "The local model isn't available: Ollama is running but the model llama3.2:3b isn't pulled: run \"ollama pull llama3.2:3b\". Use Check again in Settings once it's running.",
    ],
    [
      "Ollama isn't answering at http://127.0.0.1:11434.",
      "The local model isn't available: Ollama isn't answering at http://127.0.0.1:11434. Use Check again in Settings once it's running.",
    ],
    [
      'Not checked yet.',
      "The local model isn't available: Not checked yet. Use Check again in Settings once it's running.",
    ],
  ])('unavailable: shows the settings detail once stopped (%s)', (detail, text) => {
    const { container } = render(
      <ExplanationPanel explanation={explanation} llmStatus="unavailable" llmDetail={detail} />,
    )
    expect(footer(container)).toBe(text)
  })

  it('unavailable without a detail', () => {
    const { container } = render(
      <ExplanationPanel explanation={explanation} llmStatus="unavailable" />,
    )
    expect(footer(container)).toBe(
      "The local model isn't available. Use Check again in Settings once it's running.",
    )
  })

  it.each([
    [
      'guardrail',
      "The local model's text didn't keep to the grader's numbers and verdict, so the trainer's own text is shown.",
    ],
    ['timeout', "The local model didn't answer in time."],
    ['error', "The local model's answer couldn't be used, so the trainer's own text is shown."],
    ['invalid', "The local model's answer couldn't be used, so the trainer's own text is shown."],
  ] as const)('fallback %s', (f, text) => {
    const { container } = render(<ExplanationPanel explanation={fallback(f)} llmStatus="ready" />)
    expect(footer(container)).toBe(text)
  })

  it('fallback unavailable uses the detail', () => {
    const { container } = render(
      <ExplanationPanel
        explanation={fallback('unavailable')}
        llmDetail="Ollama isn't answering at http://127.0.0.1:11434."
      />,
    )
    expect(footer(container)).toBe(
      "The local model isn't available: Ollama isn't answering at http://127.0.0.1:11434. Use Check again in Settings once it's running.",
    )
  })

  it('a failed request is noted', () => {
    const { container } = render(
      <ExplanationPanel explanation={explanation} llmStatus="ready" requestFailed />,
    )
    expect(footer(container)).toBe(
      "The local model couldn't be reached, so the trainer's own text is shown.",
    )
  })
})
