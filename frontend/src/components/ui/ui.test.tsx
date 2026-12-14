import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, createRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Badge, Button, ConfirmDialog, Disclosure, Panel, Select, Tabs, Toggle } from '.'
import type { TabsHandle } from '.'

describe('Button', () => {
  it('shows its variant and size as data attributes', () => {
    render(
      <Button variant="primary" size="sm">
        Go
      </Button>,
    )
    const b = screen.getByRole('button', { name: 'Go' })
    expect(b).toHaveAttribute('data-variant', 'primary')
    expect(b).toHaveAttribute('data-size', 'sm')
  })

  it('busy is aria-disabled, keeps focus and ignores clicks', async () => {
    const onClick = vi.fn()
    render(
      <Button busy onClick={onClick}>
        Check
      </Button>,
    )
    const b = screen.getByRole('button', { name: 'Check' })
    b.focus()
    await userEvent.click(b)
    expect(b).toHaveAttribute('aria-disabled', 'true')
    expect(b).not.toBeDisabled()
    expect(b).toHaveFocus()
    expect(onClick).not.toHaveBeenCalled()
  })

  it('disabled is native', () => {
    render(<Button disabled>Prev</Button>)
    expect(screen.getByRole('button', { name: 'Prev' })).toBeDisabled()
  })

  it('calls onClick, and hides the key hint from assistive tech', async () => {
    const onClick = vi.fn()
    render(
      <Button kbd="N" onClick={onClick}>
        New
      </Button>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'New' }))
    expect(onClick).toHaveBeenCalledOnce()
    expect(screen.getByText('N')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('Select', () => {
  it('is named by its label and reports the value', async () => {
    const onChange = vi.fn()
    render(
      <Select label="Street" value="" onChange={onChange}>
        <option value="">Any street</option>
        <option value="river">River</option>
      </Select>,
    )
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Street' }), 'river')
    expect(onChange).toHaveBeenCalledWith('river')
  })
})

describe('Badge', () => {
  it('shows its tone as a data attribute', () => {
    render(<Badge tone="blunder">Blunder</Badge>)
    expect(screen.getByText('Blunder')).toHaveAttribute('data-tone', 'blunder')
  })
})

describe('Panel', () => {
  it('renders the title at the requested level', () => {
    render(
      <Panel title="Table" headingLevel={2}>
        body
      </Panel>,
    )
    expect(screen.getByRole('heading', { level: 2, name: 'Table' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Table' })).toBeInTheDocument()
  })

  it('flush marks the panel for no padding', () => {
    render(
      <Panel title="Rows" flush>
        x
      </Panel>,
    )
    expect(screen.getByRole('region', { name: 'Rows' })).toHaveAttribute('data-flush')
  })
})

describe('Toggle', () => {
  function Harness() {
    const [on, setOn] = useState(false)
    return <Toggle label="Pot odds" on={on} onChange={setOn} />
  }

  it('is a switch that flips on click and on Space', async () => {
    render(<Harness />)
    const sw = screen.getByRole('switch', { name: 'Pot odds' })
    expect(sw).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(sw)
    expect(sw).toHaveAttribute('aria-checked', 'true')
    sw.focus()
    await userEvent.keyboard(' ')
    expect(sw).toHaveAttribute('aria-checked', 'false')
  })

  it('links its description', () => {
    render(<Toggle label="A" on={false} onChange={() => {}} description="More about A" />)
    expect(screen.getByRole('switch')).toHaveAccessibleDescription('More about A')
  })

  it('keeps the description out of its accessible name', () => {
    render(<Toggle label="Show profile" on onChange={() => {}} description="Shows the profile." />)
    expect(screen.getByRole('switch', { name: 'Show profile' })).toBeInTheDocument()
  })
})

describe('ConfirmDialog', () => {
  function Harness(props: { onConfirm?: () => void; onCancel?: () => void }) {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open
        </button>
        {open && (
          <ConfirmDialog
            title="Leave puzzle?"
            body="Your answer is not saved."
            confirmLabel="Leave"
            cancelLabel="Stay"
            onConfirm={() => {
              props.onConfirm?.()
              setOpen(false)
            }}
            onCancel={() => {
              props.onCancel?.()
              setOpen(false)
            }}
          />
        )}
      </>
    )
  }

  it('opens with data-enter (the fade-and-scale) and focuses the cancel button', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    const dialog = screen.getByRole('dialog', { hidden: true })
    expect(dialog).toHaveAttribute('data-enter')
    expect(screen.getByRole('button', { name: 'Stay' })).toHaveFocus()
  })

  it('Escape cancels and no window bubble listener sees it', async () => {
    const onCancel = vi.fn()
    const seen = vi.fn()
    window.addEventListener('keydown', seen)
    render(<Harness onCancel={onCancel} />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    await userEvent.keyboard('{Escape}')
    window.removeEventListener('keydown', seen)
    expect(onCancel).toHaveBeenCalledOnce()
    expect(seen).not.toHaveBeenCalled()
  })

  it('shortcut keys do not reach the page', async () => {
    const seen = vi.fn()
    window.addEventListener('keydown', seen)
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    await userEvent.keyboard('n?')
    window.removeEventListener('keydown', seen)
    expect(seen).not.toHaveBeenCalled()
  })

  it('confirm calls onConfirm', async () => {
    const onConfirm = vi.fn()
    render(<Harness onConfirm={onConfirm} />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    await userEvent.click(screen.getByRole('button', { name: 'Leave' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('returns focus to the opener on close', async () => {
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Open' })
    await userEvent.click(opener)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: 'Stay' })).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('returns focus to the opener under StrictMode (the effect runs twice)', async () => {
    render(
      <StrictMode>
        <Harness />
      </StrictMode>,
    )
    const opener = screen.getByRole('button', { name: 'Open' })
    // jsdom has no inert: mimic a modal's, where the page behind refuses focus while it is open
    const realFocus = opener.focus.bind(opener)
    opener.focus = (options?: FocusOptions) => {
      if (document.querySelector('dialog[open]')) return
      realFocus(options)
    }
    await userEvent.click(opener)
    expect(screen.getByRole('button', { name: 'Stay' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(opener).toHaveFocus()
  })

  it('links its body as the description', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(screen.getByRole('dialog', { hidden: true })).toHaveAccessibleDescription(/\S/)
  })
})

type Id = 'a' | 'b' | 'c'
const TABS: { id: Id; label: string }[] = [
  { id: 'a', label: 'Alpha' },
  { id: 'b', label: 'Beta' },
  { id: 'c', label: 'Gamma' },
]

function Harness({ start = 'a', handle }: { start?: Id; handle?: React.Ref<TabsHandle<Id>> }) {
  const [sel, setSel] = useState<Id>(start)
  return (
    <Tabs
      ref={handle}
      label="Letters"
      tabs={TABS}
      selected={sel}
      onSelect={setSel}
      panel={(id) => <p>panel {id}</p>}
    />
  )
}

describe('Tabs', () => {
  it('has the ARIA roles, links, roving tabindex and a labelled list', () => {
    render(<Harness />)
    expect(screen.getByRole('tablist', { name: 'Letters' })).toBeInTheDocument()
    const alpha = screen.getByRole('tab', { name: 'Alpha' })
    expect(alpha).toHaveAttribute('aria-selected', 'true')
    expect(alpha).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('tab', { name: 'Beta' })).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('tab', { name: 'Beta' })).toHaveAttribute('aria-selected', 'false')
    const panel = document.getElementById(alpha.getAttribute('aria-controls')!)!
    expect(panel).toHaveAttribute('role', 'tabpanel')
    expect(panel).toHaveAttribute('aria-labelledby', alpha.id)
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Alpha')
    expect(screen.getByText('panel a')).toBeVisible()
    expect(screen.queryByText('panel b')).toBeNull()
  })

  it('clicking a tab selects it', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('tab', { name: 'Gamma' }))
    expect(screen.getByRole('tab', { name: 'Gamma' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('panel c')).toBeVisible()
  })

  it('the arrow keys wrap, and Home and End jump, moving selection and focus', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    screen.getByRole('tab', { name: 'Alpha' }).focus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Gamma' })).toHaveFocus()
    expect(screen.getByRole('tab', { name: 'Gamma' })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Alpha' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Beta' })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Gamma' })).toHaveFocus()
    await user.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: 'Alpha' })).toHaveFocus()
    expect(screen.getByRole('tab', { name: 'Beta' })).toHaveAttribute('tabindex', '-1')
  })

  it('has exactly one tab stop', async () => {
    render(<Harness start="b" />)
    const stops = screen.getAllByRole('tab').filter((t) => t.getAttribute('tabindex') === '0')
    expect(stops).toEqual([screen.getByRole('tab', { name: 'Beta' })])
  })

  it('focus(id) focuses that tab, and focus() the selected one', () => {
    const handle = createRef<TabsHandle<Id>>()
    render(<Harness handle={handle} start="b" />)
    handle.current!.focus('c')
    expect(screen.getByRole('tab', { name: 'Gamma' })).toHaveFocus()
    handle.current!.focus()
    expect(screen.getByRole('tab', { name: 'Beta' })).toHaveFocus()
  })

  it('the indicator follows the selection', async () => {
    render(<Harness />)
    const list = screen.getByRole('tablist')
    expect(list.style.getPropertyValue('--tab-index')).toBe('0')
    expect(list.style.getPropertyValue('--tab-count')).toBe('3')
    await userEvent.click(screen.getByRole('tab', { name: 'Beta' }))
    expect(list.style.getPropertyValue('--tab-index')).toBe('1')
  })
})

describe('Disclosure', () => {
  it('is closed by default and toggles on a summary click', async () => {
    render(<Disclosure summary="More">body</Disclosure>)
    const details = screen.getByText('More').closest('details')!
    expect(details.open).toBe(false)
    await userEvent.click(screen.getByText('More'))
    expect(details.open).toBe(true)
    await userEvent.click(screen.getByText('More'))
    expect(details.open).toBe(false)
  })

  it('is open with defaultOpen', () => {
    render(
      <Disclosure summary="More" defaultOpen>
        body
      </Disclosure>,
    )
    expect(screen.getByText('More').closest('details')!.open).toBe(true)
    expect(screen.getByText('body')).toBeVisible()
  })
})

describe('fade markers', () => {
  const cancel = () => new Event('animationcancel', { bubbles: true })

  it('a Tabs panel has no marker on mount, gets one on a change, and loses it on end or cancel', async () => {
    render(<Harness />)
    expect(screen.getByRole('tabpanel')).not.toHaveAttribute('data-fade')
    await userEvent.click(screen.getByRole('tab', { name: 'Beta' }))
    expect(screen.getByRole('tabpanel')).toHaveAttribute('data-fade')
    fireEvent.animationEnd(screen.getByRole('tabpanel'))
    expect(screen.getByRole('tabpanel')).not.toHaveAttribute('data-fade')
    await userEvent.click(screen.getByRole('tab', { name: 'Gamma' }))
    expect(screen.getByRole('tabpanel')).toHaveAttribute('data-fade')
    fireEvent(screen.getByText('panel c'), cancel())
    expect(screen.getByRole('tabpanel')).toHaveAttribute('data-fade')
    fireEvent(screen.getByRole('tabpanel'), cancel())
    expect(screen.getByRole('tabpanel')).not.toHaveAttribute('data-fade')
  })

  it('a Disclosure body has no marker on mount, gets one when opened, and loses it on end or cancel', () => {
    render(<Disclosure summary="More">body</Disclosure>)
    const details = screen.getByText('More').closest('details')!
    const body = screen.getByText('body')
    expect(body).not.toHaveAttribute('data-fade')
    const toggle = (open: boolean) => {
      details.open = open
      fireEvent(details, new Event('toggle'))
    }
    toggle(true)
    expect(body).toHaveAttribute('data-fade')
    fireEvent.animationEnd(body)
    expect(body).not.toHaveAttribute('data-fade')
    toggle(false)
    toggle(true)
    expect(body).toHaveAttribute('data-fade')
    fireEvent(body, cancel())
    expect(body).not.toHaveAttribute('data-fade')
  })

  it('a child animation ending inside a Tabs panel or a Disclosure body keeps the marker', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('tab', { name: 'Beta' }))
    fireEvent.animationEnd(screen.getByText('panel b'))
    expect(screen.getByRole('tabpanel')).toHaveAttribute('data-fade')
    fireEvent.animationEnd(screen.getByRole('tabpanel'))
    expect(screen.getByRole('tabpanel')).not.toHaveAttribute('data-fade')
  })

  it('a child animation ending inside a Disclosure body keeps the marker', () => {
    render(
      <Disclosure summary="More">
        <span>inner</span>
      </Disclosure>,
    )
    const details = screen.getByText('More').closest('details')!
    details.open = true
    fireEvent(details, new Event('toggle'))
    const body = screen.getByText('inner').parentElement!
    fireEvent.animationEnd(screen.getByText('inner'))
    expect(body).toHaveAttribute('data-fade')
    fireEvent.animationEnd(body)
    expect(body).not.toHaveAttribute('data-fade')
  })

  it('defaultOpen does not fade, even when the browser fires its initial toggle', () => {
    render(
      <Disclosure summary="More" defaultOpen>
        body
      </Disclosure>,
    )
    const details = screen.getByText('More').closest('details')!
    expect(screen.getByText('body')).not.toHaveAttribute('data-fade')
    fireEvent(details, new Event('toggle'))
    expect(screen.getByText('body')).not.toHaveAttribute('data-fade')
  })
})
