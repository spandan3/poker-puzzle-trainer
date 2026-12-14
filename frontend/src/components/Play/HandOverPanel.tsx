import { forwardRef, useState } from 'react'
import type { AnimationEvent } from 'react'
import type { PlayHandView } from '../../api/types'
import { awardLines, heroFolded, resultLine, resultLine5 } from '../../lib/play'
import utilities from '../../styles/utilities.module.css'
import { Button } from '../ui'
import styles from './Play.module.css'

export interface HandOverPanelProps {
  hand: PlayHandView
  /** the hand ended on this page just now: the result line fades up once */
  fresh?: boolean
  /** the fade is over (or was cancelled): the page stops asking for it */
  onEntered?: () => void
  mustRebuy: boolean
  canTopUp: boolean
  /** a request is in flight: Next hand does nothing */
  busy: boolean
  /** `topUp` is the checkbox's value */
  onNext: (topUp: boolean) => void
  onAnalyse: (handId: number) => void
  shortcutsOn: boolean
  /** the checkbox is lifted so `N` can read it */
  topUp: boolean
  onTopUp: (on: boolean) => void
}

/**
 * In place of the action panel when the hand is over: one line of result (with the hands at a
 * showdown, and who took each pot at 5-max), Next hand, Analyse.
 */
export const HandOverPanel = forwardRef<HTMLButtonElement, HandOverPanelProps>(
  function HandOverPanel(
    {
      hand,
      fresh = false,
      onEntered,
      mustRebuy,
      canTopUp,
      busy,
      onNext,
      onAnalyse,
      shortcutsOn,
      topUp,
      onTopUp,
    },
    nextRef,
  ) {
    // the fade-up marker: set once from `fresh`, cleared when its animation ends or is cancelled,
    // so a hidden page shown again replays nothing (never set under reduced motion: no animation
    // would end to clear it)
    const [entering, setEntering] = useState(
      () => fresh && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches !== true,
    )
    const entered = () => {
      setEntering(false)
      onEntered?.()
    }
    const outcome = hand.outcome
    const showdown = outcome?.showdown
    const fiveMax = hand.table.table_size === 5
    return (
      <section className={styles.over} aria-label="Hand over">
        <div className={styles.overLine}>
          {outcome && (
            <p
              className={styles.result}
              role="status"
              data-enter={entering ? '' : undefined}
              onAnimationEnd={(e: AnimationEvent<HTMLElement>) => {
                if (e.target === e.currentTarget) entered()
              }}
              // React has no prop for animationcancel
              ref={(node) => {
                if (!node) return
                const onCancel = (e: Event) => {
                  if (e.target === node) entered()
                }
                node.addEventListener('animationcancel', onCancel)
                return () => node.removeEventListener('animationcancel', onCancel)
              }}
            >
              <span className={styles.resultText}>
                {fiveMax
                  ? resultLine5(outcome, heroFolded(hand.table.history))
                  : resultLine(outcome)}
              </span>
              {showdown && (
                <>
                  {/* a hidden full stop keeps the live region from reading as one run-on sentence */}
                  <span className={utilities.srOnly}>.</span>{' '}
                  <span className={styles.resultMeta}>
                    You: {showdown.hero_hand}, Villain: {showdown.villain_hand}
                  </span>
                </>
              )}
            </p>
          )}
          {fiveMax && outcome && (
            <ul className={styles.awards} aria-label="Pots">
              {awardLines(outcome, hand.table.seats).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
        <div className={styles.actions}>
          <Button
            ref={nextRef}
            variant="primary"
            busy={busy}
            kbd={shortcutsOn ? 'N' : undefined}
            // the page's own focus target: App leaves it alone after a navigation
            data-primary-focus=""
            onClick={() => onNext(topUp)}
            {...(shortcutsOn ? { 'data-shortcut': 'next', 'aria-keyshortcuts': 'N' } : {})}
          >
            {mustRebuy ? 'Rebuy and deal' : 'Next hand'}
          </Button>
          {!fiveMax && hand.decision_count > 0 && (
            <Button variant="secondary" onClick={() => onAnalyse(hand.id)}>
              Analyse this hand
            </Button>
          )}
          {canTopUp && (
            <label className={styles.topUp}>
              <input type="checkbox" checked={topUp} onChange={(e) => onTopUp(e.target.checked)} />
              Top up to 100 bb
            </label>
          )}
        </div>
      </section>
    )
  },
)
