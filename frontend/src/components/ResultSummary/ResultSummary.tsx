import { forwardRef, useState } from 'react'
import type { AnimationEvent, CSSProperties } from 'react'
import type { AttemptResult } from '../../api/types'
import { formatPct, nowrapUnits } from '../../lib/format'
import type { GuessLine } from '../../lib/result'
import { guessLines, guessText, SCORE_LABELS, VERDICT_LABELS, verdictLine } from '../../lib/result'
import { useCountUp } from '../../lib/useCountUp'
import { Badge, Button } from '../ui'
import styles from './ResultSummary.module.css'
import utilities from '../../styles/utilities.module.css'

export interface ResultSummaryProps {
  result: AttemptResult
  onNext: () => void
  /** a new puzzle is loading: the Next button shows it and does nothing */
  loading?: boolean
  /** show the `N` and `W` key hints and `aria-keyshortcuts` */
  shortcutsOn: boolean
  /** Why: opens the details on the Why tab, or closes them (a toggle) */
  onWhy: () => void
  /** whether the details are open (the Why button's `aria-expanded`) */
  whyExpanded: boolean
  /** the details region's id (the Why button's `aria-controls`) */
  detailsId?: string
  /**
   * A fresh result (straight after a Submit): the panel fades up, the verdict lands, the actual
   * figures count up and the gaps draw, once. A stored result shows everything at once.
   */
  animate: boolean
}

/**
 * An animation marker that is set once (when `on` at mount) and cleared when the element's own
 * animation ends or is cancelled (a page hidden mid-animation), so it never replays. It also
 * clears when `on` turns false (the result is no longer fresh: the next puzzle is loading, or the
 * same attempt was opened from history), which completes the animation at once.
 */
function useOnce(on: boolean) {
  const [active, setActive] = useState(on)
  if (active && !on) setActive(false)
  return {
    active,
    onAnimationEnd: (e: AnimationEvent<HTMLElement>) => {
      if (e.target === e.currentTarget) setActive(false)
    },
    // React has no prop for animationcancel
    attach: (node: HTMLElement | null) => {
      if (!node) return
      const onCancel = (e: Event) => {
        if (e.target === node) setActive(false)
      }
      node.addEventListener('animationcancel', onCancel)
      return () => node.removeEventListener('animationcancel', onCancel)
    },
  }
}

/** The position of a fraction on the gauge, as a CSS length. */
const at = (x: number) => `${Math.min(1, Math.max(0, x)) * 100}%`

const pct1 = (n: number) => formatPct(n, 1)

/** One estimate against the truth: the label, the gauge, the figures and the score tag. */
function GaugeRow({ line, animate }: { line: GuessLine; animate: boolean }) {
  const { guessValue: estimate, actualValue: actual } = line
  const { active: drawing, onAnimationEnd: onDrawEnd, attach: attachDraw } = useOnce(animate)
  const shownActual = useCountUp(actual, { format: pct1, animate })
  const from = Math.min(estimate, actual)
  const to = Math.max(estimate, actual)
  return (
    <div className={styles.gauge} data-gauge={line.id}>
      <dt className={styles.label}>{line.label}</dt>
      <dd className={styles.figures}>
        <span className={styles.track} aria-hidden="true">
          <span
            ref={attachDraw}
            className={styles.gap}
            data-mark="gap"
            data-draw={drawing ? '' : undefined}
            onAnimationEnd={onDrawEnd}
            style={{ '--from': at(from), '--to': at(to) } as CSSProperties}
          />
          <span
            className={styles.mark}
            data-mark="estimate"
            style={{ '--at': at(estimate) } as CSSProperties}
          />
          <span
            className={styles.mark}
            data-mark="actual"
            style={{ '--at': at(actual) } as CSSProperties}
          />
        </span>
        {/* the figures count up for the eye; the full line is read out from the srOnly text */}
        <span className={styles.text} aria-hidden="true">
          You said {line.guess}, actual <b className={styles.actual}>{shownActual}</b>
          {line.error !== null && <>, off by {line.error}</>}
        </span>
        <span className={utilities.srOnly}>{guessText(line)}</span>
        {line.score && (
          // neutral: verdict colours are for the decision, not for the estimate
          <Badge tone="neutral" title={line.scoreTitle}>
            {SCORE_LABELS[line.score]}
          </Badge>
        )}
      </dd>
    </div>
  )
}

/**
 * The end of a puzzle, in place of the answer panel: the verdict, one line of facts, a gauge per
 * estimate, the intent flag, the judged note, then Why (the details, closed until asked for) and
 * Next. The working is in `DecisionDetails` below, behind Why.
 */
export const ResultSummary = forwardRef<HTMLButtonElement, ResultSummaryProps>(
  function ResultSummary(
    { result, onNext, loading = false, shortcutsOn, onWhy, whyExpanded, detailsId, animate },
    nextRef,
  ) {
    const { grade } = result
    const { active: entering, onAnimationEnd: onEnterEnd, attach: attachEnter } = useOnce(animate)
    const { active: landing, onAnimationEnd: onLandEnd, attach: attachLand } = useOnce(animate)
    return (
      <section
        ref={attachEnter}
        className={styles.panel}
        aria-label="Result"
        data-verdict={grade.verdict}
        data-enter={entering ? '' : undefined}
        onAnimationEnd={onEnterEnd}
      >
        {/* announced by the app's live region (mounted before the result), not from here */}
        <div className={styles.head}>
          <p
            ref={attachLand}
            className={styles.verdict}
            data-verdict={grade.verdict}
            data-enter={landing ? '' : undefined}
            onAnimationEnd={onLandEnd}
          >
            {VERDICT_LABELS[grade.verdict]}
          </p>
          <p className={styles.line}>{nowrapUnits(verdictLine(result))}</p>
          <div className={styles.actions}>
            <Button
              variant="secondary"
              onClick={onWhy}
              aria-expanded={whyExpanded}
              aria-controls={detailsId}
              kbd={shortcutsOn ? 'W' : undefined}
              aria-keyshortcuts={shortcutsOn ? 'W' : undefined}
              data-shortcut={shortcutsOn ? 'why' : undefined}
            >
              Why
            </Button>
            <Button
              ref={nextRef}
              variant="primary"
              kbd={shortcutsOn ? 'N' : undefined}
              busy={loading}
              // the page's primary target (App focuses it after a navigation to Puzzles)
              data-primary-focus=""
              onClick={() => onNext()}
              aria-keyshortcuts={shortcutsOn ? 'N' : undefined}
              data-shortcut={shortcutsOn ? 'next' : undefined}
            >
              {loading ? 'Dealing…' : 'Next puzzle'}
            </Button>
          </div>
        </div>

        <dl className={styles.gauges}>
          {guessLines(result).map((line) => (
            <GaugeRow key={line.id} line={line} animate={animate} />
          ))}
        </dl>

        {grade.intent_flag && (
          <p className={styles.flag} data-intent-flag="">
            {grade.intent_flag}
          </p>
        )}
        <p className={styles.note}>{result.judged_on_range_note}</p>
      </section>
    )
  },
)
