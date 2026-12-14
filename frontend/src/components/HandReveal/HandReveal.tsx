import type { AttemptResult, PuzzleView } from '../../api/types'
import { heroFolded, showdownLine } from '../../lib/result'
import { Card } from '../Card/Card'
import styles from './HandReveal.module.css'

export interface HandRevealProps {
  view: PuzzleView
  result: AttemptResult
}

/** The label once: a description that opens with it ("Tight and solid") carries it in bold. */
function profileText(label: string, description: string) {
  const own = description.toLowerCase().startsWith(label.toLowerCase())
  return (
    <>
      <span className={styles.profile}>{own ? description.slice(0, label.length) : label}</span>{' '}
      <span className={styles.muted}>{own ? description.slice(label.length) : description}</span>
    </>
  )
}

/**
 * The Hand tab: Villain's cards and profile, the board (the sampled run-out unless Hero folded),
 * the showdown and the simplifications (the judged-on-range note is in the summary card). This is puzzle-specific
 * reveal data, not a Decision component.
 */
export function HandReveal({ view, result }: HandRevealProps) {
  const { reveal, simplifications } = result
  const folded = heroFolded(result)
  const board = folded ? view.board : reveal.runout
  return (
    <div className={styles.hand}>
      <div className={styles.cols}>
        <section className={styles.block}>
          <h3 className={styles.heading}>Villain</h3>
          <div className={styles.cards} role="group" aria-label="Villain's hand">
            {reveal.villain_cards.map((c) => (
              <Card key={c} card={c} size="md" />
            ))}
          </div>
          <p className={styles.profileLine}>
            {profileText(reveal.profile.label, reveal.profile.description)}
          </p>
        </section>

        <section className={styles.block}>
          {board.length > 0 ? (
            <>
              <h3 className={styles.heading}>{folded ? 'Board' : 'Run-out'}</h3>
              <div
                className={styles.cards}
                role="group"
                aria-label={folded ? 'Board at the decision' : 'Run-out'}
              >
                {board.map((c) => (
                  <Card key={c} card={c} size="md" />
                ))}
              </div>
            </>
          ) : (
            <p className={styles.muted}>No board cards: you folded pre-flop.</p>
          )}
          <p className={styles.showdown}>{showdownLine(result)}</p>
        </section>
      </div>

      {simplifications.length > 0 && (
        <section className={styles.block}>
          <h3 className={styles.heading}>Simplifications</h3>
          <ul className={styles.list} aria-label="Simplifications">
            {simplifications.map((s) => (
              <li key={s.code}>{s.text}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
