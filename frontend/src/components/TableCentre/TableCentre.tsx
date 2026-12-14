import { useState, type AnimationEvent } from 'react'
import { cardName } from '../../lib/cards'
import { formatBb, formatPct } from '../../lib/format'
import type { Award } from '../../lib/play'
import { awardText } from '../../lib/play'
import type { SeatSlot } from '../../lib/seats'
import { useFadeOnChange } from '../../lib/useFadeOnChange'
import { Card } from '../Card/Card'
import { ChipStack } from '../Seat/ChipStack'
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
  /**
   * The bets in front of the seats, in chips (already part of `potChips`). When they go from some
   * to none with the pot unchanged, the street's bets were collected into the pot: the pot bumps.
   */
  betsChips?: number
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
  /**
   * The seats that took the pot of a finished hand (Play). When they appear (not on the first
   * draw: a hand already over shows no motion), the pot slides to each of them once, after the
   * bump of the hand's last collected bets if there is one.
   */
  potTo?: SeatSlot[]
  /** Board cards dealt after the first draw flip in, in place of dealFrom's slide (Play). */
  flipNew?: boolean
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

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
  betsChips = 0,
  potOdds,
  showPotOdds,
  dealFrom,
  dealBaseMs = 0,
  dealStaggerMs = 60,
  award,
  potTo,
  flipNew = false,
}: TableCentreProps) {
  const slots: (string | null)[] = [
    ...board,
    ...Array<null>(Math.max(0, SLOTS - board.length)).fill(null),
  ]
  const summary = board.length > 0 ? board.map(cardName).join(', ') : 'no cards yet'
  // The pot bumps once when a street's bets are collected into it: the bets in front went from
  // some to none and the pot did not shrink (the pot already counts bets in front, so a bet or a
  // call is not a bump). Set from that change, cleared when the animation ends or is cancelled, so
  // it never replays. A run-out, a smaller pot or a shorter board (a new hand) is no bump.
  // At the end of a hand the last bets are collected too: that bump runs first, then the pot
  // slides to the winners (`slide.waiting` holds the slide until the bump has ended).
  const [bump, setBump] = useState(false)
  const [seen, setSeen] = useState({ potChips, boardLength: board.length, betsChips })
  let bumping = bump
  if (
    seen.potChips !== potChips ||
    seen.boardLength !== board.length ||
    seen.betsChips !== betsChips
  ) {
    setSeen({ potChips, boardLength: board.length, betsChips })
    bumping =
      seen.betsChips > 0 &&
      betsChips === 0 &&
      potChips >= seen.potChips &&
      board.length >= seen.boardLength
    setBump(bumping)
  }
  // The pot slides to the winners once, when they become known; a marker cleared when the
  // slide ends or is cancelled. Nothing under reduced motion.
  const [slide, setSlide] = useState<{ to: SeatSlot[]; waiting: boolean } | null>(null)
  const toKey = potTo?.join(' ') ?? ''
  const [seenTo, setSeenTo] = useState(toKey)
  if (seenTo !== toKey) {
    setSeenTo(toKey)
    setSlide(
      seenTo === '' && potTo && potTo.length > 0 && !reducedMotion()
        ? { to: potTo, waiting: bumping }
        : null,
    )
  }
  const bumpDone = () => {
    setBump(false)
    setSlide((s) => (s?.waiting ? { ...s, waiting: false } : s))
  }
  const slideDone = () => setSlide(null)
  // the first draw's board deals in; a card dealt later flips in (flipNew)
  const [firstBoardLength] = useState(board.length)
  // the pot line is keyed by what it says, so a change re-mounts it and it fades in once
  const potKey = award ? `award-${award.potChips}` : (pots ?? [potChips]).join('-')
  const [potFading, potFaded] = useFadeOnChange(potKey)
  const pct = potOdds !== null && showPotOdds ? formatPct(potOdds) : null
  return (
    <div className={styles.centre} data-centre-budget="">
      <span className={utilities.srOnly}>Board: {summary}</span>
      <div className={styles.board} aria-hidden="true">
        {slots.map((card, i) => {
          const flips = flipNew && card !== null && i >= firstBoardLength
          return (
            <Card
              // keyed by card, so a slot that gets a card re-mounts and slides (or flips) in
              key={card ?? `slot-${i}`}
              card={card}
              size="md"
              dealDelayMs={
                card !== null && !flips && dealFrom !== undefined && i >= dealFrom
                  ? dealBaseMs + (i - dealFrom) * dealStaggerMs
                  : undefined
              }
              flip={flips}
            />
          )
        })}
      </div>
      <div className={styles.potRow}>
        <p
          key={potKey}
          className={styles.pot}
          data-fade={potFading ? '' : undefined}
          data-bump={bump ? 'true' : undefined}
          data-testid="pot-label"
          onAnimationEnd={(e: AnimationEvent<HTMLElement>) => {
            // the fade and the bump run alongside and end on their own
            if (e.target !== e.currentTarget) return
            if ((e.animationName ?? '').includes('fade-update')) potFaded()
            else bumpDone()
          }}
          // a page hidden mid-animation cancels it instead of ending it; React has no prop for that
          ref={(node) => {
            if (!node) return
            const onCancel = (e: Event) => {
              if (e.target !== node) return
              bumpDone()
              potFaded()
            }
            node.addEventListener('animationcancel', onCancel)
            return () => node.removeEventListener('animationcancel', onCancel)
          }}
        >
          {award ? awardText(award) : potText(potChips, pots)}
        </p>
        {slide !== null &&
          !slide.waiting &&
          slide.to.map((slot) => (
            <span
              key={slot}
              className={styles.slide}
              data-to={slot}
              data-testid="pot-slide"
              aria-hidden="true"
              onAnimationEnd={(e: AnimationEvent<HTMLElement>) => {
                if (e.target === e.currentTarget) slideDone()
              }}
              // a page hidden mid-slide cancels it instead of ending it
              ref={(node) => {
                if (!node) return
                const onCancel = (e: Event) => {
                  if (e.target === node) slideDone()
                }
                node.addEventListener('animationcancel', onCancel)
                return () => node.removeEventListener('animationcancel', onCancel)
              }}
            >
              <ChipStack chips={potChips} />
            </span>
          ))}
      </div>
      {pct !== null && <p className={styles.odds}>Pot odds: call needs {pct} equity</p>}
    </div>
  )
}
