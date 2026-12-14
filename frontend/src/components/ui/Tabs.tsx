import type { CSSProperties, KeyboardEvent, ReactNode, Ref, RefAttributes } from 'react'
import { forwardRef, useId, useImperativeHandle, useRef, useState } from 'react'
import styles from './ui.module.css'

export interface TabsHandle<T extends string = string> {
  /** focus the given tab, or the selected one */
  focus: (id?: T) => void
}

export interface TabsProps<T extends string> {
  label: string
  tabs: { id: T; label: string }[]
  selected: T
  onSelect: (id: T) => void
  panel: (id: T) => ReactNode
  className?: string
}

function TabsInner<T extends string>(
  { label, tabs, selected, onSelect, panel, className }: TabsProps<T>,
  handleRef: Ref<TabsHandle<T>>,
) {
  const baseId = useId()
  const tabRefs = useRef<Partial<Record<string, HTMLButtonElement | null>>>({})
  // a panel fades in only when the selection changes, never when a hidden page is shown again
  const [seen, setSeen] = useState(selected)
  const [fading, setFading] = useState<T | null>(null)
  if (seen !== selected) {
    setSeen(selected)
    setFading(selected)
  }

  useImperativeHandle(handleRef, () => ({
    focus: (id) => tabRefs.current[id ?? selected]?.focus({ preventScroll: true }),
  }))

  const at = Math.max(
    0,
    tabs.findIndex((t) => t.id === selected),
  )

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let next: number
    if (e.key === 'ArrowRight') next = (at + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (at - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    else return
    e.preventDefault()
    const id = tabs[next]!.id
    onSelect(id)
    tabRefs.current[id]?.focus()
  }

  const listStyle = { '--tab-index': at, '--tab-count': tabs.length } as CSSProperties

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={label}
        className={styles.tabList}
        style={listStyle}
        onKeyDown={onKeyDown}
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[t.id] = el
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${t.id}`}
            aria-selected={t.id === selected}
            aria-controls={`${baseId}-panel-${t.id}`}
            tabIndex={t.id === selected ? 0 : -1}
            className={styles.tab}
            onClick={() => onSelect(t.id)}
          >
            {t.label}
          </button>
        ))}
        <span className={styles.tabIndicator} aria-hidden="true" />
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${baseId}-panel-${t.id}`}
          aria-labelledby={`${baseId}-tab-${t.id}`}
          hidden={t.id !== selected}
          tabIndex={t.id === selected ? 0 : undefined}
          className={styles.tabPanel}
          data-fade={t.id === fading ? '' : undefined}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget) setFading((f) => (f === t.id ? null : f))
          }}
          // a page hidden mid-fade cancels it instead of ending it; React has no prop for that
          ref={(node) => {
            if (!node) return
            const onCancel = (e: Event) => {
              if (e.target === node) setFading((f) => (f === t.id ? null : f))
            }
            node.addEventListener('animationcancel', onCancel)
            return () => node.removeEventListener('animationcancel', onCancel)
          }}
        >
          {t.id === selected && panel(t.id)}
        </div>
      ))}
    </div>
  )
}

/** WAI-ARIA tabs with a brass indicator that slides under the selected tab. */
export const Tabs = forwardRef(TabsInner) as <T extends string>(
  props: TabsProps<T> & RefAttributes<TabsHandle<T>>,
) => ReturnType<typeof TabsInner>
