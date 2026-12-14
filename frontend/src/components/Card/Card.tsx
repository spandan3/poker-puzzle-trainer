import { useId, useState, type AnimationEvent, type CSSProperties } from 'react'
import { cardName, parseCard, rankGlyph } from '../../lib/cards'
import styles from './Card.module.css'
import { SuitShape } from './suits'

export type CardSize = 'sm' | 'md' | 'lg'

export interface CardProps {
  /** A card code such as "Th", or `null` for an unknown card (an empty slot unless face down). */
  card: string | null
  faceDown?: boolean
  size?: CardSize
  /** Delay before the deal-in animation; no animation when omitted. */
  dealDelayMs?: number
  /** Turn face up with a flip (Villain's cards on reveal). */
  flip?: boolean
  className?: string
}

// The card is drawn in a 100×140 box (5:7, the poker-card ratio).
const W = 100
const H = 140
const RADIUS = 8

export function Card({
  card,
  faceDown = false,
  size = 'md',
  dealDelayMs,
  flip = false,
  className,
}: CardProps) {
  // The markers drive one-shot animations: set from the props, cleared when the element's own
  // animation ends, so a card shown again (a `hidden` page revealed) never replays.
  const [dealing, setDealing] = useState(dealDelayMs !== undefined)
  const [flipping, setFlipping] = useState(flip)
  const [seenDelay, setSeenDelay] = useState(dealDelayMs)
  const [seenFlip, setSeenFlip] = useState(flip)
  if (dealDelayMs !== seenDelay) {
    setSeenDelay(dealDelayMs)
    setDealing(dealDelayMs !== undefined)
  }
  if (flip !== seenFlip) {
    setSeenFlip(flip)
    if (flip) setFlipping(true)
  }
  const onAnimationEnd = (e: AnimationEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return
    setDealing(false)
    setFlipping(false)
  }
  // under reduced motion no animation runs, so no `animationend` would clear a marker: set none
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  const common = {
    className: [styles.card, className].filter(Boolean).join(' '),
    'data-size': size,
    'data-dealing': dealing && !still ? 'true' : undefined,
    'data-flip': flipping && flip && !faceDown && card !== null && !still ? 'true' : undefined,
    style:
      dealing && !still && dealDelayMs !== undefined
        ? ({ animationDelay: `${dealDelayMs}ms` } as CSSProperties)
        : undefined,
    onAnimationEnd,
    // a page hidden mid-animation cancels it instead of ending it; React has no prop for that
    ref: (node: HTMLElement | null) => {
      if (!node) return
      const onCancel = (e: Event) => {
        if (e.target === node) {
          setDealing(false)
          setFlipping(false)
        }
      }
      node.addEventListener('animationcancel', onCancel)
      return () => node.removeEventListener('animationcancel', onCancel)
    },
  }

  if (faceDown) {
    return (
      <span {...common} role="img" aria-label="face-down card" data-face="down">
        <CardBack />
      </span>
    )
  }

  if (card === null) {
    return (
      <span {...common} aria-hidden="true" data-face="empty">
        <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} focusable="false">
          <rect className={styles.slot} x="2" y="2" width={W - 4} height={H - 4} rx={RADIUS} />
        </svg>
      </span>
    )
  }

  const { rank, suit } = parseCard(card)
  const colour = suit === 'h' || suit === 'd' ? 'red' : 'black'
  const glyph = rankGlyph(rank)
  const wide = glyph.length > 1
  return (
    <span
      {...common}
      role="img"
      aria-label={cardName(card)}
      data-face="up"
      data-suit={suit}
      data-rank={rank}
      data-colour={colour}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} focusable="false" aria-hidden="true">
        <rect
          className={styles.face}
          x="0.75"
          y="0.75"
          width={W - 1.5}
          height={H - 1.5}
          rx={RADIUS}
        />
        <g className={styles.ink}>
          <text
            className={styles.rank}
            x="9"
            y="47"
            fontSize={wide ? 44 : 50}
            letterSpacing={wide ? -4 : undefined}
          >
            {glyph}
          </text>
          <svg
            x="44"
            y="76"
            width="48"
            height="56"
            viewBox="0 0 100 100"
            preserveAspectRatio="xMaxYMax meet"
          >
            <SuitShape suit={suit} />
          </svg>
        </g>
      </svg>
    </span>
  )
}

function CardBack() {
  const patternId = `card-back-${useId().replace(/[^\w-]/g, '')}`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} focusable="false" aria-hidden="true">
      <defs>
        <pattern
          id={patternId}
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path className={styles.backLattice} d="M0 0 H10 M0 0 V10" />
          <circle className={styles.backDot} cx="5" cy="5" r="1.2" />
        </pattern>
      </defs>
      <rect
        className={styles.backFrame}
        x="0.75"
        y="0.75"
        width={W - 1.5}
        height={H - 1.5}
        rx={RADIUS}
      />
      <rect className={styles.backField} x="7" y="7" width={W - 14} height={H - 14} rx="4" />
      <rect x="7" y="7" width={W - 14} height={H - 14} rx="4" fill={`url(#${patternId})`} />
      <rect
        className={styles.backInnerLine}
        x="11"
        y="11"
        width={W - 22}
        height={H - 22}
        rx="2.5"
      />
      <path className={styles.backEmblem} d="M50 52 L66 70 L50 88 L34 70 Z" />
      <path className={styles.backEmblemInner} d="M50 61 L58 70 L50 79 L42 70 Z" />
    </svg>
  )
}
