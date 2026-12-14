import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode, Ref } from 'react'
import type { SettingsPatch, SettingsView } from '../../api/types'
import { GoalInput } from '../Progress/GoalInput'
import { Button, Select, Toggle } from '../ui'
import styles from './Settings.module.css'

export interface SettingsPageProps {
  /** `null` until the first load answers */
  settings: SettingsView | null
  /** the first load failed */
  settingsError: boolean
  onRetry: () => void
  /** saves a change (optimistic; a failed save reverts and the app warns); resolves true when saved */
  onSetting: (patch: SettingsPatch) => Promise<boolean>
  /** re-probes the local model; resolves false when the request failed */
  onCheckLlm: () => Promise<boolean>
  shortcutsOn: boolean
  onShortcutsOn: (on: boolean) => void
  onShowShortcuts: () => void
  /** the page heading, so the app can focus it after a page switch */
  headingRef?: Ref<HTMLHeadingElement>
}

const OFF_TEXT =
  "Explanations come from the trainer's templates. A local model (Ollama) can reword them; see 'Optional: local explanations with Ollama' in the README."

function llmStatusText(s: SettingsView): string {
  const model = s.llm_model ?? 'the local model'
  if (s.llm_status === 'off') return OFF_TEXT
  if (s.llm_status === 'ready') return `Local model: ${model}, ready.`
  const detail = s.llm_detail?.trim()
  return detail
    ? `Local model: ${model}, not available: ${detail}`
    : `Local model: ${model}, not available.`
}

/** A titled group of rows: a region with a heading, rows divided by hairlines (no card). */
function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className={styles.group} aria-labelledby={id}>
      <h3 id={id} className={styles.groupTitle}>
        {title}
      </h3>
      <div className={styles.rows}>{children}</div>
    </section>
  )
}

/** The Settings page: the display choices, the shortcuts, the daily goal and the model status. */
export function SettingsPage({
  settings,
  settingsError,
  onRetry,
  onSetting,
  onCheckLlm,
  shortcutsOn,
  onShortcutsOn,
  onShowShortcuts,
  headingRef,
}: SettingsPageProps) {
  const [checking, setChecking] = useState(false)
  const [checkFailed, setCheckFailed] = useState(false)
  const mounted = useRef(true)
  // Retry unmounts itself: focus goes to the loading status, and back to Retry if it fails again
  const loadingRef = useRef<HTMLParagraphElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const retried = useRef(false)
  const pageRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!retried.current) return
    if (loadingRef.current) loadingRef.current.focus({ preventScroll: true })
    else {
      retried.current = false
      // loaded: the loading status is gone, so the heading takes focus; failed: Retry is back
      if (retryRef.current) retryRef.current.focus({ preventScroll: true })
      else pageRef.current?.querySelector('h2')?.focus({ preventScroll: true })
    }
  }, [settings, settingsError])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const check = async () => {
    if (checking) return
    setChecking(true)
    setCheckFailed(false)
    const ok = await onCheckLlm()
    if (!mounted.current) return
    setChecking(false)
    setCheckFailed(!ok)
  }

  return (
    <div className={styles.page} data-testid="settings-page" ref={pageRef}>
      <h2 className={styles.pageTitle} ref={headingRef} tabIndex={-1}>
        Settings
      </h2>

      {settings === null ? (
        settingsError ? (
          <div className={styles.status} role="alert">
            <span>Settings couldn&apos;t be loaded.</span>
            <Button
              ref={retryRef}
              size="sm"
              onClick={() => {
                retried.current = true
                onRetry()
              }}
            >
              Retry
            </Button>
          </div>
        ) : (
          <p className={styles.status} role="status" ref={loadingRef} tabIndex={-1}>
            Loading settings…
          </p>
        )
      ) : (
        <>
          <Group title="Table">
            <Toggle
              label="Pot odds"
              on={settings.show_pot_odds}
              onChange={(on) => void onSetting({ show_pot_odds: on })}
            />
            <Toggle
              label="Show profile"
              on={settings.show_profile}
              onChange={(on) => void onSetting({ show_profile: on })}
            />
            <Toggle
              label="Show Villain's range"
              description="Grading is the same either way."
              on={settings.show_range}
              onChange={(on) => void onSetting({ show_range: on })}
            />
            <Select
              label="Villain for new puzzles"
              value={settings.profile ?? ''}
              onChange={(value) => void onSetting({ profile: value === '' ? null : value })}
            >
              <option value="">Random</option>
              {settings.profiles.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Group>

          <Group title="Keyboard">
            <Toggle label="Shortcuts" on={shortcutsOn} onChange={onShortcutsOn} />
            <div>
              <Button size="sm" onClick={onShowShortcuts}>
                Show all shortcuts
              </Button>
            </div>
          </Group>

          <Group title="Daily goal">
            <GoalInput goal={settings.daily_goal} onGoal={(n) => onSetting({ daily_goal: n })} />
          </Group>

          <Group title="Explanations">
            <div className={styles.llmRow}>
              <p className={styles.llm} role="status">
                {checkFailed
                  ? "Couldn't check the local model. Try again."
                  : llmStatusText(settings)}
              </p>
              {settings.llm_provider !== 'none' && (
                <Button size="sm" busy={checking} onClick={() => void check()}>
                  {checking ? 'Checking…' : 'Check again'}
                </Button>
              )}
            </div>
          </Group>
        </>
      )}
    </div>
  )
}
