import { act, render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Page } from './page'
import { usePageEnter } from './usePageEnter'

function Probe({ page }: { page: Page }) {
  const enterProps = usePageEnter(page)
  return (
    <>
      <div data-testid="puzzles" {...enterProps('puzzles')} />
      <div data-testid="progress" {...enterProps('progress')} />
    </>
  )
}

describe('usePageEnter', () => {
  it('marks only the page navigated to, once, and not the first page or a re-render', () => {
    const { rerender } = render(<Probe page="puzzles" />)
    expect(screen.getByTestId('puzzles')).not.toHaveAttribute('data-entering')
    rerender(<Probe page="progress" />)
    expect(screen.getByTestId('progress')).toHaveAttribute('data-entering')
    expect(screen.getByTestId('puzzles')).not.toHaveAttribute('data-entering')
    fireEvent.animationEnd(screen.getByTestId('progress'))
    expect(screen.getByTestId('progress')).not.toHaveAttribute('data-entering')
    rerender(<Probe page="progress" />)
    expect(screen.getByTestId('progress')).not.toHaveAttribute('data-entering')
    rerender(<Probe page="puzzles" />)
    expect(screen.getByTestId('puzzles')).toHaveAttribute('data-entering')
    act(() => {
      screen.getByTestId('puzzles').dispatchEvent(new Event('animationcancel'))
    })
    expect(screen.getByTestId('puzzles')).not.toHaveAttribute('data-entering')
  })
})
