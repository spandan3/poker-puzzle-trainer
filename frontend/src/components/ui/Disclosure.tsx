import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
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
  const lastOpen = useRef(defaultOpen)
  return (
    <details
      className={[styles.disclosure, className].filter(Boolean).join(' ')}
      open={defaultOpen || undefined}
      onToggle={(e) => {
        // the browser queues a toggle for an initially open details: only a real change fades
        const open = e.currentTarget.open
        if (open === lastOpen.current) return
        lastOpen.current = open
        setFresh(open)
      }}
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
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget) setFresh(false)
        }}
        // a page hidden mid-fade cancels it instead of ending it; React has no prop for that
        ref={(node) => {
          if (!node) return
          const onCancel = (e: Event) => {
            if (e.target === node) setFresh(false)
          }
          node.addEventListener('animationcancel', onCancel)
          return () => node.removeEventListener('animationcancel', onCancel)
        }}
      >
        {children}
      </div>
    </details>
  )
}
