# M13: UI redesign ("Back room")

Date: 2026-12-14. Branch: `m13-ui-redesign`. Status: design. The user chose the look (B, Back room), the card face (large index, corner suit) and Hallmark's full depth, and handed the rest to Claude (2026-12-14).

## Why

The user's words: the app "looks like AI slop"; some screens are bloated, "like reading an essay"; there is "a lot of unnecessary text"; they want smooth animations, a better colour scheme, and the whole thing to look designed. They chose Hallmark's **full** redesign depth and left the rest to Claude.

What we found backs this up. The current look (near-black, one mint accent, dark rounded panels) is the look every generated dashboard has, and the same as most poker training sites (GTO Wizard, GTOBase, DeepSolver). Hallmark's linter recorded 21 FAIL and 7 WARN on the current code (`.hallmark/before.txt`): an emoji spade as the logo, tracked-capital labels on every table head, coloured side stripes on panels, a frosted-glass overlay, colour literals outside the tokens, disabled controls shown by opacity alone, a middle-dot meta string.

## Goals

1. One new visual system, **Back room**, on every screen: Puzzles (question and result, with every Details tab), Play (start, heads-up, 5-max, hand over, session hands, hand analysis), Progress, Settings, the shortcuts overlay and the dialogs.
2. Much less text. Each screen shows what the user needs to act; explanation sits one click away, not on the page.
3. Smooth, short animations that show what changed (a deal, a bet, a verdict), never decoration and never in the way of answering.
4. Hallmark's Floor met in full: `sloplint --scope app` ends with 0 FAIL, each Reflex WARN fixed or waived on the record.
5. An unslop pass over the finished screens before the PR.

## Non-goals

- No new features, pages, routes or settings. No API, grading, equity or villain changes. (One exception, below: tightening template wording in the explanation text, words only.)
- No light mode. Back room is dark only (`color-scheme: dark`, as now).
- No component library, no CSS framework, no animation library. The app stays on React + CSS modules + tokens.
- Not below 1024 px wide (unchanged scope).

## Anti-goals (a failure even if it works)

- **Casino glitz.** No gold gradients, glows, sparkles, neon, bevels or "luxury" ornament. The brass is a flat colour used sparingly.
- **Motion that slows the user down.** The keyboard flow (E, F/X/C/B/R, Enter, N) must stay as fast as today. No animation blocks input or delays focus; an action taken mid-animation finishes the animation at once.
- **Cutting a number or rule the product depends on.** See "What text must stay".
- Another generic dark dashboard with a new accent colour. The table, the cards and the verdict carry the identity, not the chrome.

## Constraints (unchanged from earlier milestones)

- Product rules (`CLAUDE.md`): no number from an LLM; grade against Villain's range, never the result; the range shown is the range used; a formula shown reproduces the API's number; amounts in big blinds.
- Fit: every screen at 1024×768 and 1280×800 without page scroll where the e2e layout specs say so; the top bar stays one row at 1280 in the wide fallback font (DejaVu Sans), as `e2e/layout.spec.ts` checks.
- Table text never under 11 px (`e2e/table-geometry.spec.ts`); no card overlaps.
- Every `font-size` is a token or a floored table size (`src/test/styles.test.ts`); spacing tokens as that test pins them.
- Contrast: body text at least 4.5:1, large text and UI parts at least 3:1, on every surface they sit on (felt included).
- Accessibility kept: roles, accessible names, landmarks, focus order, `aria-live` announcer, focus-visible rings. The e2e specs find elements by role and name; a renamed control means its test changes in the same commit, deliberately.
- Cross-platform (Windows, macOS CI); LF line endings.
- **Fonts are self-hosted.** The app runs locally and may be offline: the fonts come from npm (`@fontsource-variable/hanken-grotesk`, `@fontsource/gloock`), bundled by Vite, never a CDN link.

## Approaches considered

How it gets built:

1. **Rework the existing components in place** (chosen, Claude's call; the user handed over the how). Keep every component, route, hook, handler and test hook; replace the tokens, recompose each screen inside its component, cut copy, add motion with CSS transitions, keyframes and the Web Animations API. Cheapest path that reaches every screen, and the tests keep guarding the wiring.
2. **The same, plus an animation library (Motion).** Easier orchestration of sequences, but a new dependency for animations CSS already handles. Not taken.
3. **Adopt a component library (Astryx, Meta's beta design system).** Means rewriting every component onto StyleX, on a beta library that has nothing for the poker table. Ruled out.

The look (shown to the user as mockups in `.superpowers/brainstorm/`):

- A **Chart**: light, ink on cool grey, the table as a drawn outline, one red.
- B **Back room**: dark and warm, charcoal, an oxblood table, bone cards, brass for the user's move. **Chosen by the user.**
- C **Console**: cool slate, flat table, a four-colour deck, colour meaning only action.

Cards: the user rejected the serif card face in the first Back room mockup, then chose the **large-index** face (online-room style) over the classic two-corner face.

## The look: Back room

The idea: a private card room at night. Warm charcoal room, an oxblood baize table under a dark wooden rail, bone-coloured cards, brass chips. The chrome is quiet so the table and the verdict carry the screen.

### Colour (starting values from the approved mockup; the builder tunes them for contrast, keeping the character)

| Role | Value | Use |
| --- | --- | --- |
| Ground | `#1d1a18` | page background |
| Bar | `#181513` | top bar |
| Panel | `#24201d` | panels, log, dialogs |
| Plate | `#2b2622` | seat plates, raised controls |
| Line | `#3a332d` | hairlines, borders, slider track |
| Ink | `#f1e9dc` | text |
| Muted ink | `#a99d8d` | secondary text |
| Faint ink | `#5e554b` | disabled text (never alone: disabled also changes fill and cursor, Hallmark 39a) |
| Brass | `#d4a85a` | the primary action, the user's selection and seat, focus rings, chips, chart lines; nothing else |
| On brass | `#1d1a18` | text on brass |
| Selection | `#33291b` | selected action, the user's line in the log |
| Villain | `#e0a08f` | Villain's name in the log and on seats |
| Felt | radial `#6e2323` → `#561a1b` → `#431415` | the table |
| Rail | `#2e211b`, edge `#4a362a` | the table's rim |
| Card face | `#f6efe3` | bone |
| Suit red / black | `#a3261f` / `#1d1a18` | two-colour deck |
| Card back | oxblood lattice (`#7a2a26` / `#5a1d1b`) inside a bone border | face-down cards |
| Verdicts | best `#9fc98a`, fine `#c9c27a`, mistake `#e0a05a`, blunder `#e0705f` | verdict word, chips in tables, chart marks |

No pure black or white, no gradients other than the felt, no glows. The old greens and the blue card back are removed. Every colour lives in the token files (Hallmark Floor 1); the 5 colour literals the linter found move into tokens.

### Type

- **Hanken Grotesk** (variable): everything, including card indices, labels, buttons, tables and figures (`font-variant-numeric: tabular-nums` on every figure that compares).
- **Gloock**: the display face, for a few things only: the wordmark, page titles (Progress, Settings, Play), the verdict word, the big Progress figures.
- Labels, table heads and captions are sentence case, untracked, a step smaller (Hallmark 54/67). No uppercase tracked labels anywhere.
- Type scale fixed at about 1.2 (Hallmark app scope); the existing `--text-*` tokens are re-valued, not renamed, so `styles.test.ts` holds.

### Shapes and surfaces

- Radius: 10 px panels, 8 px controls, 5 px cards, pills only for the pot and badges.
- Panels: flat fill plus a 1 px line; no shadows except the cards and the table. No card inside a card.
- Elevation by lightness (ground < panel < plate), not by shadow or blur.

### Cards (the user's choice)

**Corner suit**, the face the user picked from three (`.superpowers/brainstorm/.../card-faces.html`): the rank large in the top-left (Hanken Grotesk bold), a large suit shape filling the bottom-right corner, nothing else on the face; bone face, two-colour (red, black). Suits are always the drawn shapes in `Card/suits.tsx`, never text glyphs (glyphs render in whatever font has them and looked wrong to the user). In the mockup's 100×140 box: the rank at x 9, baseline 47, 50 units tall (44 with -4 letter-spacing for "10"); the suit in a 48×56 box anchored to the bottom-right corner (x 44, y 76). The SVG `Card` component keeps its API (`card`, `faceDown`, `size`, `dealDelayMs`, `flip`) and accessible names ("Jack of diamonds", "face-down card"); only the drawing changes. Small sizes (the log's mini board cards) keep the same face; the rank must stay legible there and on the table at 1024 (the 11 px floor applies to table text, and the card rank at the smallest card size is checked by eye in the screenshots).

### The table

Oxblood felt in a dark wooden rail, no bright trim. Seat plates on `Plate` with a 1 px line; the user's plate has a brass line; Villain's profile badge in muted ink. Dealer button bone with charcoal text. Bets as a brass chip and the amount. The geometry (`tableLayout.module.css`, seat positions, the five-seat layout) is kept; only the material changes, so `table-geometry.spec.ts` keeps guarding overlaps and the text floor.

## Less text: the rules

1. **One line where there were three.** Each result, hand-over and status message is one line of facts; any explanation goes behind a control (Why, a `?` disclosure or a tooltip).
2. **No help line under every setting.** Settings keep a help line only where the setting's effect is not obvious from its name (the range setting's "grading is the same either way" stays, shortened).
3. **No paragraph on Play's start screen.** A title, the table choice and Start; the rules about bot behaviour move behind a `?` disclosure.
4. **The Why tab leads with the verdict sentence and the key points**; longer explanation sections are collapsed under their headings (a disclosure per section), open on demand. The words come from the backend explanation templates (M8): the builder may tighten that template wording (words only, no numbers, no structure the API contract exposes), updating its tests and the frontend fixtures that carry the text. The LLM path is unchanged.
5. **Maths, Options and Range keep every number and formula** (a product rule), with less prose around them: headings become short labels, and repeated sentences go.
6. **Copy style** (Hallmark § craft): the user's nouns (Hero is "You" on screen only where it already is), no middle-dot meta strings (63), curly quotes, no em dash. The e2e specs that match text change with it.

### What text must stay

- That the grade is against Villain's range, not the run-out: one short line on the result ("Graded against Villain's range").
- Every number the grader computes, and every formula shown, with its inputs, reproducing the API's number.
- The range on the Range tab when "Show Villain's range" is on, and its absence notice when off.
- Accessible names and the live announcer text (these are not visible copy; keep them complete).

## Motion

Principle: motion shows state changing. Durations from tokens: `--dur-micro` 120 ms, `--dur-short` 220 ms, `--dur-med` 420 ms; easing `cubic-bezier(.2,.8,.2,1)`, a light spring `cubic-bezier(.3,1.35,.5,1)` only for the verdict and the pot bump. Animate `transform` and `opacity` only (Hallmark Floor 2: never `transition: all`, never width/height/top/left). Under `prefers-reduced-motion: reduce` every animation is instant.

| Moment | Motion |
| --- | --- |
| A new puzzle or hand | cards dealt from the dealer: slide and settle, staggered about 90 ms; the board after the hole cards (the current deal-in, retimed) |
| A street dealt (Play) | the new board card flips in |
| Bets at the end of a street | the bet chips slide into the pot; the pot figure bumps once |
| Submit (Puzzles) | the question panel fades down and out, the result fades up; Villain's cards flip face up, staggered; the verdict word lands (scale and fade); the actual equity counts up from 0; the gap between the estimate and the real equity draws left to right |
| The action log | each new line fades up |
| Selecting an action | the button's fill and border ease; a press scales to 0.97 |
| Tabs (Details, Progress, the nav) | the underline slides to the new tab; the panel cross-fades |
| Page change | the page fades up 6 px |
| Progress | the figures count up once; each chart line draws itself once, then the area fades in |
| Hand over (Play) | the result line fades up; the pot slides to the winner's seat |
| Dialogs and the shortcuts overlay | fade and scale from 0.98; a solid backdrop (no blur) |

Rules: nothing animates on a re-render that did not change state; no looping animation; a keypress or click during an animation completes it immediately and acts; focus moves at once, not after the animation; bot pacing in Play (M12) is unchanged.

## Screen by screen (full depth: the composition changes, the wiring stays)

- **Top bar**: a Gloock wordmark ("Poker Puzzle Trainer"; Claude's call to keep the name, the user may rename it), the three nav links with a sliding brass underline, then the screen's own controls, the `?` and Settings. The emoji spade logo goes (Hallmark 30a). One row at 1280 in DejaVu Sans.
- **Puzzles, question**: table, the answer panel (equity slider and actions, Submit in brass), the action log on the right as in the approved mockup. The log drops its uppercase "ACTION" header.
- **Puzzles, result**: one panel in the same slot: the verdict word large (Gloock, verdict colour), one line ("Check · 0.17 bb behind Bet 50%" in the approved form, without middle dots where they join meta: the builder picks the separator), the equity gauge (the estimate, the actual, the gap), "Graded against Villain's range", then Why (opens Details) and Next. The coloured side stripe goes (Hallmark WARN 3).
- **Details tabs** (Why, Options, Maths, Range, Hand): one shared Tabs primitive (an open M11 item), sliding underline; content per the text rules above; table heads in sentence case.
- **Play, start**: title, the Heads-up / 5-max choice, Start session; rules behind `?`.
- **Play, table** (heads-up and 5-max): the new table material; the hand-over panel one line plus Next hand; session hands and hand analysis restyled, with the analysis notes losing their side stripe.
- **Progress**: Gloock title; the stat tiles become a row of figures between hairlines, no boxes (as the mockup); trend charts in brass on hairline grids, with their axes; the leak list and history table restyled, sentence-case heads; the daily goal without the middle-dot string.
- **Settings**: one column of grouped rows (no stacked boxes), toggles in brass, help text only where needed.
- **Shortcuts overlay, dialogs**: solid panel over a solid dimmed backdrop (no blur, Hallmark WARN 29); the dialog width rule fixed (Hallmark 34).

Open UI items from M11 and M12 folded in where the redesign touches them: the session hands list scrolling the page at 1024; "No action yet" under later streets after an all-in run-out; folded 5-max seats hiding the profile badge (show it if space allows); a shared Tabs primitive; the bespoke `?` button; the nine copies of `.srOnly` (one utility); the thin 1024 margins in DejaVu Sans (the 409 error state, Villain's bet against the board).

## Hallmark and unslop in the build

- Hallmark runs as a full redesign in app scope with a custom direction (`theme.mjs scaffold --custom --redesign full --scope app`), its stamp at the top of the token stylesheet, and `sloplint <changed files> --scope app --render --kept --url <route>` against the running app as each screen's gate, ending at 0 FAIL. The render tier needs `puppeteer-core` (not installed): the builder installs it as a dev dependency or points `HALLMARK_PUPPETEER` at it, or runs the static tier and says so. `.hallmark/` holds the before record and is git-ignored, apart from what Hallmark itself says to keep.
- unslop runs once over the finished screens before the final review; its findings are fixed or answered in the PR.

## Decisions from the builder check (Claude's calls, listed for the user)

1. **Details are hidden until asked for.** After Submit, the result panel shows; the Details row (Why, Options, Maths, Range, Hand) stays closed. **Why** (and a new `W` shortcut, free today, listed in the shortcuts overlay) opens it on the Why tab; the tab buttons then work as now. Once opened, Details stays open for later results until closed (remembered in `localStorage` like the current tab choice), so a user who always reads it is not clicking every time. Focus moves to the Why tab when it opens. Play's hand analysis keeps its own open/close flow (already behind Analyse). `layout.spec.ts` and `smoke.spec.ts` open Details before clicking tabs.
2. **The Why tab shows the headline, then the verdict section open, with "The hand" and "Villain" collapsed** under their headings (native `<details>`/`<summary>` or the shared disclosure). This works for template and LLM text alike, because it keys on the API's sections, not on wording. The verdict section keeps its numbers in view.
3. **Other graded results stay on the result panel, compactly.** The range read, when asked, is a second gauge row the same shape as the equity row (estimate, actual, error). The score word (great, good, off) sits at the end of each gauge row as a small tag. The `intent_flag` sentence, when present, is one muted line under the gauges. The "one line" rule applies to the verdict line itself; the panel's height is fitted to the 1024×768 layout through `--below-table` as now, and the e2e fit tests are the judge.
4. **Backend display strings: change the few that show on the main screens, leave stored history as it is.** Change `JUDGED_ON_RANGE` in `api/text.py` to "Graded against Villain's range" and replace the em dashes in option labels (`puzzle/solve.py`) with a comma or colon, so the copy rules hold on new puzzles. Intent-flag sentences and the simplification notes get curly apostrophes and no em dashes, words otherwise unchanged. Labels already stored with past attempts keep their old wording (recorded as a known exception, not rewritten in the frontend). Fixtures that carry these strings are regenerated (only those; restore unrelated float changes per `CLAUDE.md`). No numbers, formulas or API fields change.

Also the builder's own calls, recorded: error and warning colours are added to the palette in the same warm family (error near the blunder red, warning near the mistake amber, each at least 4.5:1 on the panel); a stored result opened from Progress does not play the Submit animations; a page shown again (tab switch, back from Settings) does not replay the deal.

## Left to the builder

- Exact token values within the palette above, for contrast on every surface (verdict colours on the panel, muted ink on the plate, text on the felt).
- The tab, disclosure and tooltip patterns, as long as they are standard and accessible.
- Where each removed sentence goes (behind which control), following the text rules.
- Per-screen composition details within the screen notes above, checked against the 1024 and 1280 fit tests.
- How the deal and chip animations are wired into the existing components (the current `dealDelayMs` and `flip` props, CSS classes, the Web Animations API).

## Done means

- Every screen restyled and recomposed; both window sizes fit; all checks in `CLAUDE.md` pass (backend and frontend, including e2e).
- `sloplint --scope app` 0 FAIL; unslop pass done.
- Screenshots of every screen at 1280×800 and 1024×768 for the reviewers, and a before/after comparison.
- The keyboard flow is as fast as before; reduced motion turns every animation off.
