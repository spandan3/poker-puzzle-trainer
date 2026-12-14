import { useEffect, useId, useRef, useState } from 'react'
import type { AnimationEvent, ReactNode } from 'react'
import type { ActionLogEntry, HeadsUpTable } from '../../api/types'
import { nowrapUnits } from '../../lib/format'
import { groupHistory, STREET_LABELS } from '../../lib/history'
import type { SeatLog } from '../../lib/history'
import { Card } from '../Card/Card'
import styles from './HistoryPanel.module.css'
import utilities from '../../styles/utilities.module.css'

export interface HistoryPanelProps {
  view: HeadsUpTable
  /** Hero's submitted action: shown in place of "Hero to act" once the puzzle is answered. */
  answer?: ActionLogEntry
  /** Who the last street waits for (default Hero); `null` once the hand is over. */
  toAct?: 'hero' | 'villain' | null
  /** A new value (the puzzle's id) scrolls the panel back to the end, whatever else is equal. */
  resetKey?: string | number
  /** A table with several bots: who took each entry and who is next (names, not Hero / Villain). */
  seatLog?: SeatLog
  className?: string
}

/**
 * Lines that arrived since the previous render, for the fade-up. A line's key is its street and
 * place in it. The first render, a new `resetKey` and a history that got shorter (another hand)
 * mark nothing; a re-render with the same lines marks nothing either.
 */
function useNewLines(keys: string[], resetKey: string | number | undefined) {
  const signature = keys.join('|')
  const [prev, setPrev] = useState({ signature, keys, resetKey })
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set())
  if (prev.signature !== signature || prev.resetKey !== resetKey) {
    setPrev({ signature, keys, resetKey })
    const known = new Set(prev.keys)
    const appended =
      prev.resetKey === resetKey && keys.length >= prev.keys.length
        ? keys.filter((k) => !known.has(k))
        : []
    const alive = new Set(keys)
    setFresh(new Set([...fresh, ...appended].filter((k) => alive.has(k))))
  }
  const clear = (key: string) =>
    setFresh((now) => {
      if (!now.has(key)) return now
      const next = new Set(now)
      next.delete(key)
      return next
    })
  return { isNew: (key: string) => fresh.has(key), clear }
}

/** One log line. `data-new` runs the fade-up once: cleared when it ends or is cancelled. */
function Line({
  actor,
  isNew,
  onDone,
  children,
}: {
  actor: string
  isNew: boolean
  onDone: () => void
  children: ReactNode
}) {
  return (
    <li
      className={styles.entry}
      data-actor={actor}
      data-new={isNew ? 'true' : undefined}
      onAnimationEnd={(e: AnimationEvent<HTMLLIElement>) => {
        if (e.target === e.currentTarget) onDone()
      }}
      // React has no prop for animationcancel (a page shown again after `hidden` cancels it)
      ref={(node) => {
        if (!node) return
        const onCancel = (e: Event) => {
          if (e.target === node) onDone()
        }
        node.addEventListener('animationcancel', onCancel)
        return () => node.removeEventListener('animationcancel', onCancel)
      }}
    >
      {children}
    </li>
  )
}

/**
 * The hand so far, street by street, ending with "Hero to act". `view` is any table: a puzzle's,
 * Play's current hand (cut to what the reveal has shown) or, beside a Play analysis, the
 * `review.view` of the step picked (the hand up to that decision, with `toAct` "hero").
 */
export function HistoryPanel({
  view,
  answer,
  toAct,
  resetKey,
  seatLog,
  className,
}: HistoryPanelProps) {
  const base = useId()
  const sections = groupHistory(view, answer, toAct, seatLog)
  const lineKey = (street: string, i: number) => `${street}:${i}`
  const newLines = useNewLines(
    sections.flatMap((section) => section.entries.map((_, i) => lineKey(section.street, i))),
    resetKey,
  )
  const panelRef = useRef<HTMLElement>(null)
  const answered = answer !== undefined
  // A long history scrolls inside the panel (the table screens give it a fixed height). Start at
  // the end, so the latest action and who acts next are on show; the heading scrolls away.
  useEffect(() => {
    const panel = panelRef.current
    if (panel && panel.scrollHeight > panel.clientHeight) panel.scrollTop = panel.scrollHeight
  }, [resetKey, view.history.length, view.street, answered, toAct])
  return (
    <aside
      ref={panelRef}
      className={[styles.panel, className].filter(Boolean).join(' ')}
      aria-labelledby={`${base}-title`}
    >
      <h2 id={`${base}-title`} className={utilities.srOnly}>
        Action
      </h2>
      {sections.map((section) => {
        const label = STREET_LABELS[section.street]
        const headingId = `${base}-${section.street}`
        return (
          <section
            key={section.street}
            className={styles.street}
            aria-labelledby={headingId}
            data-street={section.street}
          >
            <div className={styles.streetHead}>
              <h3 id={headingId} className={styles.streetName}>
                {label}
              </h3>
              {section.board.length > 0 && (
                <span className={styles.board}>
                  {section.board.map((card) => (
                    <Card key={card} card={card} size="sm" className={styles.card} />
                  ))}
                </span>
              )}
            </div>
            {section.entries.length > 0 ? (
              <ol className={styles.list} aria-label={`${label} actions`}>
                {section.entries.map((item, i) => (
                  <Line
                    key={i}
                    actor={item.actor}
                    isNew={newLines.isNew(lineKey(section.street, i))}
                    onDone={() => newLines.clear(lineKey(section.street, i))}
                  >
                    <span className={styles.who}>
                      <span className={styles.dot} aria-hidden="true" />
                      <span className={styles.name}>
                        {item.name ?? (item.actor === 'hero' ? 'Hero' : 'Villain')}
                      </span>
                      <span className={styles.position}>{item.position}</span>
                    </span>
                    <span className={styles.text}>{nowrapUnits(item.text)}</span>
                  </Line>
                ))}
              </ol>
            ) : (
              !section.answer && !section.ranOut && <p className={styles.none}>No action yet</p>
            )}
            {section.answer && (
              <p className={styles.answer} data-actor="hero">
                <span className={styles.who}>
                  <span className={styles.dot} aria-hidden="true" />
                  <span className={styles.name}>Hero</span>
                  <span className={styles.position}>{section.answer.position}</span>
                </span>
                <span className={styles.text}>{nowrapUnits(section.answer.text)}</span>
                <span className={styles.yours}>your answer</span>
              </p>
            )}
            {section.toAct && (
              <p className={styles.toAct}>
                <span className={styles.toActDot} aria-hidden="true" />
                {section.toActName !== undefined
                  ? section.toAct === 'hero'
                    ? 'Your turn'
                    : `${section.toActName} to act`
                  : `${section.toAct === 'hero' ? 'Hero' : 'Villain'} to act`}
              </p>
            )}
          </section>
        )
      })}
    </aside>
  )
}
