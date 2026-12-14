const seen = new Set<string>()

/**
 * False on the first call for `key` in this page load, true on every later call. Progress counts
 * its figures up and draws its charts on the first visit only; it unmounts when the user leaves,
 * so a component's own state could not remember that it had played.
 */
export function seenThisLoad(key: string): boolean {
  const had = seen.has(key)
  seen.add(key)
  return had
}
