# M13 UI Redesign ("Back room") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every screen the Back room look (warm charcoal, oxblood table, bone large-index cards, brass for the user's move), cut the text to what each screen needs, add short state-driven animations, and end with Hallmark's linter at 0 FAIL and an unslop pass.

**Architecture:** The app's colours, type and motion already flow through tokens (`src/styles/tokens*.css`), so Task 1 re-values the tokens and fixes the shared primitives, which turns the whole app over at once; later tasks recompose one area each inside its existing components (no new routes, no API changes beyond four display strings). Motion is CSS transitions and keyframes plus the Web Animations API, gated by `prefers-reduced-motion`.

**Tech Stack:** React 19 + TypeScript + CSS modules (Vite), Vitest + Testing Library, Playwright e2e; FastAPI backend (one small text task). New dependencies: `@fontsource-variable/hanken-grotesk`, `@fontsource/gloock` (fonts, bundled). No other new runtime dependency.

**Spec:** `docs/superpowers/specs/2026-12-14-m13-ui-redesign-design.md` (read it first: the palette table, the text rules, the motion table and "Decisions from the builder check" are binding). Mockups the user approved: `.superpowers/brainstorm/2224-1797225380/content/backroom-cards.html` (layout and motion) and `card-faces.html` option B (card face); they are git-ignored, so they exist only on this machine.

## Global Constraints

- Product rules (`CLAUDE.md`): no number from an LLM; grade against Villain's range; the range shown is the range used; a formula shown reproduces the API's number; amounts in bb.
- Palette (start values; tune only for contrast): ground `#1d1a18`, bar `#181513`, panel `#24201d`, plate `#2b2622`, line `#3a332d`, ink `#f1e9dc`, muted `#a99d8d`, faint `#5e554b`, brass `#d4a85a`, on-brass `#1d1a18`, selection `#33291b`, villain `#e0a08f`, felt radial `#6e2323`→`#561a1b`→`#431415`, rail `#2e211b` edge `#4a362a`, card face `#f6efe3`, suit red `#a3261f`, suit black `#1d1a18`, card back lattice `#7a2a26`/`#5a1d1b` in a bone border; verdicts best `#9fc98a`, fine `#c9c27a`, mistake `#e0a05a`, blunder `#e0705f`; error and warning in the same warm family, at least 4.5:1 on the panel.
- Brass marks only: the primary action, the current selection, the user's seat and line, focus rings, chips, chart lines.
- Fonts: Hanken Grotesk (variable) for everything; Gloock only for the wordmark, page titles, the verdict word and the big Progress figures. Self-hosted from npm, never a CDN. `font-synthesis: none`; `tabular-nums` on compared figures.
- Labels, table heads, captions: sentence case, untracked (no `text-transform: uppercase`, no `letter-spacing` on labels).
- No gradients except the felt; no glows, no `backdrop-filter`, no side-stripe borders, no card inside a card; elevation by lightness.
- Motion tokens: `--dur-micro: 120ms`, `--dur-short: 220ms`, `--dur-med: 420ms`, `--ease-out: cubic-bezier(0.2, 0.8, 0.2, 1)`, `--ease-spring: cubic-bezier(0.3, 1.35, 0.5, 1)` (spring only for the verdict and the pot bump). Animate `transform` and `opacity` only; never `transition: all`; never animate width, height, top or left. Every animation instant under `prefers-reduced-motion: reduce`. No animation blocks input or delays focus; nothing replays on a re-render or on showing a hidden page again.
- Copy: one line of facts where there were three; no middle-dot-joined meta strings; curly quotes and apostrophes; no em dash in visible copy.
- Fit: 1024×768 and 1280×800 as the e2e layout specs assert; top bar one row at 1280 in DejaVu Sans; table text ≥ 11 px; every `font-size` a token (`src/test/styles.test.ts`).
- Accessibility: keep roles, accessible names, landmarks, the live announcer, focus order; focus-visible rings appear instantly. A renamed visible label changes its test in the same commit.
- Git: commit as the user (`spandan3 <62089707+spandan3@users.noreply.github.com>`), no `--author`, no trailers; one commit per task (review fixes as new commits); LF endings.
- Hallmark linter per UI task, with the app built and served (`npm run build` in `frontend/`, `uv run serve` in `backend/`):
  `HALLMARK_PUPPETEER="$HOME/.cache/hallmark-tools/node_modules/puppeteer-core" node ~/.claude/skills/hallmark/scripts/sloplint.mjs <changed dirs> --genre modern-minimal --render --scope app --url http://127.0.0.1:8000/<route>`
  The task's files must show 0 FAIL. Horizontal scroll below 1024 px is out of scope: it is waived in the stamp (Task 1), not fixed.
- Reviewers of UI tasks get screenshots at 1280×800 and 1024×768 of every screen the task touched.

## Review Focus

1. **Acting mid-animation.** The user presses N, Enter or an action key while cards are dealing, the result is animating in or the pot is sliding: the action happens at once and the animation snaps to its end. Pinned in Task 6 (answer panel) and Task 7 (result), by tests that act immediately after the triggering event.
2. **Reduced motion.** With `prefers-reduced-motion: reduce`, the equity count-up shows its final value on the first frame and no deal, flip, slide or draw runs. Pinned in Task 7 (`useCountUp`) and Task 11 (charts).
3. **Replays.** Switching Puzzles → Progress → Puzzles, a re-render from a settings change, or opening a stored result from Progress must not re-deal the cards, re-count figures or re-draw charts. Pinned in Task 2 (Card), Task 7 (result) and Task 11 (Progress).
4. **Wide values in the new faces.** Rank "10" on every card size, stacks such as `1000.5 bb`, the longest profile name, folded 5-max seats, all at 1024×768 in DejaVu Sans. Pinned in Task 2 (Card "10") and Task 3 (seat plates, e2e geometry).
5. **LLM text in the Why tab.** A reworded explanation (`source: "llm"`) has the same section ids but different paragraphs; the verdict section opens and the others collapse whatever the wording. Pinned in Task 8 with the LLM fixture.

---

### Task 1: Foundations: tokens, fonts, global rules, primitives

**Files:**
- Modify: `frontend/src/styles/tokens.css`, `tokens.ui.css`, `tokens.answer.css`, `tokens.results.css`, `global.css`
- Modify: `frontend/src/main.tsx` (font imports), `frontend/package.json` (+ lock)
- Modify: `frontend/src/components/ui/ui.module.css`, `ui/Button.tsx` (if needed), `ui/ConfirmDialog.tsx`
- Create: `frontend/src/styles/utilities.module.css` (`.srOnly`)
- Modify: every `*.module.css` that has its own `.srOnly` (nine copies) or a tracked-capital label (`CategoryTable`, `MathsPanel` `.role`, `HistoryPanel` `.yours`, `Play` table head, `Progress` `.tileLabel` and table head, `ResultSummary` `.fact dt`, `ShortcutsOverlay` `.groupTitle`)
- Modify: `frontend/src/components/AnswerPanel/AnswerPanel.module.css`, `ShortcutsOverlay/ShortcutsOverlay.module.css` (colour literals into tokens)
- Test: `frontend/src/test/styles.test.ts`

**Interfaces:**
- Produces: the token names later tasks use. Keep every existing token name (re-value, do not rename). Add: `--color-brass` (alias target of `--color-accent`), `--color-plate`, `--color-line`, `--color-selection`, `--color-villain`, `--color-felt-mid`, `--dur-micro`, `--dur-short`, `--dur-med`, `--ease-spring`, `--font-display` (Gloock stack), and re-point `--font-sans` and `--font-card` to Hanken Grotesk. Existing `--duration-*` tokens alias the new `--dur-*` values (`--duration-fast` → micro, `--duration-base` → short, `--duration-slow` → med); `--ease-out` takes the spec's value.
- Produces: `utilities.module.css` exports `srOnly`.

- [ ] **Step 1: Write the failing guard tests** in `styles.test.ts` (new `describe('back room rules')`), each scanning every `*.module.css` and `src/styles/*.css` with comments stripped:
  - `no tracked capitals`: no `text-transform: uppercase` and no `text-transform: capitalize` anywhere → `expect(bad).toEqual([])`.
  - `no transition: all`: no `transition:` or `transition-property:` value containing `all`.
  - `colours live in tokens`: no hex (`#[0-9a-f]{3,8}\b`) or `rgb(`/`hsl(`/`oklch(` literal outside `src/styles/tokens*.css` and `Card.module.css`, except inside `var(...)` fallbacks → `expect(bad).toEqual([])`.
  - `no backdrop blur`: no `backdrop-filter`.
  - `no side stripes`: no `border-left:` or `border-inline-start:` with a width of 2px or more.
- [ ] **Step 2: Run** `npm test -- src/test/styles.test.ts` in `frontend/`. Expected: the five new tests FAIL, listing the current offenders.
- [ ] **Step 3: Install fonts** `npm i @fontsource-variable/hanken-grotesk @fontsource/gloock` and import them in `main.tsx` (`import '@fontsource-variable/hanken-grotesk'`, `import '@fontsource/gloock'`) before `global.css`.
- [ ] **Step 4: Re-value the tokens** to the Global Constraints palette; remove the old greens, the blue card back and the green glow (`--color-bg-glow` becomes transparent or is dropped from its users); answer-panel and results tokens re-pointed to the new roles (brass submit, plate controls, line borders; action colours become muted warm tones: fold `#c97a6a`, passive `#a9b7a0`, aggressive `#d4a85a`, each ≥ 3:1 on the panel). Add the new tokens from Interfaces. Move the five colour literals the linter found (AnswerPanel `.submit` shadow and `.kbd`, ShortcutsOverlay backdrop, dialog backdrop) into tokens.
- [ ] **Step 5: Global rules** in `global.css`: first non-empty line is the Hallmark stamp comment (see Step 8), then the imports; `html, body { overflow-x: clip; }`; `font-synthesis: none`; `::selection` in brass on ground; `scrollbar-color` from line/panel; a `.tabular` utility is not needed (use `font-variant-numeric` in modules). Keep the reduced-motion block.
- [ ] **Step 6: Primitives** in `ui.module.css`: disabled buttons and selects change fill, ink and cursor (not opacity alone, Hallmark 39a), plus the `disabled`/`aria-disabled` attribute as now; buttons get `:active { transform: scale(0.97) }` with `--dur-micro`; `.dialog` width becomes `width: 100%; max-width: 28rem` inside a padded container (no `100vw`, Hallmark 34); the dialog backdrop is a solid token colour. Replace the nine `.srOnly` copies with `utilities.module.css`'s `srOnly` (same rules).
- [ ] **Step 7: Sentence-case labels**: delete every `text-transform: uppercase` and label `letter-spacing` listed in Files; where a label's text was typed in capitals in TSX, write it in sentence case.
- [ ] **Step 8: Hallmark stamp.** Run `node ~/.claude/skills/hallmark/scripts/theme.mjs scaffold --custom --redesign full --scope app --dir <a temp dir outside the repo>` and copy only its printed stamp skeleton into the top of `global.css`, filled: `theme: custom · idea: "a private card room at night" · vibe: "warm charcoal, oxblood baize, bone cards, brass"`, paper dark, display Gloock (high-contrast serif), accent warm brass, `shape: app screen`, `redesign: full`, plus `waive 34: the app's minimum width is 1024 px; narrower viewports are out of scope (roadmap)`. Do not copy its `tokens.css`/`base.css` into the project; the project keeps its own token files.
- [ ] **Step 9: Run** `npm test`, `npm run lint`, `npm run typecheck`, `npm run format:check` in `frontend/`. Expected: all PASS, including the five new guards. Fix any snapshot or text assertions that named the old colours or capitals.
- [ ] **Step 10: Lint and look.** Build, serve, run sloplint on `frontend/src/styles frontend/src/components/ui` with `--url http://127.0.0.1:8000/`; 0 FAIL in those files. Take screenshots of Puzzles, Play and Progress at both sizes for the reviewer (the app should already read as Back room, with old layouts).
- [ ] **Step 11: Commit** `feat(ui): Back room tokens, fonts and primitives; Hallmark floor guards`.

### Task 2: Card face: large index, corner suit

**Files:**
- Modify: `frontend/src/components/Card/Card.tsx`, `Card.module.css`
- Test: `frontend/src/components/Card/Card.test.tsx`

**Interfaces:**
- Consumes: Task 1 tokens (`--color-card-face`, `--color-suit-red`, `--color-suit-black`, card-back tokens, `--font-card`, `--dur-med`, `--ease-out`).
- Produces: unchanged `Card` props (`card`, `faceDown`, `size`, `dealDelayMs`, `flip`, `className`) and accessible names.

- [ ] **Step 1: Write the failing tests** in `Card.test.tsx`:
  - `draws the rank large top-left and one suit shape bottom-right`: render `<Card card="Jd" />`; the SVG has exactly one `<text>` (content `J`) and the suit is a `<path>` inside a nested `<svg>` whose `x` is `44` and `y` is `76`; no text node contains `♦`.
  - `"10" fits its box`: `<Card card="Th" />` renders text `10` with `letter-spacing` `-4` and `font-size` `44`.
  - `keeps its names`: `getByRole('img', { name: 'Jack of diamonds' })`; face-down `getByRole('img', { name: 'face-down card' })`.
  - `deals once`: rendering with `dealDelayMs={0}`, then re-rendering with the same props, keeps `data-dealing` and does not remount the element (same DOM node; the CSS animation is not restarted).
- [ ] **Step 2: Run** `npm test -- Card`. Expected: the first two FAIL (old corner layout).
- [ ] **Step 3: Implement** in the 100×140 box: rank `<text x="9" y="47">` at font-size 50 (44 with letter-spacing -4 for two-character glyphs); suit via `SuitShape` in `<svg x="44" y="76" width="48" height="56" viewBox="0 0 100 100" preserveAspectRatio="xMaxYMax meet">`; no second corner, no centre pip. Card back: oxblood lattice in a bone border (tokens). Deal: slide from above with a slight rotation settle and fade, `--dur-med`, `--ease-out`; flip: `rotateY` with `--dur-med`. `Card.module.css` may keep its exempt font sizes.
- [ ] **Step 4: Run** `npm test -- Card` and `npm run e2e -- table-geometry`. Expected: PASS (no overlaps, the 11 px floor holds).
- [ ] **Step 5: Screenshots** of a puzzle table and the action log's small cards at both sizes; check the "10" and the small log cards by eye.
- [ ] **Step 6: Commit** `feat(ui): large-index card face with a corner suit`.

### Task 3: The table: felt, rail, seats, chips, pot motion

**Files:**
- Modify: `frontend/src/components/Table/Table.module.css`, `Seat/Seat.tsx`, `Seat/Seat.module.css`, `Seat/ChipStack.tsx`, `TableCentre/TableCentre.tsx`, `TableCentre/TableCentre.module.css`, `frontend/src/styles/tableLayout.module.css` (only if a margin needs it)
- Test: `TableCentre/TableCentre.test.tsx`, `Seat/Seat.test.tsx`, `frontend/e2e/table-geometry.spec.ts` (only if a new assertion is added)

**Interfaces:**
- Consumes: Task 1 tokens; Task 2 `Card`.
- Produces: `TableCentre` sets `data-bump` on the pot element for one animation when the pot amount increases between renders (not on mount, not on decrease or a new hand).

- [ ] **Step 1: Failing tests:** `TableCentre.test.tsx` `pot bumps when it grows`: render with pot 10, rerender with 16 → pot element has `data-bump="true"`; rerender unchanged → attribute stays absent after `animationend` is fired; first render with 16 → no `data-bump`. `Seat.test.tsx` `a folded 5-max seat keeps its profile badge when shown`: render a folded seat with a profile and `showProfile` → the badge text is present.
- [ ] **Step 2: Run** `npm test -- TableCentre Seat`. Expected: FAIL.
- [ ] **Step 3: Implement** the material per spec "The table": oxblood felt (radial felt tokens), dark wooden rail with a hairline edge, no bright trim; seat plates on plate colour with a line border, Hero's plate brass line; profile badge in muted ink; dealer button bone/charcoal; bets as a brass chip and amount. Bets slide toward the pot (`transform`, `--dur-med`) when a street ends, and the pot bumps (`--ease-spring`, `--dur-short`). Folded seats show the profile badge again where the plate has room (M12 open item); check Villain's bet against the board at 1024 in DejaVu Sans (M11 open item: about 2 px slack today).
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- table-geometry play5`. Expected: PASS at both sizes, including the wide-font runs.
- [ ] **Step 5: Lint and screenshots:** sloplint on the changed dirs with `--url http://127.0.0.1:8000/` and `/play`; 0 FAIL. Screenshots: a puzzle, a heads-up hand, a 5-max hand with a folded seat and a side pot (gallery `/?gallery` fixtures), at both sizes.
- [ ] **Step 6: Commit** `feat(ui): Back room table, seats and chip motion`.

### Task 4: Shared Tabs and Disclosure primitives

**Files:**
- Create: `frontend/src/components/ui/Tabs.tsx`, `ui/Disclosure.tsx`, styles in `ui/ui.module.css`
- Modify: `frontend/src/components/ui/index.ts` (exports)
- Test: `frontend/src/components/ui/ui.test.tsx`

**Interfaces:**
- Produces:
  - `Tabs<T extends string>(props: { label: string; tabs: { id: T; label: string }[]; selected: T; onSelect: (id: T, focus: boolean) => void; panel: (id: T) => ReactNode; idBase?: string }): JSX.Element`, WAI-ARIA tabs (Arrow, Home, End move and select; roving tabindex), a brass indicator under the selected tab that slides with `transform` (`--dur-med`), the panel cross-fading (`opacity`, `--dur-short`). Exposes `focusSelected()` through a `ref` (`TabsHandle`).
  - `Disclosure(props: { summary: ReactNode; defaultOpen?: boolean; children: ReactNode }): JSX.Element` on native `<details>`/`<summary>`, with a chevron that rotates (`transform`) and the content fading in.
- [ ] **Step 1: Failing tests** in `ui.test.tsx`: `Tabs moves with arrows and Home/End` (port the four keyboard cases from `DecisionDetails.test.tsx`); `Tabs sets aria-selected, aria-controls and roving tabindex`; `Tabs focusSelected focuses the selected tab`; `Disclosure starts closed unless defaultOpen, toggles on summary click, and its summary is a button-like control` (`getByText(summary).closest('summary')`).
- [ ] **Step 2: Run** `npm test -- ui`. Expected: FAIL (no such components).
- [ ] **Step 3: Implement** both as specified; the indicator's position is measured from the selected tab's `offsetLeft`/`offsetWidth` and applied as `transform: translateX(...) scaleX(...)` (no width animation).
- [ ] **Step 4: Run** `npm test -- ui`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): shared Tabs and Disclosure primitives`.

### Task 5: Top bar

**Files:**
- Modify: `frontend/src/components/TopBar/TopBar.tsx`, `TopBar.module.css`, `frontend/src/app/App.module.css` (page change)
- Test: `TopBar/TopBar.test.tsx`, `frontend/e2e/layout.spec.ts` (bar-fit already asserted; run it)

**Interfaces:**
- Consumes: Task 1 tokens (`--font-display`), `Button`.
- [ ] **Step 1: Failing tests** in `TopBar.test.tsx`: `no emoji in the bar` (the bar's text content matches none of `♠♣♥♦`); `the wordmark reads Poker Puzzle Trainer` (`getByText('Poker Puzzle Trainer')` inside the banner, styled by the display font class); `the nav indicator follows the current page` (an element with `data-nav-indicator` exists and moves when `page` changes: its inline `transform` differs between `puzzles` and `progress`).
- [ ] **Step 2: Run** `npm test -- TopBar`. Expected: FAIL.
- [ ] **Step 3: Implement**: the Gloock wordmark (no emoji spade; no logo tile), the three nav links with a sliding brass indicator (`transform`, `--dur-med`), the screen's controls, the `?` as a plain secondary icon button using `Button` (closes the M11 "bespoke ? button" item), Settings. Selects and buttons sit at 32 to 40 px. In `App.module.css`, a page that becomes visible fades up 6 px (`--dur-med`) when the user navigates to it; the same page does not animate on re-renders.
- [ ] **Step 4: Run** `npm test -- TopBar` and `npm run e2e -- layout`. Expected: PASS, the bar one row at 1280 in DejaVu Sans.
- [ ] **Step 5: Lint and screenshots** (sloplint on `TopBar`, `--url` `/`, `/play`, `/progress`); 0 FAIL. Screenshots of the bar on all three pages at both sizes.
- [ ] **Step 6: Commit** `feat(ui): Back room top bar with a sliding nav indicator`.

### Task 6: Question screen: answer panel and action log

**Files:**
- Modify: `frontend/src/components/AnswerPanel/AnswerPanel.tsx`, `AnswerPanel.module.css`, `HistoryPanel/HistoryPanel.tsx`, `HistoryPanel.module.css`, `frontend/src/app/App.module.css`
- Test: `AnswerPanel/AnswerPanel.test.tsx`, `HistoryPanel/HistoryPanel.test.tsx`

**Interfaces:**
- Consumes: Task 1 tokens, Task 2 `Card`.
- Produces: `HistoryPanel` marks lines appended since the previous render with `data-new="true"` (fade-up once); lines present before keep no marker.
- [ ] **Step 1: Failing tests:**
  - `HistoryPanel`: `only appended lines animate`: render with 3 actions, rerender with 4 → exactly one line has `data-new="true"`, the 4th; rerender unchanged → none. `no ACTION header`: no element with text `ACTION`; the region keeps its accessible name.
  - `AnswerPanel`: `the slider thumb is visible before an estimate` (the unset slider has `data-unset` and its thumb rule is not `opacity: 0`: assert the element is rendered and the `Equity` textbox shows the unset placeholder, and remove the opacity-0 rule so Hallmark 62 passes); `acting during the deal`: render a fresh puzzle with deal delays, immediately press `x` then `Enter` (shortcuts on) with a filled equity → `onSubmit` called once with `check` (no wait for animations).
- [ ] **Step 2: Run** `npm test -- AnswerPanel HistoryPanel`. Expected: FAIL.
- [ ] **Step 3: Implement**: the answer panel as in the approved mockup (equity row with the brass fill, action buttons with plate fill and line border, selected in the selection colour with a brass border, Submit brass), the percent input at least 32 px tall (Hallmark 39b), Submit's key hint at ≥ 4.5:1 (Hallmark 40). The log: street names with their small cards, "You" and "Villain" (villain colour) lines, "Your move" in brass on the selection colour, no uppercase header, new lines fading up 8 px (`--dur-short`).
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- smoke layout`. Expected: PASS.
- [ ] **Step 5: Lint and screenshots** (`--url /`); 0 FAIL. Screenshots: fresh puzzle, filled answer, a bet with sizes open, at both sizes.
- [ ] **Step 6: Commit** `feat(ui): Back room answer panel and action log`.

### Task 7: Result panel, count-up, Details behind Why, the W shortcut

**Files:**
- Create: `frontend/src/lib/useCountUp.ts`
- Modify: `frontend/src/components/ResultSummary/ResultSummary.tsx`, `ResultSummary.module.css`, `frontend/src/lib/result.ts` (line helpers only), `frontend/src/app/App.tsx`, `frontend/src/lib/shortcuts.ts`, `frontend/src/components/ShortcutsOverlay/ShortcutsOverlay.tsx` (list W)
- Test: `frontend/src/lib/useCountUp.test.ts`, `ResultSummary/ResultSummary.test.tsx`, `frontend/src/app/App.test.tsx`, `frontend/src/lib/shortcuts.test.ts`, `frontend/e2e/smoke.spec.ts`, `frontend/e2e/layout.spec.ts`

**Interfaces:**
- Produces: `useCountUp(target: number, opts: { durationMs?: number; decimals: number; animate: boolean }): string` — the formatted value; returns the final value at once when `animate` is false or reduced motion is set; animates only when `target` changes after mount with `animate` true.
- Produces: `ResultSummary` props gain `onWhy: () => void` (replaces `onDetails`), `animate: boolean` (false for a stored result opened from Progress).
- Produces: shortcut id `why` on key `w`, Puzzles only (`puzzlesOnly: true`), group Results, label "Open the explanation".
- Produces: `App` state `detailsOpen: boolean`, persisted under `localStorage` key `ppt.detailsOpen.v1` (`'1'`/`'0'`, default closed).
- [ ] **Step 1: Failing tests:**
  - `useCountUp`: `reduced motion shows the final value at once` (mock `matchMedia` to match reduce → first render returns `'69.2'`); `animate false shows the final value`; `animates from 0 to target with fake timers and rAF, ending exactly at the target`; `does not restart on a re-render with the same target`.
  - `ResultSummary`: `one verdict line` (`Check, 0.17 bb behind Bet 50%` form from `verdictLine`; no `·` joining meta); `equity gauge row with estimate, actual and score tag`; `range-read row only when asked` (fixture with `range_read_asked`); `intent flag as one muted line when present`; `"Graded against Villain's range"` line (from `judgedNote`); `Why calls onWhy`; `Next keeps its N hint and primary focus attribute`.
  - `shortcuts.test.ts`: `w is why on Puzzles and absent on Play`.
  - `App.test.tsx`: `after Submit the details are closed`; `Why opens them on the Why tab and focuses it`; `W does the same`; `once opened they stay open for the next result` and `the choice survives a reload` (localStorage); `pressing N during the result animation goes to the next puzzle at once`.
- [ ] **Step 2: Run** `npm test -- useCountUp ResultSummary shortcuts App`. Expected: FAIL.
- [ ] **Step 3: Implement** the panel per spec "Puzzles, result" and builder-check decision 3. On Submit the answer panel fades down and out and the result fades up in the same slot (`opacity`/`transform`, `--dur-short`; focus moves to Next at once, as today). The panel: verdict word in Gloock in its verdict colour (scale-and-fade in, `--ease-spring`, 520 ms max), the verdict line, the gauge rows (estimate mark, actual mark, the gap drawn with `scaleX` from the left, `--dur-med`), score words as small tags at the row end, the intent flag line, the judged note, Why (secondary) and Next (brass). No side stripe. Villain's cards flip face up staggered (existing `flip`). Details: closed by default; Why or W opens them and focuses the Why tab (`DecisionDetails`'s handle, Task 8 keeps `reveal()`), the open state persisted as above. Update the e2e specs that click Details tabs to open Details first.
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- smoke layout`. Expected: PASS.
- [ ] **Step 5: Lint and screenshots** (`--url /` after a submit); 0 FAIL. Screenshots: a Best and a Blunder result, one with the range read and an intent flag, at both sizes.
- [ ] **Step 6: Commit** `feat(ui): compact result panel, count-up, Details behind Why (W)`.

### Task 8: Details content: Why, Options, Maths, Range, Hand

**Files:**
- Modify: `frontend/src/components/Decision/DecisionDetails.tsx` (+ `.module.css`) to use `Tabs`; `Explanation/ExplanationPanel.tsx` (+ css); `Decision/OptionsTable.*`, `MathsPanel.*`, `RangePanel.*`, `RangeGrid.*`, `CategoryTable.*`; `HandReveal/HandReveal.*`
- Test: `DecisionDetails.test.tsx`, `ExplanationPanel.test.tsx`, `MathsPanel.test.tsx`, `RangePanel.test.tsx`, `OptionsTable.test.tsx`

**Interfaces:**
- Consumes: Task 4 `Tabs`, `Disclosure`; Task 7's use of `DecisionDetailsHandle.reveal()` (keep it).
- [ ] **Step 1: Failing tests:**
  - `ExplanationPanel`: `headline, then the verdict section open and the others collapsed` (template fixture: the `verdict` section's `<details>` has `open`, `hand` and `villain` do not); `the same with LLM text` (the `source: "llm"` fixture); `the footer is one short sentence` (template, no fallback: `Written by the trainer from the graded numbers.`; LLM: `Reworded by <model>; every number was checked.`).
  - `DecisionDetails`: existing keyboard and tab tests pass through `Tabs`; `reveal focuses the selected tab`.
  - `MathsPanel`: every formula string and number in the existing tests unchanged (no edits to those assertions); `role labels are sentence case` (`Your play`, `Best play`).
  - `RangePanel`: `one filled primary at most` (the toggle's selected state is not the brass fill: Hallmark F4).
- [ ] **Step 2: Run** `npm test -- Decision Explanation`. Expected: FAIL.
- [ ] **Step 3: Implement**: `DecisionDetails` on `Tabs` (keeps the `ppt.resultTab.v2` key and `reveal()`); the Why tab per decision 2 (sections as `Disclosure`, open when `section.id === 'verdict'`); Options, Maths, Range, Hand restyled with sentence-case heads and less prose around the numbers (short labels instead of sentences; never drop a number, a formula or its inputs); range grid fills in brass; `CategoryTable` heads sentence case.
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- smoke layout`. Expected: PASS.
- [ ] **Step 5: Lint and screenshots** of every tab (Range on, via Settings) at both sizes; 0 FAIL.
- [ ] **Step 6: Commit** `feat(ui): Details tabs on the shared Tabs; Why leads with the verdict`.

### Task 9: Backend display strings

**Files:**
- Modify: `backend/src/poker_trainer/api/text.py:38`, `backend/src/poker_trainer/puzzle/solve.py:274,359`, the intent-flag sentences in `puzzle/grade.py`, the notes in `puzzle/model.py`, the explanation templates (`backend/src/poker_trainer/explain/`) for tightened wording
- Modify: backend tests that assert those strings; regenerated frontend fixtures that carry them; frontend tests asserting them (`src/lib/result.ts` if it matches the old note)
- Test: existing backend tests (`uv run pytest -m "not slow"`)

- [ ] **Step 1: Check identity use first.** `grep -rn "label" backend/src/poker_trainer` for any code that matches, stores as a key, or parses option labels or `JUDGED_ON_RANGE`. If an option label is used as an identifier (beyond display and storage), leave that label and record it in the plan's follow-ups; change only display text.
- [ ] **Step 2: Update the backend tests first** to the new strings: `JUDGED_ON_RANGE == "Graded against Villain's range."`; option labels `"Villain bets 33%: Hero calls"` and `"Villain raises to 12: Hero calls"` forms (colon in place of the em dash); intent flags and notes with curly apostrophes (`’`) and no em dash. Run `uv run pytest -m "not slow"`. Expected: FAIL on those asserts.
- [ ] **Step 3: Change the strings**; tighten the explanation templates' wording (words only: no number, formula, section id or field changes), keeping the guardrail tests green.
- [ ] **Step 4: Run** `uv run pytest -m "not slow"`, `uv run ruff check`, `uv run ruff format --check`. Expected: PASS.
- [ ] **Step 5: Regenerate fixtures** (`uv run python -m poker_trainer.api.dev_fixtures ../frontend/src/test/fixtures`, about 5 minutes); `git checkout` every fixture whose only change is last-digit floats; keep the ones carrying the new strings. Update frontend tests that assert the old strings. Run `npm test`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(api): shorter display strings (range note, option labels, curly quotes)`.

### Task 10: Play screens

**Files:**
- Modify: `frontend/src/components/Play/StartPanel.tsx`, `PlayPage.tsx`, `HandOverPanel.tsx`, `SessionHands.tsx`, `HandAnalysis.tsx`, `Play.module.css`, `HandAnalysis.module.css`
- Test: `Play/*.test.tsx`, `frontend/e2e/play.spec.ts`, `play5.spec.ts`, `layout.spec.ts`

**Interfaces:**
- Consumes: Tasks 1 to 8 (tokens, table, Tabs, Disclosure, result patterns).
- [ ] **Step 1: Failing tests:** `StartPanel`: `title, table choice and Start; the bot rules are behind a "?" disclosure` (the rules text is inside a closed `<details>`; the radiogroup `Table` and the `Start session` button keep their names). `HandOverPanel`: `one result line plus Next hand` (no second paragraph). `HandAnalysis`: `no side-stripe note` (class check removed; the note keeps its text) and `the not-graded label does not wrap` (`white-space: nowrap` class present). `SessionHands`: `the list scrolls inside its panel, not the page` (container has the scroll class).
- [ ] **Step 2: Run** `npm test -- Play`. Expected: FAIL.
- [ ] **Step 3: Implement**: the start screen (Gloock title, the Heads-up / 5-max choice, Start, rules behind `?`); the table screens with the new material, a newly dealt board card flipping in; hand over as one line and Next hand, the pot sliding to the winner's seat (`transform`, `--dur-med`); session hands restyled and scrolling inside its panel at 1024 (M12 open item); hand analysis restyled; "No action yet" not shown under streets after an all-in run-out (M12 open item: hide that placeholder when the hand was all-in before that street).
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- play play5 layout`. Expected: PASS (play5 live test with `--repeat-each 3`, no flake).
- [ ] **Step 5: Lint and screenshots** (`--url /play`); 0 FAIL. Screenshots: start, heads-up hand, hand over, 5-max hand, side pot, analysis, at both sizes.
- [ ] **Step 6: Commit** `feat(ui): Back room Play screens`.

### Task 11: Progress

**Files:**
- Modify: `frontend/src/components/Progress/ProgressPage.tsx`, `StatTiles.tsx`, `TrendCharts.tsx`, `LeakList.tsx`, `HistoryTable.tsx`, `DailyGoal.tsx`, `Breakdowns.tsx`, `Progress.module.css`, `frontend/src/components/Charts/LineChart.tsx`, `BarChart.tsx`, `Charts.module.css`
- Test: `Progress/*.test.tsx`, `Charts/LineChart.test.tsx`

**Interfaces:**
- Consumes: Task 4 `Tabs` (if Progress has tabs), Task 7 `useCountUp`.
- Produces: `LineChart` prop `drawIn: boolean` (draw the line once on first mount; false on later renders).
- [ ] **Step 1: Failing tests:** `StatTiles`: `figures in a row between hairlines, no boxes` (no element with the old `.tile` class; each figure has its label as sentence case); `figures count up once` (with `useCountUp`; a re-render shows the final value with no restart). `DailyGoal`: `no middle-dot string` (text has no `·`). `LineChart`: `drawIn marks the line for the draw animation on first mount only`. `LeakList`: `no side stripe` class.
- [ ] **Step 2: Run** `npm test -- Progress Charts`. Expected: FAIL.
- [ ] **Step 3: Implement** per spec "Progress": Gloock title, the figure row (Gloock figures, muted unit), charts in brass on hairline grids with their axes kept, line draw once (`stroke-dashoffset`) then the area fading in, leak list and history table restyled with sentence-case heads; nothing replays when the page is shown again (hidden pages stay mounted in `App`).
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- layout`. Expected: PASS.
- [ ] **Step 5: Lint and screenshots** (`--url /progress`); 0 FAIL, both sizes.
- [ ] **Step 6: Commit** `feat(ui): Back room Progress`.

### Task 12: Settings, the shortcuts overlay and dialogs

**Files:**
- Modify: `frontend/src/components/Settings/SettingsPage.tsx` (+ css), `ShortcutsOverlay/ShortcutsOverlay.tsx` (+ css), `ui/ConfirmDialog.tsx`, `ui/Toggle.tsx`
- Test: `Settings/SettingsPage.test.tsx`, `ShortcutsOverlay/ShortcutsOverlay.test.tsx`, `ui/ui.test.tsx`
- [ ] **Step 1: Failing tests:** `SettingsPage`: `one column of grouped rows, no boxed sections` (no Panel per group); `help text only on the range setting` (exactly one help line, `Grading is the same either way.`); every toggle keeps its accessible name. `ShortcutsOverlay`: `lists W, Open the explanation, on Puzzles`; `solid backdrop` (no blur class). `ConfirmDialog`: opens with a fade-and-scale class and keeps focus handling.
- [ ] **Step 2: Run** `npm test -- Settings ShortcutsOverlay ui`. Expected: FAIL.
- [ ] **Step 3: Implement**: Settings per spec (Gloock title, grouped rows, brass toggles); overlay and dialogs as solid panels over a solid dimmed backdrop, fade and scale from 0.98 (`--dur-short`).
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- layout dialog`. Expected: PASS.
- [ ] **Step 5: Lint and screenshots** (`--url /settings`, the overlay open, a dialog open); 0 FAIL.
- [ ] **Step 6: Commit** `feat(ui): Back room Settings, overlay and dialogs`.

### Task 13: Sweep, unslop and the finish

**Files:** any file a finding points at; `docs/superpowers/plans/2026-12-14-m13-ui-redesign.md` (follow-ups and open items); `CLAUDE.md` status line.

- [ ] **Step 1: Full sweep.** With the app built and served: `sloplint frontend/src --genre modern-minimal --render --scope app --kept --url` for `/`, `/play`, `/progress`, `/settings`. Expected: 0 FAIL; each REFLEX fixed or waived in the stamp with a reason; `--kept` reports no lost link, field, handler or test hook. Keep `.hallmark/compare.html` for the PR.
- [ ] **Step 2: unslop.** Run the `unslop:unslop` skill on the Puzzles, Play and Progress screens; fix its findings that fit the spec, list the rest with reasons.
- [ ] **Step 3: All checks** from `CLAUDE.md`: backend (`uv run pytest -m "not slow"`, `uv run ruff check`, `uv run ruff format --check`) and frontend (`npm test`, `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run build`, `npm run e2e`). Expected: all PASS.
- [ ] **Step 4: Before/after screenshots** of every screen at 1280×800 and 1024×768 for the final review and the PR.
- [ ] **Step 5: Record** follow-ups and open items at the end of this plan; update the `CLAUDE.md` status line (M13 done, next M14).
- [ ] **Step 6: Commit** `fix(ui): Hallmark sweep and unslop pass; docs: M13 status`.

## Follow-ups and open items

(Filled in as tasks finish.)
