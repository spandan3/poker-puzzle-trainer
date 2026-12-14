# M13 UI Redesign ("Back room") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every screen the Back room look (warm charcoal, oxblood table, bone large-index cards, brass for the user's move), cut the text to what each screen needs, add short state-driven animations, and end with Hallmark's linter clean (one accepted exception) and an unslop pass.

**Architecture:** Colours, type and motion already flow through tokens (`src/styles/tokens*.css`), so Task 1 re-values the tokens and fixes the shared primitives and floor rules, turning the whole app over at once; later tasks recompose one area each inside its existing components (no new routes; no API field changes; a few backend display strings and display-time formatting). Motion is CSS transitions and keyframes plus the Web Animations API, gated by `prefers-reduced-motion`, and every animation marker clears itself when its animation ends.

**Tech Stack:** React 19 + TypeScript + CSS modules (Vite), Vitest + Testing Library, Playwright e2e; FastAPI backend (one small text task). New dependencies: `@fontsource-variable/hanken-grotesk` (family `'Hanken Grotesk Variable'`), `@fontsource/gloock` (family `'Gloock'`). No other new runtime dependency.

**Spec:** `docs/superpowers/specs/2026-12-14-m13-ui-redesign-design.md` (read it first: the palette table, the text rules, the motion table and "Decisions from the builder check" are binding). Mockups the user approved: `.superpowers/brainstorm/2224-1797225380/content/backroom-cards.html` (layout and motion) and `card-faces.html` option B (card face); git-ignored, on this machine only.

**Plan review (2026-12-14):** an Opus review of this plan against the code found the issues folded in below (option labels parsed by `lib/maths.ts`, contrast tests, unmounted pages, stored results, replays on `hidden` pages, test breakages, task order). The rulings it needed are in "Rulings" at the end.

## Global Constraints

- Product rules (`CLAUDE.md`): no number from an LLM; grade against Villain's range; the range shown is the range used; a formula shown reproduces the API's number; amounts in bb.
- Palette (start values; tune only for contrast, keeping the character): ground `#1d1a18`, bar `#181513`, panel `#24201d`, plate `#2b2622`, line `#3a332d` (decorative hairlines only), ink `#f1e9dc`, muted `#a99d8d`, disabled text `#5e554b` (new `--color-text-disabled`; inactive text is exempt from contrast), brass `#d4a85a`, on-brass `#1d1a18`, selection `#33291b`, villain `#e0a08f`, felt radial `#6e2323`→`#561a1b`→`#431415`, rail `#2e211b` edge `#4a362a`, card face `#f6efe3`, suit red `#a3261f`, suit black `#1d1a18`, card back lattice `#7a2a26`/`#5a1d1b` in a bone border; verdicts best `#9fc98a`, fine `#c9c27a`, mistake `#e0a05a`, blunder `#e0705f`; error and warning in the same warm family. `--color-text-faint` stays at least 4.5:1 on every surface it sits on; `--control-border` stays at least 3:1 (a lighter warm grey, not the line colour). Tokens are written `#rrggbb` or `rgb()` and live in `src/styles/tokens*.css` (the contrast test parses only those), never in `global.css`.
- Contrast is enforced by `frontend/src/lib/contrastPairs.test.ts`: every pair there keeps passing, and each new role token gets a pair (villain on panel, on-brass on brass, ink on selection, the action colours at 3:1, error and warning at 4.5:1 on the panel, verdict colours on the panel, muted ink on the plate, text on the felt at its lightest point).
- Brass marks only: the primary action, the current selection, the user's seat and line, focus rings, chips, chart lines.
- Fonts: Hanken Grotesk for everything; Gloock only for the wordmark, page titles, the verdict word and the big Progress figures. Self-hosted from npm, never a CDN. `font-synthesis: none`; `tabular-nums` on compared figures. **`font-family` is set only on `body` and on elements that use `--font-display`** (so the e2e wide-font override, which targets `body, button, select, input`, still reaches all body text).
- Type scale: re-value `--text-*` to a ratio of about 1.2 with `--text-2xs` at 11 px or more; add `--text-2xl` and `--text-display` for the Gloock verdict and Progress figures. Every `font-size` stays a token (`src/test/styles.test.ts`). Radii: `--radius-lg` 10 px (panels), `--radius-md` 8 px (controls), cards 5 px.
- Labels, table heads, captions: sentence case, untracked.
- No gradients except the felt; no glows, no `backdrop-filter`, no side-stripe borders, no card inside a card; elevation by lightness.
- Motion tokens: `--dur-micro: 120ms`, `--dur-short: 220ms`, `--dur-med: 420ms`, `--ease-out: cubic-bezier(0.2, 0.8, 0.2, 1)`, `--ease-spring: cubic-bezier(0.3, 1.35, 0.5, 1)` (spring only for the verdict and the pot bump). Never animate layout (width, height, top, left, margin); never `transition: all`. Movement uses `transform` and `opacity`; colour transitions and `stroke-dashoffset` are allowed. Under `prefers-reduced-motion: reduce` every animation is instant: CSS through the global rule, and every `element.animate(...)` call checks `matchMedia('(prefers-reduced-motion: reduce)')` itself and skips (jsdom has no `Element.prototype.animate`: guard the call, or stub it in the Vitest setup).
- **No replays, no blocking.** An animation runs once, when its state changes. Every animation marker (`data-dealing`, `data-flip`, `data-new`, `data-bump`, the verdict entrance, the gauge draw) is removed on `animationend` through component state, so showing a `hidden` page again (Puzzles and Play stay mounted with `hidden`) replays nothing. No animation blocks input or delays focus; no `pointer-events: none` or `inert` while animating.
- **A stored result never animates.** Results carry `fresh: boolean` (true only straight after a Submit; false for `openAttempt` and for a resumed result on reload).
- Copy: one line of facts where there were three; no middle-dot-joined meta strings in visible copy (internal identifiers such as `lib/answer.ts`'s `"name · bb"`, split in `AnswerPanel.tsx`, stay); no em dash in visible prose (the `—` empty-cell placeholder in tables stays); curly apostrophes and quotes in visible prose sentences. **Control labels and accessible names keep their current wording and straight apostrophes** ("Show Villain's range", "Villain's hand") so the e2e locators hold. Hero stays "Hero" in the action log (spec copy rule 6: "You" only where it already is).
- Fit: 1024×768 and 1280×800 as the e2e layout specs assert; top bar one row at 1280 in DejaVu Sans; table text ≥ 11 px. Any change to the answer panel's or result panel's height, or to `--bar-h`, re-runs `npx playwright test -g layout` and `smoke` and retunes `--below-table` (`src/styles/tableLayout.module.css:44-64`) if needed.
- Accessibility: keep roles, accessible names, landmarks, the live announcer, focus order; focus-visible rings appear instantly.
- Git: commit as the user (`spandan3 <62089707+spandan3@users.noreply.github.com>`), no `--author`, no trailers; one commit per task (review fixes as new commits); LF endings.
- Hallmark linter per UI task, with the app built and served (`npm run build` in `frontend/`; the backend is already running at `http://127.0.0.1:8000`):
  `HALLMARK_PUPPETEER="$HOME/.cache/hallmark-tools/node_modules/puppeteer-core" node ~/.claude/skills/hallmark/scripts/sloplint.mjs frontend/src/styles <changed dirs> --genre modern-minimal --render --scope app --url http://127.0.0.1:8000/<route>`
  Always include `frontend/src/styles` (the stamp and tokens live there). The task's files show 0 FAIL, except gate 34 (horizontal scroll) at render widths below 1024 px: the app's minimum width is 1024 (out of scope), an accepted exception listed in the PR, not waivable (floor tier).
- Reviewers of UI tasks get screenshots at 1280×800 and 1024×768 of every screen the task touched (taken with Playwright against the served app or the gallery at `/?gallery`).

## Review Focus

1. **Acting mid-animation.** X, Enter or N pressed while cards deal, the result animates in or the pot slides: the action happens at once. Pinned in Task 6 (App-level unit test) and Task 8 (a Playwright test with motion on, plus a CSS guard against `pointer-events: none` under animation markers).
2. **Reduced motion.** Count-ups show their final value on the first frame; no deal, flip, slide or draw runs; `element.animate` calls are skipped. Pinned in Task 8 (`useCountUp`) and Task 11 (charts).
3. **Replays.** Puzzles → Progress → Puzzles, a settings re-render, a stored result from Progress, or a reload onto a result: no re-deal, no re-count, no re-draw. Pinned in Task 2 (Card markers cleared on `animationend`), Task 8 (`fresh`, and an e2e `getAnimations()` check) and Task 11 (once per page load).
4. **Wide values in the new faces.** Rank "10" on every card size, stacks such as `1000.5 bb`, the longest profile name, folded 5-max seats, all at 1024×768 in DejaVu Sans. Pinned in Task 2 and Task 3 (e2e geometry).
5. **LLM text in the Why tab.** A reworded explanation (`source: "llm"`) has the same section ids and different paragraphs; the verdict section renders first and open, the others collapsed. Pinned in Task 9 with the LLM fixture.

---

### Task 1: Foundations: tokens, fonts, global rules, primitives, floor fixes

**Files:**
- Modify: `frontend/src/styles/tokens.css`, `tokens.ui.css`, `tokens.answer.css`, `tokens.results.css`, `global.css`
- Modify: `frontend/src/main.tsx` (font imports), `frontend/package.json` + lock
- Modify: `frontend/src/components/ui/ui.module.css`, `ui/ConfirmDialog.tsx`
- Create: `frontend/src/styles/utilities.module.css` (`.srOnly`)
- Modify: every module with its own `.srOnly` copy; every module with `text-transform: uppercase` or `var(--tracking-caps)`/label `letter-spacing`: `AnswerPanel.module.css:30`, `OptionsTable.module.css:28`, `MathsPanel.module.css:30`, `SessionHands.module.css:27`, `Seat.module.css:110,129,158,178`, `HistoryPanel.module.css:22-23,165`, `Play.module.css:161`, `Progress.module.css:98,102,235`, `ResultSummary.module.css:72`, `ShortcutsOverlay.module.css:48` (the guard finds any others)
- Modify: side stripes and blur, removed here: `ResultSummary.module.css:8`, `HandAnalysis.module.css:42`, `Progress.module.css:161`, `ShortcutsOverlay.module.css:9`; colour literals into tokens: `AnswerPanel.module.css:712,729-730`, `ShortcutsOverlay.module.css:8`, `ui.module.css:284`
- Modify: `frontend/src/lib/contrastPairs.test.ts` (new pairs)
- Modify: `frontend/e2e/smoke.spec.ts:176,197` (the focus-ring colour), `frontend/e2e/helpers.ts` (await `document.fonts.ready` before measuring)
- Test: `frontend/src/test/styles.test.ts`

**Interfaces:**
- Produces: keep every existing token name (re-value, not rename). Add `--color-brass` (and point `--color-accent`, `--color-focus` at it), `--color-plate`, `--color-line`, `--color-selection`, `--color-villain`, `--color-text-disabled`, `--color-error`, `--color-warning` (re-valued), `--dur-micro`, `--dur-short`, `--dur-med`, `--ease-spring`, `--font-display` (`'Gloock', ui-serif, serif`), `--text-2xl`, `--text-display`; `--font-sans` and `--font-card` become `'Hanken Grotesk Variable', ui-sans-serif, system-ui, sans-serif`. Old `--duration-fast|base|slow` alias micro|short|med; `--duration-flip` and `--duration-deal-in` become `var(--dur-med)`; `--ease-out` takes the new value.
- Produces: `utilities.module.css` exports `srOnly`.

- [ ] **Step 1: Failing guards** in `styles.test.ts`, `describe('back room rules')`, scanning every `*.css` under `src/` with comments stripped:
  - `no tracked capitals`: no `text-transform: uppercase|capitalize`; no `letter-spacing: var(--tracking-caps)`.
  - `no transition: all`: no `transition`/`transition-property` value containing the word `all`.
  - `colours live in tokens`: no `#hex`, `rgb(`, `hsl(` or `oklch(` outside `src/styles/tokens*.css`.
  - `no backdrop blur`: no `backdrop-filter`.
  - `no side stripes`: no `border-left`/`border-inline-start` of 2px or more.
  - `animations never block input`: no `pointer-events: none` in a rule whose selector contains `data-dealing`, `data-flip`, `data-new` or `data-bump`.
- [ ] **Step 2: Run** `npm test -- src/test/styles.test.ts` in `frontend/`. Expected: the new guards FAIL, listing offenders (the last one may already pass: keep it as a guard).
- [ ] **Step 3: Fonts**: `npm i @fontsource-variable/hanken-grotesk @fontsource/gloock`; import both in `main.tsx` before `global.css`.
- [ ] **Step 4: Tokens** per Global Constraints: palette, type scale, radii, motion; remove the old greens, the blue card back and the green glow; answer-panel and results tokens re-pointed (brass submit, plate controls; action colours muted warm tones, start fold `#c97a6a`, passive `#a9b7a0`, aggressive `#d4a85a`, each ≥ 3:1 on the panel). Literal colours found by the guard move into tokens.
- [ ] **Step 5: Contrast pairs**: add the new pairs listed in Global Constraints to `contrastPairs.test.ts`; tune token values until it passes.
- [ ] **Step 6: Global rules** in `global.css`: first non-empty line the Hallmark stamp (Step 9); `html, body { overflow-x: clip; }`; `font-synthesis: none`; `::selection` brass on ground; `scrollbar-color` from tokens; keep the reduced-motion block. Check once that the e2e "no sideways scroll" assertions (`layout.spec.ts:52`, the `smoke` result tests) still fail on a deliberately wide element with `clip` in place; record the result in the report.
- [ ] **Step 7: Primitives** in `ui.module.css`: disabled buttons and selects change fill, ink (`--color-text-disabled`) and cursor, not opacity alone; `:active { transform: scale(0.97) }` (`--dur-micro`); the modal dialog `max-width: min(28rem, 100% - 2 * var(--page-gutter))`, no `vw`; a solid backdrop token. Replace every `.srOnly` copy with `utilities.module.css`. Remove the side stripes (a 1 px line all round or none) and the overlay's `backdrop-filter` (solid backdrop token).
- [ ] **Step 8: Sentence-case labels**: delete the uppercase transforms and tracking listed in Files; write any capitals typed in TSX labels in sentence case (accessible names unchanged unless the visible label changes; then its tests change in this commit).
- [ ] **Step 9: Hallmark stamp**: run `node ~/.claude/skills/hallmark/scripts/theme.mjs scaffold --custom --redesign full --scope app --dir <a temp dir outside the repo>`; copy only its printed stamp skeleton to the top of `global.css`, filled: `theme: custom`, `idea: "a private card room at night"`, `vibe: "warm charcoal, oxblood baize, bone cards, brass"`, paper dark, display Gloock (high-contrast serif), accent warm brass, `shape: app screen`, `redesign: full`. Do not copy its `tokens.css`/`base.css` into the project.
- [ ] **Step 10: e2e helpers**: `smoke.spec.ts:176,197` expect the brass focus ring colour (`rgb(...)` of `--color-brass`); `helpers.ts` awaits `page.evaluate(() => document.fonts.ready)` in the layout/fit helpers before measuring.
- [ ] **Step 11: Run** `npm test`, `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run build`, `npm run e2e`. Expected: all PASS.
- [ ] **Step 12: Lint and look**: sloplint `frontend/src/styles frontend/src/components/ui` with `--url http://127.0.0.1:8000/`: 0 FAIL in those files (gate 34 below 1024 excepted). Screenshots of Puzzles, Play, Progress, Settings at both sizes.
- [ ] **Step 13: Commit** `feat(ui): Back room tokens, fonts and primitives; Hallmark floor guards`.

### Task 2: Card face: large index, corner suit; markers that clear

**Files:**
- Modify: `frontend/src/components/Card/Card.tsx`, `Card.module.css`, `frontend/src/lib/dealTiming.ts` (`RUNOUT_BASE_MS` follows `--dur-med`, 420)
- Test: `frontend/src/components/Card/Card.test.tsx`, `frontend/src/lib/dealTiming.test.ts` (if it pins 380)

**Interfaces:**
- Consumes: Task 1 tokens.
- Produces: unchanged `Card` props and accessible names; `data-dealing` and `data-flip` present only until the element's `animationend`, then removed (component state).

- [ ] **Step 1: Failing tests** in `Card.test.tsx`:
  - `rank large top-left, one suit shape bottom-right`: `<Card card="Jd" />` has exactly one `<text>` (content `J`, `x="9"`, `y="47"`, font-size `50`) and one nested `<svg x="44" y="76" width="48" height="56">` holding a `<path>`; no text node contains `♦`.
  - `"10" fits`: `<Card card="Th" />` text `10` with font-size `44` and letter-spacing `-4`.
  - `keeps its names`: `Jack of diamonds`; face-down `face-down card`.
  - `the deal marker clears when the deal ends`: `<Card card="Jd" dealDelayMs={0} />` has `data-dealing="true"`; after `fireEvent.animationEnd(el)` it has no `data-dealing`; a re-render with the same props does not bring it back.
  - `the flip marker clears the same way`.
- [ ] **Step 2: Run** `npm test -- Card`. Expected: FAIL.
- [ ] **Step 3: Implement**: in the 100×140 box, the rank `<text x="9" y="47">` (font-size 50; 44 with letter-spacing -4 for two characters); the suit via `SuitShape` in `<svg x="44" y="76" width="48" height="56" viewBox="0 0 100 100" preserveAspectRatio="xMaxYMax meet">`; no second corner, no centre pip; radius 5 units scaled; the oxblood-lattice back in a bone border. Deal: slide from above, slight rotation settle, fade (`--dur-med`, `--ease-out`); flip: `rotateY` (`--dur-med`). The markers are state set from the props on mount/prop change and cleared on `animationend`.
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- table-geometry`. Expected: PASS.
- [ ] **Step 5: Screenshots**: a puzzle table and the log's small cards at both sizes; check "10" and the small cards by eye.
- [ ] **Step 6: Commit** `feat(ui): large-index card face with a corner suit`.

### Task 3: The table: felt, rail, seats, chips, pot

**Files:**
- Modify: `frontend/src/components/Table/Table.module.css`, `Seat/Seat.tsx`, `Seat/Seat.module.css`, `Seat/ChipStack.tsx`, `TableCentre/TableCentre.tsx`, `TableCentre/TableCentre.module.css`, `frontend/src/styles/tableLayout.module.css` (only if a margin needs it)
- Test: `TableCentre/TableCentre.test.tsx`, `Seat/Seat.test.tsx`

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces: `TableCentre` sets `data-bump="true"` on the pot when the pot amount grows between renders within one hand (not on mount, not on a decrease, not on a new hand), cleared on `animationend`.

- [ ] **Step 1: Failing tests**: `TableCentre` `pot bumps once when it grows` (pot 10 → 16: `data-bump="true"`; after `animationEnd` gone; same pot rerender: absent; first render at 16: absent); `pot text has no middle dot` (`potText`, `TableCentre.tsx:43`: the pot line and any side-pot line are separate elements or joined by a comma). `Seat` `a folded 5-max seat keeps its profile badge` (folded seat with a profile and `showProfile`: badge text present).
- [ ] **Step 2: Run** `npm test -- TableCentre Seat`. Expected: FAIL.
- [ ] **Step 3: Implement** per spec "The table": oxblood felt, dark wooden rail with a hairline edge, no bright trim; plates on `--color-plate` with a line border, Hero's plate a brass line; profile badge in muted ink (shown again on folded seats where the plate has room: M12 open item); dealer button bone and charcoal; bets as a brass chip and amount; bets slide toward the pot at the end of a street (`transform`, `--dur-med`) and the pot bumps (`--ease-spring`, `--dur-short`). Check Villain's bet against the board at 1024 in DejaVu Sans (M11 open item, about 2 px slack today).
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- table-geometry play5`. Expected: PASS at both sizes, wide-font runs included.
- [ ] **Step 5: Lint and screenshots** (`--url /`, `/play`, and gallery `/?gallery` for 5-max folded seats and a side pot), both sizes.
- [ ] **Step 6: Commit** `feat(ui): Back room table, seats and chip motion`.

### Task 4: Shared Tabs and Disclosure primitives

**Files:**
- Create: `frontend/src/components/ui/Tabs.tsx`, `ui/Disclosure.tsx` (styles in `ui/ui.module.css`)
- Modify: `frontend/src/components/ui/index.ts`
- Test: `frontend/src/components/ui/ui.test.tsx`

**Interfaces:**
- Produces:
  - `Tabs<T extends string>(props: { label: string; tabs: { id: T; label: string }[]; selected: T; onSelect: (id: T) => void; panel: (id: T) => ReactNode; className?: string }) ` with a `ref` of type `TabsHandle = { focus: (id?: T) => void }` (focuses the given tab, or the selected one). WAI-ARIA tabs: ArrowLeft/Right wrap, Home, End select and focus; roving `tabIndex`; `aria-selected`, `aria-controls`, `aria-labelledby`. The brass indicator is one element under the tab list positioned by CSS variables `--tab-index` and `--tab-count` set on the list (equal-width slots) or by measured offsets applied as `transform`; the panel fades in (`opacity`, `--dur-short`).
  - `Disclosure(props: { summary: ReactNode; defaultOpen?: boolean; children: ReactNode; className?: string })` on native `<details>`/`<summary>`; a chevron that rotates; content fades in.
- [ ] **Step 1: Failing tests** in `ui.test.tsx`: the four keyboard cases ported from `DecisionDetails.test.tsx`; ARIA attributes and roving tabindex; `focus('b')` focuses tab b; `the indicator follows the selection` (the list's `--tab-index` style is `1` when the second tab is selected; or, if offsets are measured, stub `HTMLElement.prototype.offsetLeft/offsetWidth` and assert the transform); `Disclosure` closed by default, open with `defaultOpen`, toggles on summary click.
- [ ] **Step 2: Run** `npm test -- ui`. Expected: FAIL.
- [ ] **Step 3: Implement** as specified.
- [ ] **Step 4: Run** `npm test -- ui`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): shared Tabs and Disclosure primitives`.

### Task 5: Top bar and page change

**Files:**
- Modify: `frontend/src/components/TopBar/TopBar.tsx`, `TopBar.module.css`, `frontend/src/lib/play.ts:121` (the tally text), `frontend/src/app/App.module.css` (`.progress`, the Progress and Settings root), `frontend/src/styles/tableLayout.module.css` (`.main`, the Puzzles root), `frontend/src/components/Play/Play.module.css` (the Play root class)
- Test: `TopBar/TopBar.test.tsx`, `frontend/src/lib/play.test.ts`, `frontend/e2e/layout.spec.ts` (run)

**Interfaces:**
- Consumes: Task 1 (`--font-display`), `Button`.
- [ ] **Step 1: Failing tests**: `TopBar` `no emoji in the bar` (text has none of `♠♣♥♦`); `the wordmark uses the display face` (the element with text `Poker Puzzle Trainer` has the wordmark class); `the nav indicator follows the page` (the nav's `--nav-index` style is `0` on puzzles and `2` on progress). `play.test.ts`: the session tally text has no `·` (e.g. `+3.5 bb, 12 hands` or two elements; keep its `aria-label` "Session tally").
- [ ] **Step 2: Run** `npm test -- TopBar play`. Expected: FAIL.
- [ ] **Step 3: Implement**: the Gloock wordmark (no emoji, no logo tile); the three nav links with a sliding brass indicator positioned by `--nav-index` (`transform`, `--dur-med`); the `?` through `Button` (closes the M11 bespoke-`?` item); controls 32 to 40 px. A page root fades up 6 px (`--dur-med`) when the user navigates to it: Puzzles `.main`, Play's root, `App.module.css .progress`; triggered by a `data-entering` marker set on navigation and cleared on `animationend` (not on mount at first load, not on re-render).
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- layout smoke`. Expected: PASS, the bar one row at 1280 in DejaVu Sans.
- [ ] **Step 5: Lint and screenshots** (`--url /`, `/play`, `/progress`), both sizes.
- [ ] **Step 6: Commit** `feat(ui): Back room top bar, sliding nav indicator, page fade`.

### Task 6: Question screen: answer panel and action log

**Files:**
- Modify: `frontend/src/components/AnswerPanel/AnswerPanel.tsx`, `AnswerPanel.module.css`, `HistoryPanel/HistoryPanel.tsx`, `HistoryPanel.module.css`, `frontend/src/app/usePuzzleFlow.ts:86-87` (em dash in visible text), `frontend/src/app/App.module.css`
- Test: `AnswerPanel/AnswerPanel.test.tsx`, `HistoryPanel/HistoryPanel.test.tsx`, `frontend/src/app/App.test.tsx`, `frontend/src/test/styles.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 2.
- Produces: `HistoryPanel` marks lines appended since the previous render with `data-new="true"`, cleared on `animationend`.
- [ ] **Step 1: Failing tests**:
  - `HistoryPanel`: `only appended lines animate` (3 actions → 4: exactly the 4th has `data-new`; after `animationEnd` none; unchanged rerender: none); `the heading is visually hidden` (the "Action" `h2` has the `srOnly` class; the `aside` keeps its name "Action").
  - `styles.test.ts`: `the unset slider thumb is visible` (no `opacity: 0` in the `.slider[data-unset]::-webkit-slider-thumb` / `::-moz-range-thumb` rules of `AnswerPanel.module.css`).
  - `AnswerPanel`: `the practice note has no em dash` ("Practice — this attempt won’t count…" becomes "Practice: this attempt won’t count…"; update `AnswerPanel.test.tsx:54-56` and `App.test.tsx:957`).
  - `App.test.tsx`: `acting during the deal`: on a fresh puzzle, immediately fill equity, press `x`, then `Enter` (shortcuts on) → the submit request goes out once with check (no wait for animations).
- [ ] **Step 2: Run** `npm test -- AnswerPanel HistoryPanel styles App`. Expected: FAIL.
- [ ] **Step 3: Implement** the approved mockup: equity row with the brass fill; action buttons on plate with a control border, selected in the selection colour with a brass border; Submit brass with its key hint at ≥ 4.5:1 (Hallmark 40); the percent input at least 32 px tall (Hallmark 39b); the unset thumb visible. The log: street names with small cards, Hero and Villain lines (villain colour), "Hero to act" in brass on the selection colour (wording unchanged), the heading visually hidden, new lines fading up 8 px (`--dur-short`).
- [ ] **Step 4: Run** `npm test`, `npx playwright test -g layout`, `npm run e2e -- smoke`. Expected: PASS (retune `--below-table` if the panel height changed).
- [ ] **Step 5: Lint and screenshots** (`--url /`): fresh puzzle, filled answer, bet sizes open, both sizes.
- [ ] **Step 6: Commit** `feat(ui): Back room answer panel and action log`.

### Task 7: Backend display strings and display-time label format

**Files:**
- Modify: `backend/src/poker_trainer/api/text.py:38` (`JUDGED_ON_RANGE`), the intent-flag sentences in `puzzle/grade.py`, the notes in `puzzle/model.py` (curly apostrophes, no em dash; words otherwise unchanged), `backend/src/poker_trainer/explain/format.py:100` (`bb_label`), the explanation templates in `backend/src/poker_trainer/explain/` (tightened wording)
- Modify: `frontend/src/lib/format.ts:78` (`bbLabel`), `frontend/src/lib/result.ts:137` (`FOLD_NOTE`)
- Do **not** modify `puzzle/solve.py` labels: `frontend/src/lib/maths.ts:94` parses them and stored puzzles carry them.
- Test: backend tests that pin these strings, including `backend/tests/api/data/attempt_results.json` (`test_attempt_result_matches_saved_output`), `backend/tests/explain/test_format.py:84-85`; frontend `src/lib/format.test.ts:99-102`, `HandReveal.test.tsx:30`, `HandAnalysis.test.tsx:202`, `ResultSummary.test.tsx:28`; regenerated fixtures

- [ ] **Step 1: Failing tests first**: backend `JUDGED_ON_RANGE == "Graded against Villain’s range."` (curly apostrophe); `bb_label("Villain bets 6 — Hero calls")` renders `"Villain bets 3 bb: Hero calls"` (the chips-to-bb conversion as today, the separator a colon); frontend `bbLabel` the same; `judgedNote` returns the new note, and the fold note (`FOLD_NOTE`) reads `"Graded against Villain’s range, not the cards he showed."` or is dropped in favour of the one note (rule: keep a fold variant only if its words differ meaningfully; record the choice). Run `uv run pytest -m "not slow"` and `npm test -- format result`. Expected: FAIL.
- [ ] **Step 2: Implement** the string changes; `bb_label`/`bbLabel` replace the ` — ` separator with `: ` at display time (stored labels and `maths.ts` parsing untouched; add a `maths.test.ts` case proving the check-branch formula still parses a stored em-dash label). Tighten template wording: words only, no number, formula, section id or field change; guardrail tests stay green.
- [ ] **Step 3: Update** `attempt_results.json` and the other pinned strings; regenerate frontend fixtures (`uv run python -m poker_trainer.api.dev_fixtures ../frontend/src/test/fixtures` from `backend/`, about 5 minutes) and `git checkout` every fixture whose only change is last-digit floats.
- [ ] **Step 4: Run** backend `uv run pytest -m "not slow"`, `uv run ruff check`, `uv run ruff format --check`; frontend `npm test`, `npm run e2e -- smoke`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: shorter display strings; option labels shown with a colon`.

### Task 8: Result panel, count-up, Details behind Why, the W shortcut

**Files:**
- Create: `frontend/src/lib/useCountUp.ts`
- Modify: `frontend/src/components/ResultSummary/ResultSummary.tsx`, `ResultSummary.module.css`, `frontend/src/lib/result.ts` (`verdictLine`, `guessText` without middle dots), `frontend/src/app/App.tsx`, `frontend/src/app/usePuzzleFlow.ts` (`fresh`), `frontend/src/components/Decision/DecisionDetails.tsx` (`reveal(tab?)`), `frontend/src/lib/shortcuts.ts`, `frontend/src/components/ShortcutsOverlay/ShortcutsOverlay.tsx` (the `Results` group), `frontend/src/dev/entries/results.tsx` (gallery props), `frontend/src/test/synthetic.ts` or a fixture edit (a Blunder result for screenshots)
- Test: `frontend/src/lib/useCountUp.test.ts`, `ResultSummary/ResultSummary.test.tsx`, `frontend/src/lib/result.test.ts`, `Play/HandAnalysis.test.tsx` (uses `gradeLine`), `frontend/src/app/App.test.tsx`, `frontend/src/app/usePuzzleFlow.test.tsx`, `frontend/src/lib/shortcuts.test.ts`, `ShortcutsOverlay.test.tsx`, `frontend/e2e/smoke.spec.ts`, `frontend/e2e/layout.spec.ts`

**Interfaces:**
- Consumes: Task 7 strings.
- Produces: `useCountUp(target: number, opts: { format: (n: number) => string; animate: boolean; durationMs?: number }): string`. Returns `format(target)` at once when `animate` is false or reduced motion is set; otherwise animates from 0 when `target` first appears or changes, and its last frame equals `format(target)` exactly. Callers render the full value in an accessible label or `srOnly` text so assertions and screen readers see the final value.
- Produces: `usePuzzleFlow` result state gains `fresh: boolean` (true only after a Submit; false from `openAttempt` and from resuming a result on reload). `App` feeds it to `ResultSummary` (`animate`), the seat `flip` and `TableCentre`'s `dealFrom` (a stored result shows Villain's cards and the run-out without animation).
- Produces: `ResultSummary` props: `onWhy: () => void` (replaces `onDetails`), `whyExpanded: boolean`, `animate: boolean`. The Why button is a toggle with `aria-expanded={whyExpanded}` and `aria-controls` the Details region id.
- Produces: `DecisionDetailsHandle.reveal(tab?: TabId)`: selects `tab` if given (and stores it), scrolls into view, focuses that tab. App calls it from an effect after `detailsOpen` becomes true (Details mounts only when open).
- Produces: shortcut id `why` on key `w`: `ShortcutId` gains `'why'`, `LETTERS` gains `w: 'why'`, `ShortcutGroup` gains `'Results'` (added to the overlay's `GROUPS`), `puzzlesOnly: true`, label "Open the explanation", a `keyToCommand` test row `['w','why']`. App handles it only when the puzzle state is a result: Details closed → open on Why; open → focus the Why tab (no toggle).
- Produces: `App` state `detailsOpen: boolean`, persisted under `localStorage` key `ppt.detailsOpen.v1` (`'1'`/`'0'`, default closed).
- [ ] **Step 1: Failing tests**:
  - `useCountUp` (fake timers with `toFake: ['setTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance']`): reduced motion → first render `format(target)`; `animate: false` → `format(target)`; animates and ends exactly at `format(69.2)` with `formatPct`; no restart on a re-render with the same target.
  - `ResultSummary`: the verdict line without `·`; a gauge row for equity (estimate, actual, score tag); a range-read row only when `range_read_asked`; the intent flag as one line when present; the judged note equals `result.judged_on_range_note` (or the fold variant); `Why` has `aria-expanded` and calls `onWhy`; Next keeps its `N` hint and `data-primary-focus`.
  - `result.test.ts` and `HandAnalysis.test.tsx`: `verdictLine`/`guessText`/`gradeLine` outputs without middle dots (e.g. `Check, 0.17 bb behind Bet 50%`).
  - `usePuzzleFlow.test.tsx`: `fresh` true after submit, false after `openAttempt`, false after a reload resumes a result.
  - `shortcuts.test.ts`: `w` maps to `why`, Puzzles only; `ShortcutsOverlay.test.tsx`: W listed under Results on Puzzles, absent on Play.
  - `App.test.tsx`: after Submit, Details is not rendered and Why has `aria-expanded="false"`; Why opens it and the `Why` tab has focus even when `ppt.resultTab.v2` is `options`; W does the same, and W again focuses the Why tab; Why again closes it and stores `'0'`; once open it stays open for the next result and after a reload; pressing N straight after Submit goes to the next puzzle at once; a result opened from history renders with `animate` false (no `data-flip` on Villain's cards). Update `App.test.tsx:237-240` and other Details-dependent tests to open Details first.
  - e2e: update `smoke.spec.ts` (the Details-tab sections at about lines 45-55, 82, 332, 384-385, 584-612, 660-700) and `layout.spec.ts:129` to open Details first; add `result panel fits` (fixture `attempt_bet`, which has the range read and an intent flag: no vertical page scroll with Details closed and Next fully in view, at 1024×768 and 1280×800 in the wide font); add `acting mid-animation` (motion on: press X, Enter right after `goto` with equity filled, and N right after Submit; each acts at once); add `nothing replays` (after a Submit, go to Progress and back: `document.getAnimations()` filtered to the table and result panel has length 0).
- [ ] **Step 2: Run** the listed unit tests. Expected: FAIL.
- [ ] **Step 3: Implement** per spec "Puzzles, result" and builder-check decision 3: the result fades up in the answer panel's slot (the answer panel unmounts as today; focus moves to Next at once); the verdict word in Gloock (`--text-display`) in its verdict colour, scale-and-fade in (`--ease-spring`, ≤ 520 ms); the verdict line; gauge rows (estimate mark, actual mark, the gap drawn with `scaleX` from the left, `--dur-med`); score tags; the intent flag line; the judged note; Why (secondary toggle) and Next (brass). Animations only when `animate`. Update the gallery entry (`dev/entries/results.tsx`) to the new props; add a Blunder example for screenshots.
- [ ] **Step 4: Run** `npm test`, `npm run typecheck`, `npx playwright test -g layout`, `npm run e2e -- smoke layout`. Expected: PASS (retune `--below-table` if needed).
- [ ] **Step 5: Lint and screenshots** (`--url /` after a Submit): Best and Blunder results, one with the range read and an intent flag, Details open and closed, both sizes.
- [ ] **Step 6: Commit** `feat(ui): compact result panel, count-up, Details behind Why (W)`.

### Task 9: Details content: Why, Options, Maths, Range, Hand

**Files:**
- Modify: `frontend/src/components/Decision/DecisionDetails.tsx` (+ css) onto `Tabs` (keeping `reveal(tab?)` from Task 8 and the `ppt.resultTab.v2` key); `Explanation/ExplanationPanel.tsx` (+ css); `Decision/OptionsTable.*`, `MathsPanel.*`, `RangePanel.*`, `RangeGrid.*`, `CategoryTable.*`; `HandReveal/HandReveal.*`
- Test: `DecisionDetails.test.tsx`, `ExplanationPanel.test.tsx`, `MathsPanel.test.tsx`, `RangePanel.test.tsx`, `OptionsTable.test.tsx`, `frontend/e2e/smoke.spec.ts:391` (footer)

**Interfaces:**
- Consumes: Task 4 `Tabs`, `Disclosure`; Task 8 `reveal(tab?)`.
- [ ] **Step 1: Failing tests**:
  - `ExplanationPanel`: `headline, then verdict first and open, hand and villain collapsed` (template fixture: the first section rendered is `verdict`, its `<details>` has `open`; `hand` and `villain` follow, closed); `the same with LLM text` (the `source: "llm"` fixture); footer one short sentence: template with no fallback `Written by the trainer from the graded numbers.`; LLM `Reworded by <model>; every number was checked.` (update `smoke.spec.ts:391`).
  - `DecisionDetails`: existing keyboard and tab tests pass through `Tabs`; `reveal('why')` selects and focuses Why.
  - `MathsPanel`: every formula and number assertion unchanged; role labels `Your play`, `Best play`.
  - `RangePanel`: the toggle's selected state is not a second brass fill (Hallmark F4).
- [ ] **Step 2: Run** `npm test -- Decision Explanation`. Expected: FAIL.
- [ ] **Step 3: Implement**: tabs on `Tabs`; the Why tab per builder-check decision 2 (verdict first, `Disclosure` per section, `defaultOpen` when `section.id === 'verdict'`); Options, Maths, Range, Hand restyled with sentence-case heads and less prose around the numbers (short labels instead of sentences; never drop a number, a formula or its inputs); range grid fills in brass.
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- smoke layout`. Expected: PASS.
- [ ] **Step 5: Lint and screenshots**: every tab (Range on via Settings), both sizes.
- [ ] **Step 6: Commit** `feat(ui): Details tabs on the shared Tabs; Why leads with the verdict`.

### Task 10: Play screens

**Files:**
- Modify: `frontend/src/components/Play/StartPanel.tsx`, `PlayPage.tsx` (incl. `:337` middle dots), `HandOverPanel.tsx` (incl. `:47`), `SessionHands.tsx`, `SessionHands.module.css`, `HandAnalysis.tsx` (incl. `:59-65`), `Play.module.css`, `HandAnalysis.module.css`; `frontend/src/components/HistoryPanel/HistoryPanel.tsx` and `frontend/src/lib/history.ts` ("No action yet" after an all-in run-out)
- Test: `Play/PlayPage.test.tsx` (StartPanel and HandOverPanel have no test files of their own), `Play/HandAnalysis.test.tsx`, `Play/SessionHands.test.tsx`, `HistoryPanel/HistoryPanel.test.tsx:104,134`, `frontend/src/lib/history.test.ts`, e2e `play.spec.ts`, `play5.spec.ts`, `layout.spec.ts`

**Interfaces:**
- Consumes: Tasks 1 to 9.
- [ ] **Step 1: Failing tests** (in `PlayPage.test.tsx` unless noted): the start screen has its title, the `Table` radiogroup and `Start session`; the bot rules sit inside a closed `<details>` whose summary is named "How the bots play"; the hand-over panel is one result line plus `Next hand`, no `·`; `HandAnalysis`: the not-graded label is `nowrap` and no `·` joins its meta; `SessionHands`: the list scrolls inside its panel (scroll class on the list container); `history.test.ts`/`HistoryPanel.test.tsx`: no "No action yet" under a street that came after an all-in run-out.
- [ ] **Step 2: Run** `npm test -- Play HistoryPanel history`. Expected: FAIL.
- [ ] **Step 3: Implement**: start screen (Gloock title, Heads-up / 5-max, Start, rules behind the disclosure); the table screens with the new material and a newly dealt board card flipping in; hand over as one line and Next hand, the pot sliding to the winner's seat (`transform`, `--dur-med`, marker cleared on `animationend`); session hands scrolling inside its panel at 1024 (M12 open item); hand analysis restyled; the all-in placeholder fix.
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- play play5 layout` (`play5` live test with `--repeat-each 3`, no flake). Expected: PASS.
- [ ] **Step 5: Lint and screenshots** (`--url /play`): start, heads-up hand, hand over, 5-max hand, side pot, analysis, both sizes.
- [ ] **Step 6: Commit** `feat(ui): Back room Play screens`.

### Task 11: Progress

**Files:**
- Modify: `frontend/src/components/Progress/ProgressPage.tsx`, `StatTiles.tsx` (incl. `:78`), `TrendCharts.tsx`, `LeakList.tsx`, `HistoryTable.tsx`, `DailyGoal.tsx` (`:43`), `Breakdowns.tsx` (its tabs onto `Tabs`), `Progress.module.css`, `frontend/src/components/Charts/LineChart.tsx`, `BarChart.tsx`, `Charts.module.css`, `frontend/src/dev/entries/progress.tsx` (gallery props)
- Create: `frontend/src/lib/onceFlag.ts` (`seenThisLoad(key: string): boolean`, module-level, true after the first call per page load)
- Test: `Progress/ProgressPage.test.tsx` (tiles found by `getByTestId('tile-…')`: keep the test ids), `Progress/*.test.tsx`, `Charts/LineChart.test.tsx`, `frontend/src/lib/onceFlag.test.ts`

**Interfaces:**
- Consumes: Task 4 `Tabs`; Task 8 `useCountUp`.
- Produces: `LineChart` prop `drawIn: boolean`, owned by the parent: `TrendCharts` passes `!seenThisLoad('progress-charts')` captured once on mount. Progress is unmounted when you leave it (`App.tsx:311,324`), so "once" means once per page load: the figures count up and the lines draw on the first visit after a load, and later visits show them at rest.
- [ ] **Step 1: Failing tests**: `onceFlag` (first call false, then true; a module reset in the test restores it); `ProgressPage`: figures in a row (each `tile-…` test id still present, no `.tile` box class), labels in sentence case; first mount counts up (final value reached and present in the accessible text at once), a remount shows the final value with no animation; `DailyGoal` text has no `·`; `StatTiles` no `·`; `LineChart`: `drawIn` true sets the draw class on the line, false does not; `Breakdowns` uses `Tabs` (keyboard test).
- [ ] **Step 2: Run** `npm test -- Progress Charts onceFlag`. Expected: FAIL.
- [ ] **Step 3: Implement** per spec "Progress": Gloock title; the figure row (Gloock `--text-display` figures, muted units) between hairlines; charts in brass on hairline grids, axes kept; the line draws once (`stroke-dashoffset`) then the area fades in; leak list and history table restyled, sentence-case heads.
- [ ] **Step 4: Run** `npm test`, `npm run typecheck`, `npm run e2e -- layout`. Expected: PASS.
- [ ] **Step 5: Lint and screenshots** (`--url /progress`), both sizes.
- [ ] **Step 6: Commit** `feat(ui): Back room Progress`.

### Task 12: Settings, the shortcuts overlay and dialogs

**Files:**
- Modify: `frontend/src/components/Settings/SettingsPage.tsx` (+ css), `ShortcutsOverlay/ShortcutsOverlay.tsx` (+ css), `ui/ConfirmDialog.tsx`, `ui/Toggle.tsx`
- Test: `Settings/SettingsPage.test.tsx`, `ShortcutsOverlay/ShortcutsOverlay.test.tsx`, `ui/ui.test.tsx`
- [ ] **Step 1: Failing tests**: `SettingsPage`: one column of grouped rows (no Panel per group); exactly one help line, on the range setting, reading `Grading is the same either way.`; every toggle keeps its accessible name. `ShortcutsOverlay`: opens with the fade-and-scale class. `ConfirmDialog`: opens with the fade-and-scale class and keeps its focus handling.
- [ ] **Step 2: Run** `npm test -- Settings ShortcutsOverlay ui`. Expected: FAIL.
- [ ] **Step 3: Implement**: Settings per spec (Gloock title, grouped rows, brass toggles); overlay and dialogs as solid panels over the solid backdrop, fade and scale from 0.98 (`--dur-short`).
- [ ] **Step 4: Run** `npm test`, `npm run e2e -- layout dialog`. Expected: PASS.
- [ ] **Step 5: Lint and screenshots** (`--url /settings`, the overlay open, a dialog open), both sizes.
- [ ] **Step 6: Commit** `feat(ui): Back room Settings, overlay and dialogs`.

### Task 13: Sweep, unslop and the finish

**Files:** any file a finding points at; this plan (follow-ups and open items); `CLAUDE.md` status line.

- [ ] **Step 1: Full sweep** with the app built and served: `sloplint frontend/src --genre modern-minimal --render --scope app --kept --url` for `/`, `/play`, `/progress`, `/settings`. Expected: 0 FAIL apart from gate 34 below 1024 (listed); each REFLEX fixed or waived in the stamp with `/* Hallmark · waive <gate> · <evidence> · <reason> */`; `--kept` reports no lost link, field, handler or test hook. Keep `.hallmark/compare.html` for the PR.
- [ ] **Step 2: unslop**: run the `unslop:unslop` skill on Puzzles, Play and Progress; fix the findings that fit the spec, list the rest with reasons.
- [ ] **Step 3: All checks** from `CLAUDE.md` (backend pytest, ruff check, ruff format --check; frontend test, lint, typecheck, format:check, build, e2e). Expected: all PASS.
- [ ] **Step 4: Before/after screenshots** of every screen at both sizes.
- [ ] **Step 5: Record** follow-ups and open items below; update `CLAUDE.md`'s status line (M13 done; next M14).
- [ ] **Step 6: Commit** `fix(ui): Hallmark sweep and unslop pass; docs: M13 status`.

## Rulings (from the plan review)

- Option labels (`puzzle/solve.py`) stay as stored; the colon appears at display time in `bbLabel`/`bb_label`. Cost if wrong: none to data; one display helper each side.
- Control labels and accessible names keep straight apostrophes; curly quotes apply to visible prose. Avoids churning e2e locators for no visible gain.
- The action log keeps "Hero" (spec copy rule 6); the mockup's "You" in the log is not adopted.
- "Once" on Progress means once per page load (Progress unmounts on leave).
- W focuses the Why tab when Details is already open; the Why button toggles.
- The answer panel does not fade out (it unmounts on result, as today); only the result fades in.
- Gate 34 below 1024 px is an accepted floor exception, not a waiver.
- The `—` empty-cell placeholder in tables stays; internal `"name · bb"` identifiers stay.

## Follow-ups and open items

### M13 status (2026-12-14): done, final whole-branch review clean

All 13 tasks are built on `m13-ui-redesign` (PR #10), each reviewed by Opus with its fix rounds done; the final whole-branch review (Opus) found no Critical issue, its one fix wave (`d798b7a`) passed a scoped re-review. The controller's ledger (git-ignored) is `.superpowers/sdd/2026-12-14-m13-ui-redesign/progress.md`; the shared subagent instructions sit beside it. Hallmark's render linter needs `puppeteer-core` in `~/.cache/hallmark-tools`.

Commits (`git log fa2f4e4..HEAD`, oldest first):
- Design and plan: `b535e88`, `5259b7b`, `fd36763`, `b5be3d2`, `ae35920`; status docs `24408ec`, `ac29911`.
- Task 1 tokens, fonts, primitives: `c31ea8a`, `2ea77d3`.
- Task 2 card face: `d533f04`, `16cae15`.
- Task 3 table, seats, chip motion: `e141ca0`, `e991b0e`, `906bfb1`.
- Task 4 Tabs and Disclosure: `6e54248`, `64ab318`.
- Task 5 top bar, nav indicator, page fade: `1f66350`.
- Task 6 answer panel and action log: `a1e160c`, `e2646c8`.
- Task 7 display strings: `23582a2`, `cbda28e`.
- Task 8 result panel, count-up, Why: `1e7812f`.
- Task 9 Details tabs: `6bd4aef`, `36aedcc`.
- Task 10 Play screens: `f3c1ae0`.
- Task 11 Progress: `c8439f8`, `ade1421`, `ce28985`.
- Task 12 Settings, overlay, dialogs: `2f379ce`.
- Task 13 sweep: `1b5119c`, `00f51c0`, `f386850` (parked fixes), `ebf5431` (Hallmark sweep and unslop pass), `98f77f5` (docs).
- Final review fix wave: `d798b7a` (reduced-motion markers clear through the global 0 s rule instead of `animation: none`; the answer panel's size and intent rows reveal once behind `data-reveal`; Tabs and Disclosure check their own target; pot and stack fades only on a change, not on mount; tokens M13 left unused removed; curly apostrophes in visible prose; Settings labels match the toggle rows).

Rulings made during Tasks 1 to 4:
- Contrast-driven token values: disabled text `#8c8071`, faint `#9a8e7e`, verdict blunder `#ec8472`, badge text `#cfc4b2` (all above the spec's start values, for AA).
- `overflow-x: clip` stays (Hallmark floor); the e2e sideways checks measure through it with `sidewaysOverflow()` in `e2e/helpers.ts`.
- Every face-up card at a seat stands clear of its plate (the corner suit must show); e2e `table-geometry` asserts it.
- The pot bumps once when a street's bets are collected (bets in front go to 0), not on each bet; a hand-ending collection may bump too.
- A one-line Hallmark stamp pointer heads one CSS file per linted directory (the linter wants a stamp per directory).

Rulings made during Tasks 5 to 13:
- Task 5: the page-enter marker lives in one hook (`lib/usePageEnter.ts`); the wordmark shows at every width; `?` keeps its `<kbd>`.
- Task 6: the action-kind colour bars are gone; the 1024 action log may wrap.
- Task 7: `bb_label` keeps the existing "Hero calls" to "you call" rewrite, only the separator changes; `judgedNote` returns the API's note for every hand (no fold variant).
- Task 8: `lib/useFadeOnChange.ts` stops the pot and stack fades replaying on show; the verdict line drops "You:"; gate 26a on ResultSummary is the same false positive as on Seat and Table.
- Task 9: Why sections are `<summary>` disclosures (spec builder-check decision 2); the verdict is sorted first client-side.
- Task 10: the hand-end pot bump runs first, then the slide to the winner (the slide waits for the bump's end or cancel).
- Task 13: the dev gallery CSS carries a stamp pointer; the stamp records the handlers the Why and Tabs move dropped (`onDetails`, `select(tab)`, `onNext={onNext}`) and waives gate 39b for the Settings toggle rows (a whole row with label, description and switch, not a button); unslop pass: chrome text uses weight 600 at most (700 stays on card indices and seat plates) and a leak's cost is quiet figure text, not a badge; `--dur-countup` is tied to `COUNT_UP_MS` by a test.

KEEP rulings (Task 13, no change):
- "off by N pts" shows its final value while the actual counts up: it is a stated fact, not a counted figure.
- The unset slider's hollow thumb sits at the midpoint; the "–%" box says it is unset.
- At 1024 the action log wraps "opens to 2.5 bb"; the hand-over panel wraps to two rows; nothing is clipped.
- The pot slide fades toward the winner rather than landing on the plate.
- Why sections are `<summary>` disclosures, not headings (spec builder-check decision 2).
- Charts below the fold draw on mount (spec: "draws itself once"). Daily-goal met bars stay brass (a chart mark).
- `--color-backdrop` stays 82% alpha ("solid" means no blur).

PR notes:
- Gate 34 below 1024 px (including the dialog width) is an accepted floor exception.
- Gate 26a on the Seat, Table and ResultSummary directories is a linter false positive: the global focus ring covers their buttons.
- `overflow-x: clip` hides content below the 1024 px minimum.
- Check CI's Linux layout e2e: the wordmark now shows at every width.
- The session hands list shows about 3 rows at 1280×800 (it scrolls).
- Before and after screenshots of every screen at 1280×800 and 1024×768: `.superpowers/sdd/2026-12-14-m13-ui-redesign/shots/task-13/` (git-ignored); Hallmark's side-by-side `.hallmark/compare.html` (git-ignored).

Final whole-branch review rulings:
- A marker set while Play is `hidden` plays once when Play is shown again: a delayed first run, not a replay. Accepted.
- `usePageEnter`'s per-render ref callback is correct on React 19 and costs almost nothing. Accepted.
- The two Important findings (stuck markers under reduced motion; the answer panel's size and intent rows replaying on show) were fixed in `d798b7a`, which also removed Card's reduced-motion "still" masking.

Unslop findings not applied (Task 13), with reasons:
- Verdict and score pills ("great", "Mistake" in the hand-analysis chips): the spec keeps pills for the pot and badges, and these are badges.
- Hallmark WARNs left: 41 (`--answer-intent-selected-text` on `--answer-bg`, the pair passes the contrast test), 49 ("Most EV lost" tag inside a decision chip: the chip wraps by design), F3 (no `text-wrap: balance` on the action log's street heads: one or two words each).

Open items for M14 (profile tuning): the backlog in `docs/villain.md`. Small UI items carried (none blocks):
- A shared `useOneShot()` hook for the ~12 copies of the marker life cycle (`animationend`/`animationcancel` ref callback): about 100 lines.
- Progress shows two different streaks ("Streak 9, best 15" and the daily goal's "current streak 2, best 27") with labels that don't tell them apart (predates M13).
- MathsPanel's heading puts "Your play" and "Best play" side by side with only a gap.
- `useAppearMarker`'s `animationcancel` path has no test.
- A few error texts in `usePuzzleFlow.ts` still use straight apostrophes ("Can't reach the server", "Couldn't load a puzzle", "Couldn't submit").
