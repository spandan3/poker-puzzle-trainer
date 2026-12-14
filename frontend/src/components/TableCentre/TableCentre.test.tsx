import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TableCentre } from './TableCentre'

describe('TableCentre', () => {
  it('shows the pot in bb', () => {
    render(<TableCentre board={[]} potChips={263} potOdds={null} showPotOdds />)
    expect(screen.getByText('Pot 131.5 bb')).toBeInTheDocument()
  })

  it('names the main and side pots when there are several', () => {
    render(<TableCentre board={[]} potChips={64} pots={[48, 16]} potOdds={null} showPotOdds />)
    expect(screen.getByTestId('pot-label')).toHaveTextContent('Main 24 bb')
    expect(screen.getByTestId('pot-label')).toHaveTextContent('Side 8 bb')
  })

  it('numbers the side pots when there are more than one', () => {
    render(<TableCentre board={[]} potChips={70} pots={[40, 20, 10]} potOdds={null} showPotOdds />)
    expect(screen.getByTestId('pot-label')).toHaveTextContent(
      'Main 20 bb, Side 1 10 bb, Side 2 5 bb',
    )
  })

  it('shows the total with a single pot, or none given', () => {
    const { rerender } = render(
      <TableCentre board={[]} potChips={18} pots={[18]} potOdds={null} showPotOdds />,
    )
    expect(screen.getByTestId('pot-label')).toHaveTextContent('Pot 9 bb')
    rerender(<TableCentre board={[]} potChips={18} pots={[]} potOdds={null} showPotOdds />)
    expect(screen.getByTestId('pot-label')).toHaveTextContent('Pot 9 bb')
  })

  it('shows pot odds and the equity needed when present and enabled', () => {
    render(<TableCentre board={['9d', 'Jd', '2c']} potChips={40} potOdds={0.3425} showPotOdds />)
    expect(screen.getByText('Pot odds: call needs 34% equity')).toBeInTheDocument()
  })

  it('hides pot odds when null', () => {
    render(<TableCentre board={['9d', 'Jd', '2c']} potChips={40} potOdds={null} showPotOdds />)
    expect(screen.queryByText(/Pot odds/)).not.toBeInTheDocument()
  })

  it('hides pot odds when switched off', () => {
    render(
      <TableCentre board={['9d', 'Jd', '2c']} potChips={40} potOdds={0.25} showPotOdds={false} />,
    )
    expect(screen.queryByText(/Pot odds/)).not.toBeInTheDocument()
    expect(screen.queryByText(/equity/)).not.toBeInTheDocument()
  })

  it('draws dealt cards and fills up to five slots', () => {
    const { container } = render(
      <TableCentre board={['9d', 'Jd', '2c']} potChips={40} potOdds={null} showPotOdds />,
    )
    expect(container.querySelectorAll('[data-face]')).toHaveLength(5)
    expect(container.querySelectorAll('[data-face="up"]')).toHaveLength(3)
    expect(container.querySelectorAll('[data-face="empty"]')).toHaveLength(2)
    // the cards are described by the board summary, so the drawing itself is hidden
    expect(screen.queryAllByRole('img')).toHaveLength(0)
  })

  it('draws five empty slots pre-flop without any card identity', () => {
    const { container } = render(<TableCentre board={[]} potChips={3} potOdds={null} showPotOdds />)
    expect(container.querySelectorAll('[data-face="empty"]')).toHaveLength(5)
    expect(container.querySelectorAll('[data-rank],[data-suit]')).toHaveLength(0)
    expect(screen.queryAllByRole('img')).toHaveLength(0)
  })

  it('summarises the board for assistive technology', () => {
    render(<TableCentre board={['9h', 'Jd', '2c']} potChips={40} potOdds={null} showPotOdds />)
    expect(
      screen.getByText('Board: Nine of hearts, Jack of diamonds, Two of clubs'),
    ).toBeInTheDocument()
  })

  it('says the board is empty pre-flop', () => {
    render(<TableCentre board={[]} potChips={3} potOdds={null} showPotOdds />)
    expect(screen.getByText('Board: no cards yet')).toBeInTheDocument()
  })

  it('slides in only the cards from dealFrom, staggered', () => {
    const { container } = render(
      <TableCentre
        board={['Ah', 'Kd', '7c', '2s', '9h']}
        potChips={20}
        potOdds={null}
        showPotOdds
        dealFrom={3}
        dealBaseMs={200}
        dealStaggerMs={100}
      />,
    )
    const cards = [...container.querySelectorAll('[data-face="up"]')]
    expect(cards.map((c) => c.getAttribute('data-dealing'))).toEqual([
      null,
      null,
      null,
      'true',
      'true',
    ])
    expect((cards[4] as HTMLElement).style.animationDelay).toBe('300ms')
  })

  it('does not animate without dealFrom', () => {
    const { container } = render(
      <TableCentre board={['Ah', 'Kd', '7c']} potChips={20} potOdds={null} showPotOdds />,
    )
    expect(container.querySelector('[data-dealing]')).toBeNull()
  })

  it('a finished hand names who takes the awarded pot, in place of "Pot"', () => {
    const { rerender } = render(
      <TableCentre
        board={[]}
        potChips={3}
        potOdds={null}
        showPotOdds
        award={{ winner: 'villain', potChips: 3 }}
      />,
    )
    expect(screen.getByTestId('pot-label')).toHaveTextContent('Villain takes the 1.5 bb pot')
    rerender(
      <TableCentre
        board={[]}
        potChips={12}
        potOdds={null}
        showPotOdds
        award={{ winner: 'hero', potChips: 12 }}
      />,
    )
    expect(screen.getByTestId('pot-label')).toHaveTextContent('You take the 6 bb pot')
    rerender(
      <TableCentre
        board={[]}
        potChips={24}
        potOdds={null}
        showPotOdds
        award={{ winner: 'split', potChips: 24 }}
      />,
    )
    expect(screen.getByTestId('pot-label')).toHaveTextContent('Split pot 12 bb')
    rerender(<TableCentre board={[]} potChips={24} potOdds={null} showPotOdds />)
    expect(screen.getByTestId('pot-label')).toHaveTextContent('Pot 12 bb')
  })

  it('pot text has no middle dot', () => {
    render(<TableCentre board={[]} potChips={64} pots={[48, 16]} potOdds={null} showPotOdds />)
    expect(screen.getByTestId('pot-label').textContent).not.toContain('·')
  })

  const bumpOf = () => screen.getByTestId('pot-label').hasAttribute('data-bump')
  const centre = (potChips: number, betsChips: number, board: string[] = []) => (
    <TableCentre
      board={board}
      potChips={potChips}
      betsChips={betsChips}
      potOdds={null}
      showPotOdds
    />
  )

  it('the pot fades once when it changes: the marker clears when the fade ends or is cancelled', () => {
    const { rerender } = render(centre(10, 0))
    const fadeOf = () => screen.getByTestId('pot-label').hasAttribute('data-fade')
    // on first mount (a stored result) the pot does not fade
    expect(fadeOf()).toBe(false)
    rerender(centre(14, 4))
    expect(fadeOf()).toBe(true)
    fireEvent.animationEnd(screen.getByTestId('pot-label'), { animationName: 'x_fade-update_y' })
    expect(fadeOf()).toBe(false)
    // a re-render with the same pot (a page shown again) sets nothing
    rerender(centre(14, 4))
    expect(fadeOf()).toBe(false)
    rerender(centre(18, 4))
    expect(fadeOf()).toBe(true)
    act(() => {
      screen.getByTestId('pot-label').dispatchEvent(new Event('animationcancel'))
    })
    expect(fadeOf()).toBe(false)
  })

  it('pot bumps once when the street bets are collected', () => {
    const { rerender } = render(centre(16, 6))
    expect(bumpOf()).toBe(false)
    rerender(centre(16, 0))
    expect(screen.getByTestId('pot-label')).toHaveAttribute('data-bump', 'true')
    fireEvent.animationEnd(screen.getByTestId('pot-label'))
    expect(bumpOf()).toBe(false)
    rerender(centre(16, 0))
    expect(bumpOf()).toBe(false)
  })

  it('pot does not bump on a bet that raises it, or on first render', () => {
    const { rerender } = render(centre(16, 0))
    expect(bumpOf()).toBe(false)
    rerender(centre(32, 16))
    expect(bumpOf()).toBe(false)
    rerender(centre(48, 32))
    expect(bumpOf()).toBe(false)
  })

  it('pot does not bump when a result runs the board out with the same pot', () => {
    const { rerender } = render(centre(16, 0, ['9d', 'Jd', '2c']))
    rerender(centre(16, 0, ['9d', 'Jd', '2c', '5h', 'Ks']))
    expect(bumpOf()).toBe(false)
  })

  it('pot bumps once when the bets clear in the frame that deals the next card', () => {
    const { rerender } = render(centre(16, 6, ['9d', 'Jd', '2c']))
    rerender(centre(16, 0, ['9d', 'Jd', '2c', '5h']))
    expect(screen.getByTestId('pot-label')).toHaveAttribute('data-bump', 'true')
    fireEvent.animationEnd(screen.getByTestId('pot-label'))
    expect(bumpOf()).toBe(false)
  })

  it('pot does not bump on a new hand', () => {
    const { rerender } = render(centre(16, 6, ['9d', 'Jd', '2c']))
    rerender(centre(3, 0, []))
    expect(bumpOf()).toBe(false)
  })

  it('the fade ending leaves a bump running', () => {
    const { rerender } = render(centre(16, 6))
    rerender(centre(16, 0))
    const pot = screen.getByTestId('pot-label')
    const ev = new Event('animationend', { bubbles: true })
    Object.defineProperty(ev, 'animationName', { value: '_fade-update_x1' })
    fireEvent(pot, ev)
    expect(pot).toHaveAttribute('data-bump', 'true')
  })

  it('pot bump clears when the animation is cancelled', () => {
    const { rerender } = render(centre(16, 6))
    rerender(centre(16, 0))
    const pot = screen.getByTestId('pot-label')
    expect(pot).toHaveAttribute('data-bump', 'true')
    fireEvent(pot, new Event('animationcancel'))
    expect(pot).not.toHaveAttribute('data-bump')
  })

  // The hand ends: its last bets are collected (the pot bumps), then the pot slides to the winner.
  const ended = (potChips: number, betsChips: number, potTo?: ('bottom' | 'top')[]) => (
    <TableCentre
      board={[]}
      potChips={potChips}
      betsChips={betsChips}
      potOdds={null}
      showPotOdds
      award={potTo ? { winner: 'hero', potChips } : undefined}
      potTo={potTo}
    />
  )
  const slides = () => screen.queryAllByTestId('pot-slide')
  const endOf = (name: string) => {
    const ev = new Event('animationend', { bubbles: true })
    Object.defineProperty(ev, 'animationName', { value: `_${name}_x1` })
    return ev
  }

  it('at the end of a hand the pot bumps first, and slides to the winner once the bump is over', () => {
    const { rerender } = render(ended(7, 7))
    rerender(ended(7, 0, ['bottom']))
    const pot = screen.getByTestId('pot-label')
    expect(pot).toHaveAttribute('data-bump', 'true')
    // the slide waits for the bump
    expect(slides()).toHaveLength(0)
    // the fade ending is not the bump ending
    fireEvent(pot, endOf('fade-update'))
    expect(slides()).toHaveLength(0)
    fireEvent(pot, endOf('pot-bump'))
    expect(pot).not.toHaveAttribute('data-bump')
    expect(slides()).toHaveLength(1)
    expect(slides()[0]).toHaveAttribute('data-to', 'bottom')
    // the slide runs once: its marker clears when it ends, and a re-render sets nothing
    fireEvent.animationEnd(slides()[0]!)
    expect(slides()).toHaveLength(0)
    rerender(ended(7, 0, ['bottom']))
    expect(slides()).toHaveLength(0)
  })

  it('a cancelled bump still lets the pot slide; a cancelled slide clears', () => {
    const { rerender } = render(ended(7, 7))
    rerender(ended(7, 0, ['top']))
    act(() => {
      screen.getByTestId('pot-label').dispatchEvent(new Event('animationcancel'))
    })
    expect(slides()).toHaveLength(1)
    act(() => {
      slides()[0]!.dispatchEvent(new Event('animationcancel'))
    })
    expect(slides()).toHaveLength(0)
  })

  it('with no bets to collect the pot slides at once, to every winner', () => {
    const { rerender } = render(ended(10, 0))
    rerender(ended(10, 0, ['bottom', 'top']))
    expect(screen.getByTestId('pot-label')).not.toHaveAttribute('data-bump')
    expect(slides().map((g) => g.getAttribute('data-to'))).toEqual(['bottom', 'top'])
  })

  it('a hand already over when drawn (a reload) slides nothing', () => {
    render(ended(10, 0, ['top']))
    expect(slides()).toHaveLength(0)
  })

  it('nothing slides under reduced motion', () => {
    const media = vi
      .spyOn(window, 'matchMedia')
      .mockImplementation(
        (query: string) => ({ matches: query.includes('reduce'), media: query }) as MediaQueryList,
      )
    try {
      const { rerender } = render(ended(10, 0))
      rerender(ended(10, 0, ['top']))
      expect(slides()).toHaveLength(0)
    } finally {
      media.mockRestore()
    }
  })

  it('with flipNew, board cards dealt after the first draw flip in; the first ones deal', () => {
    const board = (cards: string[]) => (
      <TableCentre board={cards} potChips={10} potOdds={null} showPotOdds dealFrom={0} flipNew />
    )
    const { container, rerender } = render(board(['9d', 'Jd', '2c']))
    const up = () => [...container.querySelectorAll('[data-face="up"]')]
    for (const card of up()) expect(card).toHaveAttribute('data-dealing', 'true')
    rerender(board(['9d', 'Jd', '2c', '5h']))
    const turn = up()[3]!
    expect(turn).toHaveAttribute('data-flip', 'true')
    expect(turn).not.toHaveAttribute('data-dealing')
  })
})
