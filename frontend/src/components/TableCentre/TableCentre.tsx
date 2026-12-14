import { useState, type AnimationEvent } from 'react'
import { cardName } from '../../lib/cards'
import { formatBb, formatPct } from '../../lib/format'
import type { Award } from '../../lib/play'
import { awardText } from '../../lib/play'
import { Card } from '../Card/Card'
import styles from './TableCentre.module.css'
import utilities from '../../styles/utilities.module.css'

export interface TableCentreProps {
  /** Dealt board cards (0 to 5). */
  board: string[]
  /** The pot in chips, including bets in front of the seats. */
  potChips: number
  /**
   * The pots in chips, main first (a frame's `pots`). With more than one, the label names the
   * main and side pots instead of the total.
   */
  pots?: number[]
  potOdds: number | null
  showPotOdds: boolean
  /**
   * Board cards from this index slide in (staggered by `dealStaggerMs` after `dealBaseMs`):
   * 0 on a new puzzle, the dealt count when the run-out is revealed. No animation when omitted.
   */
  dealFrom?: number
  dealBaseMs?: number
  dealStaggerMs?: number
  /**
   * A finished hand, once its reveal is over: the pot label names who takes the pot
   * ("Villain takes the 1.5 bb pot") from the API's awarded pot. Omitted while a hand runs or is revealed.
   */
  award?: Award
}

const SLOTS = 5

/** "Pot 24 bb", or with side pots "Main 24 bb, Side 8 bb" ("Side 1 8 bb, Side 2 4 bb" for two). */
export function potText(potChips: number, pots?: number[]): string {
  if (!pots || pots.length < 2) return `Pot ${formatBb(potChips)}`
  const [main, ...sides] = pots
  const side = sides.map(
    (chips, i) => `Side ${sides.length > 1 ? `${i + 1} ` : ''}${formatBb(chips)}`,
  )
  return [`Main ${formatBb(main!)}`, ...side].join(', ')
}

/** Board, pot and pot odds, sized to fit the centre budget of the table (22em × 10em). */
export function TableCentre({
  board,
  potChips,
  pots,
  potOdds,
  showPotOdds,
  dealFrom,
  dealBaseMs = 0,
  dealStaggerMs = 60,
  award,
}: TableCentreProps) {
  const slots: (string | null)[] = [
    ...board,
    ...Array<null>(Math.max(0, SLOTS - board.length)).fill(null),
  ]
  const summary = board.length > 0 ? board.map(cardName).join(', ') : 'no cards yet'
  // The pot bumps once when it grows within a hand: set from the change, cleared when the
  // animation ends or is cancelled (a hidden page), so it never replays. A smaller pot or a
  // shorter board is a new hand.
  const [bump, setBump] = useState(false)
  const [seen, setSeen] = useState({ potChips, boardLength: board.length })
  if (seen.potChips !== potChips || seen.boardLength !== board.length) {
    setSeen({ potChips, boardLength: board.length })
    if (potChips > seen.potChips && board.length >= seen.boardLength) setBump(true)
    else setBump(false)
  }
  const pct = potOdds !== null && showPotOdds ? formatPct(potOdds) : null
  return (
    <div className={styles.centre} data-centre-budget="">
      <span className={utilities.srOnly}>Board: {summary}</span>
      <div className={styles.board} aria-hidden="true">
        {slots.map((card, i) => (
          <Card
            // keyed by card, so a slot that gets a card re-mounts and slides in
            key={card ?? `slot-${i}`}
            card={card}
            size="md"
            dealDelayMs={
              card !== null && dealFrom !== undefined && i >= dealFrom
                ? dealBaseMs + (i - dealFrom) * dealStaggerMs
                : undefined
            }
          />
        ))}
      </div>
      <p
        key={award ? `award-${award.potChips}` : (pots ?? [potChips]).join('-')}
        className={styles.pot}
        data-fade=""
        data-bump={bump ? 'true' : undefined}
        data-testid="pot-label"
        onAnimationEnd={(e: AnimationEvent<HTMLElement>) => {
          if (e.target === e.currentTarget) setBump(false)
        }}
        // a page hidden mid-animation cancels it instead of ending it; React has no prop for that
        ref={(node) => {
          if (!node) return
          const onCancel = (e: Event) => {
            if (e.target === node) setBump(false)
          }
          node.addEventListener('animationcancel', onCancel)
          return () => node.removeEventListener('animationcancel', onCancel)
        }}
      >
        {award ? awardText(award) : potText(potChips, pots)}
      </p>
      {pct !== null && <p className={styles.odds}>Pot odds: call needs {pct} equity</p>}
    </div>
  )
}
