import { useId, useState } from 'react'
import type { BreakdownRow, StatsView } from '../../api/types'
import { bb2 } from '../../lib/format'
import { pct, pts } from '../../lib/stats'
import { Panel, Tabs } from '../ui'
import styles from './Progress.module.css'

type TabId = 'street' | 'action' | 'profile'

const TABS: { id: TabId; label: string }[] = [
  { id: 'street', label: 'Street' },
  { id: 'action', label: 'Action' },
  { id: 'profile', label: 'Villain' },
]

export interface BreakdownsProps {
  breakdowns: StatsView['breakdowns']
}

function BreakdownTable({ rows, first }: { rows: BreakdownRow[]; first: string }) {
  if (rows.length === 0) return <p className={styles.hint}>No puzzles yet.</p>
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{first}</th>
            <th scope="col" className={styles.num}>
              Puzzles
            </th>
            <th scope="col" className={styles.num}>
              Accuracy
            </th>
            <th scope="col" className={styles.num}>
              EV lost
            </th>
            <th scope="col" className={styles.num}>
              Equity error
            </th>
            <th scope="col" className={styles.num}>
              Best
            </th>
            <th scope="col" className={styles.num}>
              Fine
            </th>
            <th scope="col" className={styles.num}>
              Mistake
            </th>
            <th scope="col" className={styles.num}>
              Blunder
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">{r.label}</th>
              <td className={styles.num}>{r.count}</td>
              <td className={styles.num}>{pct(r.accuracy)}</td>
              <td className={styles.num}>{bb2(r.ev_lost_bb_avg)}</td>
              <td className={styles.num}>{pts(r.equity_error_avg)}</td>
              <td className={styles.num}>{r.verdicts.best}</td>
              <td className={styles.num}>{r.verdicts.fine}</td>
              <td className={styles.num}>{r.verdicts.mistake}</td>
              <td className={styles.num}>{r.verdicts.blunder}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Accuracy by street, by action and by Villain profile, as WAI-ARIA tabs (rows in the API's order). */
export function Breakdowns({ breakdowns }: BreakdownsProps) {
  const titleId = useId()
  const [selected, setSelected] = useState<TabId>('street')
  return (
    <section aria-labelledby={titleId} className={styles.section}>
      <h3 id={titleId} className={styles.sectionTitle}>
        Breakdown
      </h3>
      <Panel>
        <Tabs
          label="Breakdown by"
          tabs={TABS}
          selected={selected}
          onSelect={setSelected}
          panel={(id) => (
            <BreakdownTable rows={breakdowns[id]} first={TABS.find((t) => t.id === id)!.label} />
          )}
        />
      </Panel>
    </section>
  )
}
