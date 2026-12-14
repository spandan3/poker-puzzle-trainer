import { useEffect, useState } from 'react'

export interface CountUpOptions {
  format: (n: number) => string
  /** count up (a fresh result); false shows the final value at once (a stored one) */
  animate: boolean
  durationMs?: number
}

/** The count-up length in ms: the default below, and `--dur-countup` in styles/tokens.css (keep them equal). */
export const COUNT_UP_MS = 700

function reducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

/**
 * A figure that counts up from 0 to `target` once, when the target first appears or changes. It
 * returns `format(target)` at once when `animate` is false or under reduced motion, and its last
 * frame is exactly `format(target)`. A re-render with the same target does not restart it. Show
 * the final value to assistive tech yourself (an accessible label or `srOnly` text): the frames
 * are for the eye only.
 */
export function useCountUp(
  target: number,
  { format, animate, durationMs = COUNT_UP_MS }: CountUpOptions,
): string {
  const run = animate && !reducedMotion()
  // the value of the frame on screen, or null once the count is done
  const [frame, setFrame] = useState<number | null>(run ? 0 : null)
  const [countedFor, setCountedFor] = useState(target)
  if (countedFor !== target) {
    setCountedFor(target)
    setFrame(run ? 0 : null)
  }

  useEffect(() => {
    if (!run) return
    const start = performance.now()
    let id = 0
    const tick = () => {
      const k = Math.min(1, (performance.now() - start) / durationMs)
      if (k >= 1) {
        setFrame(null)
        return
      }
      setFrame(target * (1 - (1 - k) ** 3))
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [target, run, durationMs])

  return run && frame !== null ? format(frame) : format(target)
}
