import { useCallback, useState } from 'react'
import type { AnimationEvent } from 'react'
import type { Page } from './page'

/**
 * The page fade. A page fades up once when the user navigates to it: `enterProps(page)` gives the
 * root of that page a `data-entering` marker, removed on `animationend` and on `animationcancel`
 * (a page hidden mid-fade cancels its animation instead of ending it). The first page at load, a
 * re-render and a page that is not the one navigated to get no marker, so nothing replays.
 */
export function usePageEnter(page: Page) {
  const [seen, setSeen] = useState(page)
  const [entering, setEntering] = useState<Page | null>(null)
  if (page !== seen) {
    setSeen(page)
    setEntering(page)
  }
  const enterProps = useCallback(
    (mine: Page) => {
      const clear = () => setEntering((now) => (now === mine ? null : now))
      return {
        'data-entering': entering === mine ? '' : undefined,
        onAnimationEnd: (e: AnimationEvent<HTMLElement>) => {
          if (e.target === e.currentTarget) clear()
        },
        // React has no prop for animationcancel
        ref: (node: HTMLElement | null) => {
          if (!node) return
          const onCancel = (e: Event) => {
            if (e.target === node) clear()
          }
          node.addEventListener('animationcancel', onCancel)
          return () => node.removeEventListener('animationcancel', onCancel)
        },
      }
    },
    [entering],
  )
  return enterProps
}

/** What `enterProps(page)` returns: spread onto a page's root element. */
export type PageEnterProps = ReturnType<ReturnType<typeof usePageEnter>>
