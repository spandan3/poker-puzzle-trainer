import { useEffect, useId, useState, type AnimationEvent } from 'react'
import { formatBb } from '../../lib/format'
import type { SeatInfo, SeatProfile } from '../../lib/seats'
import { useFadeOnChange } from '../../lib/useFadeOnChange'
import { Card } from '../Card/Card'
import { ChipStack } from './ChipStack'
import styles from './Seat.module.css'
import utilities from '../../styles/utilities.module.css'

export interface SeatProps {
  seat: SeatInfo
  className?: string
}

/**
 * A bet that is taken away (the street ended) slides toward the pot before it goes: returns the
 * amount to draw once more, until its animation ends or is cancelled. Nothing under reduced motion.
 */
function useLeavingBet(betChips: number) {
  const [prev, setPrev] = useState(betChips)
  const [leaving, setLeaving] = useState<number | null>(null)
  if (betChips !== prev) {
    setPrev(betChips)
    if (betChips > 0) setLeaving(null)
    else if (prev > 0 && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setLeaving(prev)
    }
  }
  const props = {
    onAnimationEnd: (e: AnimationEvent<HTMLElement>) => {
      if (e.target === e.currentTarget) setLeaving(null)
    },
    ref: (node: HTMLElement | null) => {
      if (!node) return
      const onCancel = (e: Event) => {
        if (e.target === node) setLeaving(null)
      }
      node.addEventListener('animationcancel', onCancel)
      return () => node.removeEventListener('animationcancel', onCancel)
    },
  }
  return [leaving, props] as const
}

export function Seat({ seat, className }: SeatProps) {
  const folded = seat.folded === true
  const allIn = !folded && (seat.allIn ?? seat.stackChips === 0)
  const profile = seat.showProfile ? seat.profile : undefined
  const [ghostChips, ghostProps] = useLeavingBet(seat.betChips)
  const [stackFading, stackFaded] = useFadeOnChange(seat.stackChips)
  return (
    <div
      className={[styles.seat, className].filter(Boolean).join(' ')}
      role="group"
      aria-label={`${seat.name}, ${seat.position}`}
      data-slot={seat.slot}
      data-hero={seat.isHero ? 'true' : undefined}
      data-cards={seat.faceDown ? 'down' : 'up'}
      data-folded={folded ? 'true' : undefined}
    >
      <div className={styles.cards} data-part="cards">
        {seat.cards.map((card, i) => (
          <Card
            key={i}
            card={card}
            faceDown={seat.faceDown}
            size={seat.isHero ? 'lg' : 'md'}
            dealDelayMs={seat.dealDelaysMs?.[i]}
            flip={seat.flip}
            className={styles.card}
          />
        ))}
      </div>

      <div className={styles.plate} data-part="plate">
        <div className={styles.row}>
          <span className={styles.name}>{seat.name}</span>
          <span className={styles.position}>{seat.position}</span>
        </div>
        <div className={styles.row}>
          {allIn ? (
            <span className={styles.allIn}>
              <span className={utilities.srOnly}>Stack 0 bb, </span>All-in
            </span>
          ) : (
            <span
              key={seat.stackChips}
              className={styles.stack}
              data-fade={stackFading ? '' : undefined}
              onAnimationEnd={(e: AnimationEvent<HTMLElement>) => {
                if (e.target === e.currentTarget) stackFaded()
              }}
              // a page hidden mid-fade cancels it instead of ending it; React has no prop for that
              ref={(node) => {
                if (!node) return
                const onCancel = (e: Event) => {
                  if (e.target === node) stackFaded()
                }
                node.addEventListener('animationcancel', onCancel)
                return () => node.removeEventListener('animationcancel', onCancel)
              }}
            >
              <span className={utilities.srOnly}>Stack </span>
              {formatBb(seat.stackChips)}
            </span>
          )}
          {folded && <span className={styles.folded}>Folded</span>}
          {/* a folded seat has no room beside its stack and tag: the badge takes a row of its own */}
          {profile && !folded && <ProfileBadge profile={profile} />}
        </div>
        {profile && folded && (
          <div className={styles.row}>
            <ProfileBadge profile={profile} />
          </div>
        )}
        {seat.isButton && (
          <span className={styles.dealer} role="img" aria-label="Dealer button">
            <span aria-hidden="true">D</span>
          </span>
        )}
      </div>

      {seat.betChips === 0 && ghostChips !== null && (
        <div className={styles.bet} data-leaving="true" aria-hidden="true" {...ghostProps}>
          <ChipStack chips={ghostChips} />
          <span className={styles.betAmount}>{formatBb(ghostChips)}</span>
        </div>
      )}

      {seat.betChips > 0 && (
        <div className={styles.bet} data-part="bet">
          <ChipStack chips={seat.betChips} />
          <span className={styles.betAmount}>
            <span className={utilities.srOnly}>Bet </span>
            {formatBb(seat.betChips)}
          </span>
        </div>
      )}
    </div>
  )
}

/**
 * Villain's profile label, a button described by a tooltip with the one-line tendency. The
 * tooltip opens on hover or focus, stays open while the pointer is over the badge or the tooltip,
 * and closes on Escape, blur or pointer leave (WCAG 1.4.13).
 */
function ProfileBadge({ profile }: { profile: SeatProfile }) {
  const tooltipId = useId()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <span
      className={styles.profile}
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className={styles.profileBadge}
        aria-label={`Profile ${profile.label}`}
        aria-describedby={tooltipId}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        {profile.label}
      </button>
      <span
        className={styles.tooltip}
        role="tooltip"
        id={tooltipId}
        data-state={open ? 'open' : 'closed'}
      >
        {profile.description}
      </span>
    </span>
  )
}
