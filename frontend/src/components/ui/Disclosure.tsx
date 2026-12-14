import type { ReactNode } from 'react'
import { useState } from 'react'
import styles from './ui.module.css'

export interface DisclosureProps {
  summary: ReactNode
  defaultOpen?: boolean
  children: ReactNode
  className?: string
}

/** A native details/summary with a rotating chevron; the content fades in when opened. */
export function Disclosure({ summary, defaultOpen = false, children, className }: DisclosureProps) {
  const [fresh, setFresh] = useState(false)
  return (
    <details
      className={[styles.disclosure, className].filter(Boolean).join(' ')}
      open={defaultOpen || undefined}
      onToggle={(e) => setFresh(e.currentTarget.open)}
    >
      <summary className={styles.disclosureSummary}>
        <svg className={styles.disclosureChevron} viewBox="0 0 12 12" aria-hidden="true">
          <path
            d="M4 2l4 4-4 4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {summary}
      </summary>
      <div
        className={styles.disclosureBody}
        data-fade={fresh ? '' : undefined}
        onAnimationEnd={() => setFresh(false)}
      >
        {children}
      </div>
    </details>
  )
}
