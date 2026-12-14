import { StrictMode } from 'react'
import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import type { AttemptIn, AttemptResult, PuzzleView, SettingsView } from '../api/types'
import { attemptFixture, puzzleFixture, settingsFixture } from '../test/fixture'
import type { FlowApi } from './usePuzzleFlow'
import { GENERATION_FAILED, SETTINGS_FAILED, SKIP_CONFIRM_MS, usePuzzleFlow } from './usePuzzleFlow'

const STALE =
  'Villain model changed since this puzzle was generated; custom sizes are disabled for this puzzle'

const BODY: AttemptIn = { equity_guess: 0.5, option: 1 }

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function withId(view: PuzzleView, id: number): PuzzleView {
  return { ...view, id }
}

/** A spying fake API: every method is a `vi.fn`, answering from fixtures by default. */
function fakeApi(overrides: Partial<FlowApi> = {}) {
  let nextId = 100
  const api = {
    currentPuzzle: vi.fn<FlowApi['currentPuzzle']>(async () => null),
    newPuzzle: vi.fn<FlowApi['newPuzzle']>(async () =>
      withId(puzzleFixture('flop_unopened'), nextId++),
    ),
    getPuzzle: vi.fn<FlowApi['getPuzzle']>(async (id) => withId(puzzleFixture('river'), id)),
    getAttempt: vi.fn<FlowApi['getAttempt']>(async () => attemptFixture('bet')),
    submitAttempt: vi.fn<FlowApi['submitAttempt']>(async () => attemptFixture('bet')),
    getSettings: vi.fn<FlowApi['getSettings']>(async () => settingsFixture()),
    patchSettings: vi.fn<FlowApi['patchSettings']>(async (patch) => ({
      ...settingsFixture(),
      ...patch,
    })),
    checkLlm: vi.fn<FlowApi['checkLlm']>(async () => settingsFixture()),
    ...overrides,
  }
  return api
}

const strict = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>

function setup(api: FlowApi) {
  return renderHook(() => usePuzzleFlow(api), { wrapper: strict })
}

async function answering(result: ReturnType<typeof setup>['result']) {
  await waitFor(() => expect(result.current.state.kind).toBe('answering'))
  const state = result.current.state
  if (state.kind !== 'answering') throw new Error('not answering')
  return state
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('loading', () => {
  it('resumes the current puzzle: one GET, no POST, even under StrictMode', async () => {
    const view = puzzleFixture('turn')
    const api = fakeApi({ currentPuzzle: vi.fn(async () => view) })
    const { result } = setup(api)
    const state = await answering(result)
    expect(state.view).toBe(view)
    expect(api.currentPuzzle).toHaveBeenCalledTimes(1)
    expect(api.newPuzzle).not.toHaveBeenCalled()
    expect(api.getSettings).toHaveBeenCalledTimes(1)
  })

  it('posts one new puzzle when there is no current one (404), with the stored street', async () => {
    window.localStorage.setItem('ppt.street', 'river')
    const api = fakeApi()
    const { result } = setup(api)
    await answering(result)
    expect(api.currentPuzzle).toHaveBeenCalledTimes(1)
    expect(api.newPuzzle).toHaveBeenCalledTimes(1)
    expect(api.newPuzzle).toHaveBeenCalledWith({ street: 'river' })
    expect(result.current.street).toBe('river')
  })

  it('ignores a stored street that is not a street', async () => {
    window.localStorage.setItem('ppt.street', 'showdown')
    const api = fakeApi()
    const { result } = setup(api)
    await answering(result)
    expect(api.newPuzzle).toHaveBeenCalledWith({ street: null })
  })

  it('shows "couldn\'t generate" on 503, and Retry loads again', async () => {
    const api = fakeApi({
      newPuzzle: vi
        .fn<FlowApi['newPuzzle']>()
        .mockRejectedValueOnce(new ApiError(503, 'generation failed'))
        .mockResolvedValueOnce(puzzleFixture('river')),
    })
    const { result } = setup(api)
    await waitFor(() => expect(result.current.state.kind).toBe('error'))
    const state = result.current.state
    if (state.kind !== 'error') throw new Error()
    expect(state.message).toBe(GENERATION_FAILED)
    act(() => state.retry())
    const next = await answering(result)
    expect(next.view.street).toBe('river')
    // the retry resumes first, as the first load did
    expect(api.currentPuzzle).toHaveBeenCalledTimes(2)
  })

  it('reports a network failure with a retry', async () => {
    const api = fakeApi({
      currentPuzzle: vi.fn().mockRejectedValue(new ApiError(0, 'Failed to fetch')),
    })
    const { result } = setup(api)
    await waitFor(() => expect(result.current.state.kind).toBe('error'))
    const state = result.current.state
    if (state.kind !== 'error') throw new Error()
    expect(state.message).toMatch(/can't reach the server/i)
    expect(state.previous).toBeNull()
  })

  it('a settings failure on load is not an error: play goes on', async () => {
    const api = fakeApi({ getSettings: vi.fn().mockRejectedValue(new ApiError(0, 'down')) })
    const { result } = setup(api)
    await answering(result)
    expect(result.current.settings).toBeNull()
  })
})

describe('skip and next', () => {
  it('needs a second N to skip, within the confirmation window', async () => {
    const api = fakeApi()
    const { result } = setup(api)
    const first = await answering(result)
    act(() => result.current.requestSkip())
    expect(result.current.state).toMatchObject({ kind: 'answering', skipPending: true })
    expect(api.newPuzzle).toHaveBeenCalledTimes(1)
    act(() => result.current.requestSkip())
    const second = await answering(result)
    expect(second.view.id).not.toBe(first.view.id)
    expect(api.newPuzzle).toHaveBeenCalledTimes(2)
  })

  it('the skip prompt lapses after the window, and Escape cancels it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const api = fakeApi()
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.requestSkip())
    act(() => vi.advanceTimersByTime(SKIP_CONFIRM_MS + 1))
    expect(result.current.state).toMatchObject({ skipPending: false })
    act(() => result.current.requestSkip())
    act(() => result.current.cancelSkip())
    expect(result.current.state).toMatchObject({ skipPending: false })
    act(() => result.current.requestSkip())
    expect(result.current.state).toMatchObject({ skipPending: true })
    expect(api.newPuzzle).toHaveBeenCalledTimes(1)
  })

  it('N after a result loads the next puzzle at once; repeats send one request', async () => {
    const next = deferred<PuzzleView>()
    const api = fakeApi()
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.submit(BODY))
    await waitFor(() => expect(result.current.state.kind).toBe('result'))
    vi.mocked(api.newPuzzle).mockReturnValueOnce(next.promise)
    act(() => {
      result.current.requestSkip()
      result.current.requestSkip()
    })
    act(() => result.current.newPuzzle())
    expect(api.newPuzzle).toHaveBeenCalledTimes(2)
    // while loading, what was shown is kept (no collapse)
    expect(result.current.state).toMatchObject({ kind: 'loading' })
    const state = result.current.state
    if (state.kind !== 'loading') throw new Error()
    expect(state.previous?.result).not.toBeNull()
    await act(async () => next.resolve(withId(puzzleFixture('river'), 7)))
    expect(result.current.state).toMatchObject({ kind: 'answering', view: { id: 7 } })
  })

  it('a new puzzle never resumes: only POST after the first load', async () => {
    const api = fakeApi()
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.newPuzzle())
    await waitFor(() => expect(api.newPuzzle).toHaveBeenCalledTimes(2))
    expect(api.currentPuzzle).toHaveBeenCalledTimes(1)
  })

  it('setStreet stores the choice and the next POST uses it', async () => {
    const api = fakeApi()
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.setStreet('turn'))
    expect(window.localStorage.getItem('ppt.street')).toBe('turn')
    act(() => result.current.newPuzzle())
    await waitFor(() => expect(api.newPuzzle).toHaveBeenLastCalledWith({ street: 'turn' }))
    act(() => result.current.setStreet(null))
    expect(window.localStorage.getItem('ppt.street')).toBeNull()
  })
})

describe('submit', () => {
  it('submits once and shows the result', async () => {
    const pending = deferred<AttemptResult>()
    const api = fakeApi({ submitAttempt: vi.fn(() => pending.promise) })
    const { result } = setup(api)
    const state = await answering(result)
    act(() => {
      result.current.submit(BODY)
      result.current.submit(BODY)
    })
    expect(result.current.state.kind).toBe('submitting')
    // nothing else happens while submitting: no skip, no new puzzle
    act(() => {
      result.current.requestSkip()
      result.current.newPuzzle()
    })
    expect(api.newPuzzle).toHaveBeenCalledTimes(1)
    // opening a stored puzzle or attempt is ignored too, and says so
    const opened: boolean[] = []
    act(() => {
      opened.push(result.current.openPuzzle(5))
      opened.push(result.current.openAttempt(6))
    })
    expect(opened).toEqual([false, false])
    expect(api.getPuzzle).not.toHaveBeenCalled()
    await act(async () => pending.resolve(attemptFixture('bet')))
    expect(api.submitAttempt).toHaveBeenCalledTimes(1)
    expect(api.submitAttempt).toHaveBeenCalledWith(state.view.id, BODY)
    expect(result.current.state).toMatchObject({ kind: 'result', view: state.view })
  })

  it('409 "Villain model changed" shows the error and disables custom sizes', async () => {
    const api = fakeApi({ submitAttempt: vi.fn().mockRejectedValue(new ApiError(409, STALE)) })
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.submit({ equity_guess: 0.5, custom_to: 9 }))
    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        kind: 'answering',
        error: STALE,
        customDisabledReason: STALE,
      }),
    )
  })

  it('another 409 (a concurrent submit) shows the error but keeps custom sizes', async () => {
    const api = fakeApi({
      submitAttempt: vi.fn().mockRejectedValue(new ApiError(409, 'concurrent submit, try again')),
    })
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.submit({ equity_guess: 0.5, custom_to: 9 }))
    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        kind: 'answering',
        error: 'concurrent submit, try again',
        customDisabledReason: null,
      }),
    )
  })

  it('a disabled custom size stays disabled after a later, different error', async () => {
    const api = fakeApi({
      submitAttempt: vi
        .fn()
        .mockRejectedValueOnce(new ApiError(409, STALE))
        .mockRejectedValueOnce(new ApiError(422, [{ msg: 'bad equity' }])),
    })
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.submit({ equity_guess: 0.5, custom_to: 9 }))
    await waitFor(() => expect(result.current.state).toMatchObject({ error: STALE }))
    act(() => result.current.submit(BODY))
    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        error: 'bad equity',
        customDisabledReason: STALE,
      }),
    )
  })

  it('422 keeps the answer for editing with the validation messages', async () => {
    const api = fakeApi({
      submitAttempt: vi.fn().mockRejectedValue(new ApiError(422, [{ msg: 'one' }, { msg: 'two' }])),
    })
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.submit(BODY))
    await waitFor(() =>
      expect(result.current.state).toMatchObject({ kind: 'answering', error: 'one; two' }),
    )
  })

  it('a network failure returns to answering: submitting again sends the current answer', async () => {
    const api = fakeApi({
      submitAttempt: vi
        .fn<FlowApi['submitAttempt']>()
        .mockRejectedValueOnce(new ApiError(0, 'Failed to fetch'))
        .mockResolvedValueOnce(attemptFixture('fold')),
    })
    const { result } = setup(api)
    const state = await answering(result)
    act(() => result.current.submit(BODY))
    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        kind: 'answering',
        error: expect.stringMatching(/answer is kept/) as unknown,
      }),
    )
    // no automatic resend: the user edits and submits, and that body is what is sent
    const edited: AttemptIn = { equity_guess: 0.3, option: 0 }
    act(() => result.current.submit(edited))
    await waitFor(() => expect(result.current.state.kind).toBe('result'))
    expect(api.submitAttempt).toHaveBeenCalledTimes(2)
    expect(api.submitAttempt).toHaveBeenLastCalledWith(state.view.id, edited)
  })
})

describe('settings', () => {
  it('patches a setting and keeps the server view', async () => {
    const api = fakeApi()
    const { result } = setup(api)
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    act(() => {
      void result.current.setSetting({ show_pot_odds: false })
    })
    expect(result.current.settings?.show_pot_odds).toBe(false)
    expect(api.patchSettings).toHaveBeenCalledWith({ show_pot_odds: false })
    await waitFor(() => expect(result.current.notice).toBeNull())
  })

  it('a failed save reverts the control and warns', async () => {
    const save = deferred<SettingsView>()
    const api = fakeApi({ patchSettings: vi.fn(() => save.promise) })
    const { result } = setup(api)
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    act(() => {
      void result.current.setSetting({ profile: 'lag' })
    })
    expect(result.current.settings?.profile).toBe('lag')
    await act(async () => save.reject(new ApiError(0, 'down')))
    expect(result.current.settings?.profile).toBeNull()
    expect(result.current.notice).toBe(SETTINGS_FAILED)
    act(() => result.current.dismissNotice())
    expect(result.current.notice).toBeNull()
  })

  it('an older failed save does not revert a newer one', async () => {
    const first = deferred<SettingsView>()
    const second = deferred<SettingsView>()
    const api = fakeApi({
      patchSettings: vi
        .fn<FlowApi['patchSettings']>()
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise),
    })
    const { result } = setup(api)
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    act(() => {
      void result.current.setSetting({ show_pot_odds: false })
    })
    act(() => {
      void result.current.setSetting({ show_pot_odds: true })
    })
    await act(async () => second.resolve({ ...settingsFixture(), show_pot_odds: true }))
    await act(async () => first.reject(new ApiError(0, 'down')))
    expect(result.current.settings?.show_pot_odds).toBe(true)
    expect(result.current.notice).toBeNull()
  })
})

describe('the local model check', () => {
  const ready: SettingsView = {
    ...settingsFixture(),
    llm_provider: 'ollama',
    llm_status: 'ready',
    llm_model: 'llama3.2:3b',
    llm_detail: null,
  }

  it('replaces the llm fields with the response and resolves true', async () => {
    const api = fakeApi({ checkLlm: vi.fn(async () => ready) })
    const { result } = setup(api)
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    let ok: boolean | undefined
    await act(async () => {
      ok = await result.current.checkLlm()
    })
    expect(ok).toBe(true)
    expect(result.current.settings?.llm_status).toBe('ready')
    expect(result.current.settings?.llm_model).toBe('llama3.2:3b')
  })

  it('keeps the settings and resolves false when the check fails', async () => {
    const api = fakeApi({
      checkLlm: vi.fn(async () => {
        throw new ApiError(0, 'down')
      }),
    })
    const { result } = setup(api)
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    const before = result.current.settings
    let ok: boolean | undefined
    await act(async () => {
      ok = await result.current.checkLlm()
    })
    expect(ok).toBe(false)
    expect(result.current.settings).toEqual(before)
  })

  it('a later PATCH answer with an older llm status leaves the check result in place', async () => {
    const save = deferred<SettingsView>()
    const api = fakeApi({
      patchSettings: vi.fn(() => save.promise),
      checkLlm: vi.fn(async () => ready),
    })
    const { result } = setup(api)
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    act(() => {
      void result.current.setSetting({ show_pot_odds: false })
    })
    await act(async () => {
      await result.current.checkLlm()
    })
    expect(result.current.settings?.llm_status).toBe('ready')
    // the PATCH read the cached probe: older than the check
    await act(async () => {
      save.resolve({
        ...settingsFixture(),
        show_pot_odds: false,
        daily_goal: 17,
        llm_status: 'unavailable',
        llm_detail: 'old',
      })
      await save.promise
    })
    expect(result.current.settings?.llm_status).toBe('ready')
    expect(result.current.settings?.llm_detail).toBeNull()
    expect(result.current.settings?.daily_goal).toBe(17)
    expect(result.current.settings?.show_pot_odds).toBe(false)
  })

  it('only the latest of two checks applies', async () => {
    const first = deferred<SettingsView>()
    const second = deferred<SettingsView>()
    const checkLlm = vi
      .fn<FlowApi['checkLlm']>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const { result } = setup(fakeApi({ checkLlm }))
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    act(() => {
      void result.current.checkLlm()
      void result.current.checkLlm()
    })
    await act(async () => {
      second.resolve(ready)
      await second.promise
    })
    await act(async () => {
      first.resolve({ ...ready, llm_status: 'unavailable', llm_detail: 'older' })
      await first.promise
    })
    expect(result.current.settings?.llm_status).toBe('ready')
  })
})

describe('settings that fail to load', () => {
  it('sets settingsError, and reloadSettings retries', async () => {
    const getSettings = vi
      .fn<FlowApi['getSettings']>()
      .mockRejectedValueOnce(new ApiError(0, 'down'))
      .mockResolvedValue(settingsFixture())
    const { result } = setup(fakeApi({ getSettings }))
    await waitFor(() => expect(result.current.settingsError).toBe(true))
    expect(result.current.settings).toBeNull()
    act(() => result.current.reloadSettings())
    expect(result.current.settingsError).toBe(false)
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    expect(result.current.settingsError).toBe(false)
  })

  it('a retry that fails again keeps the error', async () => {
    const getSettings = vi.fn<FlowApi['getSettings']>().mockRejectedValue(new ApiError(0, 'down'))
    const { result } = setup(fakeApi({ getSettings }))
    await waitFor(() => expect(result.current.settingsError).toBe(true))
    act(() => result.current.reloadSettings())
    await waitFor(() => expect(getSettings).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.settingsError).toBe(true))
  })
})

describe('settings races and errors', () => {
  const ready: SettingsView = {
    ...settingsFixture(),
    llm_provider: 'ollama',
    llm_status: 'ready',
    llm_model: 'llama3.2:3b',
    llm_detail: null,
  }

  it('the first GET does not overwrite a field a PATCH changed while it was in flight', async () => {
    const load = deferred<SettingsView>()
    const patchSettings = vi.fn<FlowApi['patchSettings']>(async (patch) => ({
      ...settingsFixture(),
      ...patch,
    }))
    const { result } = setup(fakeApi({ getSettings: vi.fn(() => load.promise), patchSettings }))
    expect(result.current.settings).toBeNull()
    await act(async () => {
      await result.current.setSetting({ show_pot_odds: false })
    })
    expect(result.current.settings?.show_pot_odds).toBe(false)
    await act(async () => {
      load.resolve({ ...settingsFixture(), show_pot_odds: true })
      await load.promise
    })
    expect(result.current.settings?.show_pot_odds).toBe(false)
  })

  it('a PATCH that lands before the first GET keeps its fields, and the GET still brings the probe', async () => {
    const load = deferred<SettingsView>()
    const patchSettings = vi.fn<FlowApi['patchSettings']>(async (patch) => ({
      ...settingsFixture(),
      llm_status: 'unavailable' as const,
      llm_detail: 'Not checked yet.',
      llm_model: null,
      ...patch,
    }))
    const { result } = setup(fakeApi({ getSettings: vi.fn(() => load.promise), patchSettings }))
    await act(async () => {
      await result.current.setSetting({ show_pot_odds: false })
    })
    expect(result.current.settings?.llm_detail).toBe('Not checked yet.')
    await act(async () => {
      load.resolve({ ...ready, show_pot_odds: true })
      await load.promise
    })
    expect(result.current.settings?.show_pot_odds).toBe(false)
    expect(result.current.settings?.llm_status).toBe('ready')
    expect(result.current.settings?.llm_detail).toBe(ready.llm_detail)
  })

  it('a check that started after the first GET was sent wins over its probe', async () => {
    const load = deferred<SettingsView>()
    const api = fakeApi({
      getSettings: vi.fn(() => load.promise),
      patchSettings: vi.fn(async (patch) => ({ ...settingsFixture(), ...patch })),
      checkLlm: vi.fn(async () => ready),
    })
    const { result } = setup(api)
    await act(async () => {
      await result.current.setSetting({ show_pot_odds: false })
      await result.current.checkLlm()
    })
    expect(result.current.settings?.llm_status).toBe('ready')
    await act(async () => {
      load.resolve({ ...settingsFixture(), llm_status: 'off' })
      await load.promise
    })
    expect(result.current.settings?.llm_status).toBe('ready')
  })

  it('a queued update is not overwritten by an optimistic one (functional update)', async () => {
    const save = deferred<SettingsView>()
    const api = fakeApi({
      patchSettings: vi.fn(() => save.promise),
      checkLlm: vi.fn(async () => ready),
    })
    const { result } = setup(api)
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    // the check's answer and a toggle land in one batch
    await act(async () => {
      const check = result.current.checkLlm()
      await check
      void result.current.setSetting({ show_pot_odds: false })
    })
    expect(result.current.settings?.llm_status).toBe('ready')
    expect(result.current.settings?.show_pot_odds).toBe(false)
  })

  it('a failed save reverts only its own field and keeps a newer check', async () => {
    const save = deferred<SettingsView>()
    const api = fakeApi({
      patchSettings: vi.fn(() => save.promise),
      checkLlm: vi.fn(async () => ready),
    })
    const { result } = setup(api)
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    const was = result.current.settings!.show_pot_odds
    act(() => {
      void result.current.setSetting({ show_pot_odds: !was })
    })
    expect(result.current.settings?.show_pot_odds).toBe(!was)
    await act(async () => {
      await result.current.checkLlm()
    })
    await act(async () => {
      save.reject(new ApiError(0, 'down'))
      await save.promise.catch(() => undefined)
    })
    expect(result.current.settings?.show_pot_odds).toBe(was)
    expect(result.current.settings?.llm_status).toBe('ready')
  })

  it('settingsError clears once a PATCH has filled the settings', async () => {
    const getSettings = vi.fn<FlowApi['getSettings']>().mockRejectedValue(new ApiError(0, 'down'))
    const patchSettings = vi.fn<FlowApi['patchSettings']>(async (patch) => ({
      ...settingsFixture(),
      ...patch,
    }))
    const { result } = setup(fakeApi({ getSettings, patchSettings }))
    await waitFor(() => expect(result.current.settingsError).toBe(true))
    await act(async () => {
      await result.current.setSetting({ show_pot_odds: false })
    })
    expect(result.current.settings).not.toBeNull()
    expect(result.current.settingsError).toBe(false)
  })
})

describe('setSetting result', () => {
  it('resolves true when the save succeeds and false when it fails', async () => {
    const patchSettings = vi
      .fn<FlowApi['patchSettings']>()
      .mockResolvedValueOnce(settingsFixture())
      .mockRejectedValueOnce(new ApiError(0, 'down'))
    const { result } = setup(fakeApi({ patchSettings }))
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    let saved: boolean | undefined
    await act(async () => {
      saved = await result.current.setSetting({ daily_goal: 12 })
    })
    expect(saved).toBe(true)
    await act(async () => {
      saved = await result.current.setSetting({ daily_goal: 15 })
    })
    expect(saved).toBe(false)
  })
})

describe('deferred start', () => {
  it('loads no puzzle while disabled, then loads once when enabled (settings load at once)', async () => {
    const api = fakeApi()
    const { result, rerender } = renderHook(({ enabled }) => usePuzzleFlow(api, { enabled }), {
      wrapper: strict,
      initialProps: { enabled: false },
    })
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    expect(api.currentPuzzle).not.toHaveBeenCalled()
    expect(api.newPuzzle).not.toHaveBeenCalled()
    rerender({ enabled: true })
    await waitFor(() => expect(result.current.state.kind).toBe('answering'))
    rerender({ enabled: false })
    rerender({ enabled: true })
    expect(api.currentPuzzle).toHaveBeenCalledTimes(1)
    expect(api.newPuzzle).toHaveBeenCalledTimes(1)
    expect(api.getSettings).toHaveBeenCalledTimes(1)
  })
})

describe('fresh: a result straight after a Submit (it animates), not a stored one', () => {
  it('is true after a submit', async () => {
    const { result } = setup(fakeApi())
    await answering(result)
    act(() => result.current.submit(BODY))
    await waitFor(() => expect(result.current.state.kind).toBe('result'))
    expect(result.current.state).toMatchObject({ kind: 'result', fresh: true })
  })

  it('is false after openAttempt, even straight after a submit', async () => {
    const { result } = setup(fakeApi())
    await answering(result)
    act(() => result.current.submit(BODY))
    await waitFor(() => expect(result.current.state.kind).toBe('result'))
    act(() => result.current.openAttempt(41))
    await waitFor(() =>
      expect(result.current.state).toMatchObject({ kind: 'result', fresh: false }),
    )
  })

  it('is false for a result shown after a reload', async () => {
    // a reload resumes only an unanswered puzzle (the API's current puzzle 404s once answered),
    // so the only result a reloaded page shows is a stored one, opened from history
    const api = fakeApi()
    const first = setup(api)
    await answering(first.result)
    act(() => first.result.current.submit(BODY))
    await waitFor(() => expect(first.result.current.state.kind).toBe('result'))
    first.unmount()
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.openAttempt(41))
    await waitFor(() =>
      expect(result.current.state).toMatchObject({ kind: 'result', fresh: false }),
    )
  })
})

describe('opening stored puzzles and results', () => {
  it('openPuzzle shows that puzzle, answering', async () => {
    const api = fakeApi()
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.openPuzzle(7))
    expect(result.current.state.kind).toBe('loading')
    const state = await answering(result)
    expect(state.view.id).toBe(7)
    expect(api.getPuzzle).toHaveBeenCalledWith(7)
    expect(state.error).toBeNull()
  })

  it('openAttempt fetches the attempt, then its puzzle, and shows the stored result', async () => {
    const stored = attemptFixture('bet')
    const api = fakeApi({
      getAttempt: vi.fn(async () => stored),
      getPuzzle: vi.fn(async (id) => withId(puzzleFixture('river'), id)),
    })
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.openAttempt(41))
    await waitFor(() => expect(result.current.state.kind).toBe('result'))
    const state = result.current.state
    if (state.kind !== 'result') throw new Error('not a result')
    expect(api.getAttempt).toHaveBeenCalledWith(41)
    expect(api.getPuzzle).toHaveBeenCalledWith(stored.attempt.puzzle_id)
    expect(state.result).toBe(stored)
    expect(state.view.id).toBe(stored.attempt.puzzle_id)
  })

  it('Next puzzle works after openAttempt, as after a submit', async () => {
    const api = fakeApi()
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.openAttempt(41))
    await waitFor(() => expect(result.current.state.kind).toBe('result'))
    act(() => result.current.requestSkip())
    const state = await answering(result)
    expect(state.view.id).toBe(101)
    expect(api.newPuzzle).toHaveBeenCalledTimes(2)
  })

  it('loads one at a time: a second open while one loads is ignored', async () => {
    const slow = deferred<PuzzleView>()
    const api = fakeApi({ getPuzzle: vi.fn(() => slow.promise) })
    const { result } = setup(api)
    await answering(result)
    const opened: boolean[] = []
    act(() => {
      opened.push(result.current.openPuzzle(1))
      opened.push(result.current.openPuzzle(2))
      opened.push(result.current.openAttempt(3))
    })
    expect(opened).toEqual([true, false, false]) // ignored opens say so
    expect(api.getPuzzle).toHaveBeenCalledTimes(1)
    expect(api.getAttempt).not.toHaveBeenCalled()
    await act(async () => slow.resolve(withId(puzzleFixture('river'), 1)))
    expect((await answering(result)).view.id).toBe(1)
  })

  it('an open failure goes to the error state, and Retry tries again', async () => {
    const getPuzzle = vi
      .fn<FlowApi['getPuzzle']>()
      .mockRejectedValueOnce(new ApiError(404, 'puzzle not found'))
      .mockImplementation(async (id) => withId(puzzleFixture('river'), id))
    const api = fakeApi({ getPuzzle })
    const { result } = setup(api)
    await answering(result)
    let accepted = false
    act(() => {
      accepted = result.current.openPuzzle(9)
    })
    expect(accepted).toBe(true)
    await waitFor(() => expect(result.current.state.kind).toBe('error'))
    const error = result.current.state
    if (error.kind !== 'error') throw new Error('not an error')
    expect(error.message).toContain("isn't stored")
    expect(error.previous?.view.id).toBe(100)
    act(() => error.retry())
    expect((await answering(result)).view.id).toBe(9)
  })

  it('a failed attempt fetch shows an error with Retry', async () => {
    const getAttempt = vi
      .fn<FlowApi['getAttempt']>()
      .mockRejectedValueOnce(new ApiError(0, undefined))
      .mockResolvedValue(attemptFixture('bet'))
    const api = fakeApi({ getAttempt })
    const { result } = setup(api)
    await answering(result)
    act(() => result.current.openAttempt(5))
    await waitFor(() => expect(result.current.state.kind).toBe('error'))
    const error = result.current.state
    if (error.kind !== 'error') throw new Error('not an error')
    expect(error.message).toContain("Can't reach the server")
    act(() => error.retry())
    await waitFor(() => expect(result.current.state.kind).toBe('result'))
  })

  it('opening one before the first load counts as the first load: no puzzle is loaded over it', async () => {
    const api = fakeApi()
    const { result, rerender } = renderHook(({ enabled }) => usePuzzleFlow(api, { enabled }), {
      wrapper: strict,
      initialProps: { enabled: false },
    })
    act(() => result.current.openPuzzle(5))
    expect((await answering(result)).view.id).toBe(5)
    rerender({ enabled: true })
    expect(api.currentPuzzle).not.toHaveBeenCalled()
    expect(api.newPuzzle).not.toHaveBeenCalled()
    expect((await answering(result)).view.id).toBe(5)
  })
})
