import { useState } from 'react'
import type { StatsView } from '../../api/types'
import { formatEvBb } from '../../lib/format'
import { seenThisLoad } from '../../lib/onceFlag'
import { deltaText, pct, plural, pts, rollingWindowOf } from '../../lib/stats'
import { useCountUp } from '../../lib/useCountUp'
import styles from './Progress.module.css'
import utilities from '../../styles/utilities.module.css'

export interface StatTilesProps {
  stats: StatsView
}

interface Tile {
  id: string
  label: string
  /** the number the figure counts up to; `null` shows a dash */
  target: number | null
  /** the figure as text, unit included: used for each frame and for the final value */
  format: (n: number) => string
  note: string | null
  /** a tone for the note (the change against the window before) */
  tone?: 'good' | 'bad' | 'neutral'
}

// The headline values are averaged over the API's `rolling_window` (the `*_last50` names are only
// names): every note takes the window from there, as the trend charts do.
function tiles({ headline, streak, days, rolling_window }: StatsView): Tile[] {
  const n = rollingWindowOf(rolling_window)
  const last = n === null ? 'recent' : `last ${n}`
  const ev = headline.ev_lost_bb_last50
  const prev = headline.ev_lost_bb_prev50
  const delta = deltaText(ev, prev, n)
  const whole = (x: number) => String(Math.round(x))
  return [
    {
      id: 'ev',
      label: 'EV lost per decision',
      target: ev,
      format: formatEvBb,
      note: delta?.text ?? `${last} puzzles`,
      // the same rounded difference as the text: "same as the N before" is never coloured
      tone: delta?.tone,
    },
    {
      id: 'accuracy',
      label: 'Accuracy',
      target: headline.accuracy_last50,
      format: pct,
      note: `Best or Fine, ${last}`,
    },
    {
      id: 'equity',
      label: 'Equity error',
      target: headline.equity_error_last50,
      format: pts,
      note: `average, ${last}`,
    },
    {
      id: 'range',
      label: 'Range-read error',
      target: headline.range_read_error_last50,
      format: pts,
      note: headline.range_read_error_last50 === null ? 'no range reads yet' : `average, ${last}`,
    },
    {
      id: 'streak',
      label: 'Streak',
      target: streak.current,
      format: whole,
      note: `best ${streak.best}`,
    },
    {
      id: 'today',
      label: 'Today',
      target: days.today,
      format: (x) => `${Math.round(x)} / ${days.goal}`,
      note: `${days.current_streak}-day streak`,
    },
  ]
}

/** "1.44 bb" -> the number and its unit, so the unit can sit smaller and muted beside it. */
function splitUnit(text: string): { number: string; unit: string } {
  const m = /^(.*?)\s*(bb|pts|%|\/ \d+)$/.exec(text)
  return m ? { number: m[1]!, unit: m[2]! } : { number: text, unit: '' }
}

/**
 * One figure. The count-up frames are for the eye (aria-hidden); the final value is always in the
 * accessible text, so a screen reader never reads a half-counted number.
 */
function Figure({ tile, animate }: { tile: Tile; animate: boolean }) {
  const shown = useCountUp(tile.target ?? 0, {
    format: tile.format,
    animate: animate && tile.target !== null,
  })
  const final = tile.target === null ? '—' : tile.format(tile.target)
  const { number, unit } = splitUnit(tile.target === null ? '—' : shown)
  return (
    <span className={styles.figureValue}>
      <span aria-hidden="true" data-testid="figure-shown">
        {number}
        {unit && <span className={styles.figureUnit}>{unit}</span>}
      </span>
      <span className={utilities.srOnly} data-testid="figure-final">
        {final}
      </span>
    </span>
  )
}

/** The totals line and a row of headline figures (the last `rolling_window` first attempts unless noted). */
export function StatTiles({ stats }: StatTilesProps) {
  // the figures count up on the first visit of a page load, decided once at mount
  const [animate] = useState(() => !seenThisLoad('progress-figures'))
  return (
    <section aria-labelledby="summary-title" className={styles.summary}>
      <h3 id="summary-title" className={utilities.srOnly}>
        Summary
      </h3>
      <p className={styles.totals} data-testid="progress-totals">
        {plural(stats.totals.first_attempts, 'puzzle')} answered,{' '}
        {plural(stats.totals.retries, 'practice attempt')}
      </p>
      <ul className={styles.figures}>
        {tiles(stats).map((t) => (
          <li key={t.id} className={styles.figure} data-testid={`tile-${t.id}`}>
            <span className={styles.figureLabel} data-label="">
              {t.label}
            </span>
            <Figure tile={t} animate={animate} />
            {t.note !== null && (
              <span className={styles.figureNote} data-tone={t.tone}>
                {t.note}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
