import type { ReactNode } from 'react'
import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import type { DecisionData } from '../../lib/decision'
import type { TabsHandle } from '../ui'
import { Tabs } from '../ui'
import { MathsPanel } from './MathsPanel'
import { OptionsTable } from './OptionsTable'
import { RangePanel } from './RangePanel'
import styles from './DecisionDetails.module.css'
import utilities from '../../styles/utilities.module.css'

const TAB_KEY = 'ppt.resultTab.v2'

export type TabId = 'why' | 'options' | 'maths' | 'range' | 'hand'

const TAB_LABELS: Record<TabId, string> = {
  why: 'Why',
  options: 'Options',
  maths: 'Maths',
  range: 'Range',
  hand: 'Hand',
}

export interface DecisionDetailsProps {
  decision: DecisionData
  /** the Why tab's content (the plain-English explanation); no Why tab without it */
  whyTab?: ReactNode
  /** the Hand tab's content (puzzle-specific); no Hand tab without it */
  handTab?: ReactNode
  /** the Range tab is shown only when the "Show Villain's range" setting is on (default off) */
  showRange?: boolean
}

export interface DecisionDetailsHandle {
  /**
   * Scroll the region into view and focus a tab: `tab` when given (selected and stored, as a
   * click would), else the selected one.
   */
  reveal: (tab?: TabId) => void
}

function readTab(): string | null {
  try {
    return window.localStorage.getItem(TAB_KEY)
  } catch {
    return null
  }
}

function writeTab(tab: TabId): void {
  try {
    window.localStorage.setItem(TAB_KEY, tab)
  } catch {
    // storage blocked: the choice lasts for this page only
  }
}

/** (Why,) Options, Maths, (when on) Range and (when given) Hand, as WAI-ARIA tabs. Why opens first when given. */
export const DecisionDetails = forwardRef<DecisionDetailsHandle, DecisionDetailsProps>(
  function DecisionDetails({ decision, whyTab, handTab, showRange = false }, handleRef) {
    const tabIds: TabId[] = [
      ...(whyTab === undefined ? [] : (['why'] as const)),
      'options',
      'maths',
      ...(showRange ? (['range'] as const) : []),
      ...(handTab === undefined ? [] : (['hand'] as const)),
    ]
    const [stored, setStored] = useState(readTab)
    const selected: TabId = tabIds.find((t) => t === stored) ?? tabIds[0]!
    const rootRef = useRef<HTMLElement>(null)
    const tabsRef = useRef<TabsHandle<TabId>>(null)

    const select = (tab: TabId) => {
      setStored(tab)
      writeTab(tab)
    }

    useImperativeHandle(handleRef, () => ({
      reveal: (tab) => {
        const target = tab !== undefined && tabIds.includes(tab) ? tab : selected
        if (target !== selected) select(target)
        else if (tab !== undefined) writeTab(target)
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
        rootRef.current?.scrollIntoView?.({
          block: 'start',
          behavior: reduced ? 'instant' : 'smooth',
        })
        tabsRef.current?.focus(target)
      },
    }))

    const panel = (tab: TabId): ReactNode => {
      switch (tab) {
        case 'why':
          return whyTab
        case 'options':
          return <OptionsTable decision={decision} />
        case 'maths':
          return <MathsPanel decision={decision} />
        case 'range':
          return <RangePanel decision={decision} />
        case 'hand':
          return handTab
      }
    }

    return (
      <section ref={rootRef} className={styles.details} aria-label="Details">
        <h2 className={utilities.srOnly}>Details</h2>
        <Tabs
          ref={tabsRef}
          label="Details"
          tabs={tabIds.map((id) => ({ id, label: TAB_LABELS[id] }))}
          selected={selected}
          onSelect={select}
          panel={panel}
        />
      </section>
    )
  },
)
