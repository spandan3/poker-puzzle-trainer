import { useCallback, useState, type AnimationEvent } from 'react'

/**
 * A one-shot "this element just appeared" marker. It is set when `active` turns true after the
 * first render, and cleared when the element's own animation ends or is cancelled, so showing a
 * `hidden` page again or re-rendering replays nothing. Spread `props` on the element.
 */
export function useAppearMarker(active: boolean) {
  const [seen, setSeen] = useState(active)
  const [marked, setMarked] = useState(false)
  if (seen !== active) {
    setSeen(active)
    if (active) setMarked(true)
  }
  const clear = useCallback(() => setMarked(false), [])
  const props = {
    'data-reveal': marked ? '' : undefined,
    onAnimationEnd: (e: AnimationEvent<HTMLElement>) => {
      if (e.target === e.currentTarget) clear()
    },
    // a page hidden mid-animation cancels it instead of ending it; React has no prop for that
    ref: (node: HTMLElement | null) => {
      if (!node) return
      const onCancel = (e: Event) => {
        if (e.target === node) clear()
      }
      node.addEventListener('animationcancel', onCancel)
      return () => node.removeEventListener('animationcancel', onCancel)
    },
  }
  return props
}
