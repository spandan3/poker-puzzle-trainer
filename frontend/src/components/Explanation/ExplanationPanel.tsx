import type { ReactNode } from 'react'
import type { Explanation } from '../../api/types'
import type { Page } from '../../lib/page'
import { isPlainLeftClick, pathOf } from '../../lib/page'
import { Disclosure } from '../ui'
import styles from './ExplanationPanel.module.css'

export interface ExplanationPanelProps {
  explanation: Explanation
  /** The local model's name while its rewrite is on the way: shows a status line. */
  pendingModel?: string | null
  /** The settings' LLM status: tells the footer why a template is shown. */
  llmStatus?: 'off' | 'ready' | 'unavailable' | null
  /** The settings' reason for `unavailable`. */
  llmDetail?: string | null
  /** The request for the rewrite failed. */
  requestFailed?: boolean
  /** a plain click on the "Settings" link in the footer goes here; without it the link is a normal navigation */
  onNavigate?: (page: Page) => void
}

const CHECK = "Use Check again in Settings once it's running."

/** The settings' detail is a sentence with its own full stop (explain/ollama.py's probe). */
function unavailableNote(detail: string | null | undefined): string {
  const reason = detail?.trim().replace(/\.$/, '')
  return reason
    ? `The local model isn't available: ${reason}. ${CHECK}`
    : `The local model isn't available. ${CHECK}`
}

/** The footer's one line: where the text comes from, or why it is the trainer's own. */
function footerText(p: ExplanationPanelProps): string {
  const { explanation: e } = p
  if (e.source === 'llm') {
    return `Reworded by ${e.model ?? 'the local model'}; every number was checked.`
  }
  const off =
    "Explanations come from the trainer's templates. A local model can reword them: see Settings."
  switch (e.fallback) {
    case 'guardrail':
      return "The local model's text didn't keep to the grader's numbers and verdict, so the trainer's own text is shown."
    case 'timeout':
      return "The local model didn't answer in time."
    case 'unavailable':
      return unavailableNote(p.llmDetail)
    case 'error':
    case 'invalid':
      return "The local model's answer couldn't be used, so the trainer's own text is shown."
    case 'off':
      return off
  }
  if (p.requestFailed)
    return "The local model couldn't be reached, so the trainer's own text is shown."
  if (p.llmStatus === 'off') return off
  if (p.llmStatus === 'unavailable') return unavailableNote(p.llmDetail)
  return 'Written by the trainer from the graded numbers.'
}

/** The word "Settings" in the footer is a link to the Settings page. */
function withSettingsLink(
  text: string,
  onNavigate: ExplanationPanelProps['onNavigate'],
): ReactNode {
  const at = text.lastIndexOf('Settings')
  if (at < 0) return text
  return (
    <>
      {text.slice(0, at)}
      <a
        href={pathOf('settings')}
        className={styles.footerLink}
        onClick={(e) => {
          if (onNavigate && isPlainLeftClick(e)) {
            e.preventDefault()
            onNavigate('settings')
          }
        }}
      >
        Settings
      </a>
      {text.slice(at + 'Settings'.length)}
    </>
  )
}

/** Suits as text glyphs: drop an emoji selector (U+FE0F) and ask for text style (U+FE0E). */
const textSuits = (s: string) => s.replace(/([♠♣♥♦])\uFE0F?/g, '$1\uFE0E')

/** The verdict leads; the other sections keep the API's order. */
function verdictFirst(sections: Explanation['sections']): Explanation['sections'] {
  return [...sections].sort((a, b) => Number(b.id === 'verdict') - Number(a.id === 'verdict'))
}

/** The Why tab: the headline, then each section as a disclosure (the verdict open, the rest closed). Plain text only. */
export function ExplanationPanel(props: ExplanationPanelProps) {
  const { explanation, pendingModel } = props
  return (
    <div className={styles.panel}>
      {pendingModel != null && (
        <p className={styles.pending} role="status">
          Rewriting in plain English with {pendingModel}…
        </p>
      )}
      <p className={styles.headline}>{textSuits(explanation.headline)}</p>
      {verdictFirst(explanation.sections).map((section) => (
        <Disclosure
          key={section.id}
          summary={section.title}
          defaultOpen={section.id === 'verdict'}
          className={styles.section}
        >
          <div className={styles.body}>
            {section.paragraphs.map((text, i) => (
              <p key={i} className={styles.paragraph}>
                {textSuits(text)}
              </p>
            ))}
          </div>
        </Disclosure>
      ))}
      <p className={styles.footer}>{withSettingsLink(footerText(props), props.onNavigate)}</p>
    </div>
  )
}
