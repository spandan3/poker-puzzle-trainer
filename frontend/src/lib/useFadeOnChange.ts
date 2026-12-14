import { useCallback, useState } from 'react'

/**
 * The "value changed" fade of a figure on the table (the pot, a stack). It is a marker set when
 * `value` changes (not on first mount, so a stored result shows still), and cleared by `done()` when its animation
 * ends or is cancelled, so a hidden page shown again (Puzzles and Play stay mounted with `hidden`)
 * replays nothing.
 */
export function useFadeOnChange(value: string | number): [boolean, () => void] {
  const [seen, setSeen] = useState(value)
  const [fading, setFading] = useState(false)
  if (seen !== value) {
    setSeen(value)
    setFading(true)
  }
  const done = useCallback(() => setFading(false), [])
  return [fading, done]
}
