// Deal timings (ms), shared by the Puzzles and Play pages. On a new hand everything lands within
// about 660 ms (the fifth board card:
// 80 + 4 x 40 ms delay, then a 420 ms deal-in); input is never blocked.
export const HOLE_DEAL_MS = [0, 120] // Hero's cards; Villain's are 60 ms after each
export const HOLE_STAGGER_MS = 60
export const BOARD_DEAL_BASE_MS = 80
export const BOARD_DEAL_STAGGER_MS = 40
// On reveal the run-out comes after Villain's cards turn over.
export const RUNOUT_BASE_MS = 420 // --dur-med
export const RUNOUT_STAGGER_MS = 120
