import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Card } from './Card'

describe('Card', () => {
  it('names a face-up card', () => {
    render(<Card card="Th" />)
    const card = screen.getByRole('img', { name: 'Ten of hearts' })
    expect(card).toHaveAttribute('data-suit', 'h')
  })

  it.each([
    ['As', 'Ace of spades', 's'],
    ['Kd', 'King of diamonds', 'd'],
    ['2c', 'Two of clubs', 'c'],
    ['Qh', 'Queen of hearts', 'h'],
  ])('labels %s and marks its suit', (code, name, suit) => {
    render(<Card card={code} size="lg" />)
    expect(screen.getByRole('img', { name })).toHaveAttribute('data-suit', suit)
  })

  it('prints T as 10', () => {
    render(<Card card="Tc" />)
    expect(screen.getByRole('img', { name: 'Ten of clubs' })).toHaveTextContent('10')
  })

  it('hides the identity of a face-down card', () => {
    render(<Card card={null} faceDown />)
    const card = screen.getByRole('img', { name: 'face-down card' })
    expect(card).not.toHaveAttribute('data-suit')
    expect(card).toHaveAttribute('data-face', 'down')
    expect(card.textContent).toBe('')
  })

  it('never leaks a known card when face down', () => {
    render(<Card card="As" faceDown />)
    const card = screen.getByRole('img', { name: 'face-down card' })
    expect(card.textContent).toBe('')
    for (const attr of ['data-suit', 'data-rank', 'data-card', 'data-colour']) {
      expect(card).not.toHaveAttribute(attr)
    }
    expect(card.outerHTML).not.toContain('As')
    expect(card.outerHTML.toLowerCase()).not.toContain('spade')
  })

  it('renders an empty slot for card={null}', () => {
    const { container } = render(<Card card={null} />)
    const slot = container.querySelector('[data-face="empty"]')
    expect(slot).not.toBeNull()
    expect(slot).not.toHaveAttribute('data-suit')
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('sets a deal delay only when asked', () => {
    render(<Card card="5d" dealDelayMs={240} />)
    expect(screen.getByRole('img', { name: 'Five of diamonds' })).toHaveAttribute(
      'data-dealing',
      'true',
    )
    expect(screen.getByRole('img', { name: 'Five of diamonds' }).style.animationDelay).toBe('240ms')
  })

  it('marks a revealed card to flip, never a face-down one', () => {
    const { rerender } = render(<Card card={null} faceDown flip />)
    expect(screen.getByRole('img', { name: 'face-down card' })).not.toHaveAttribute('data-flip')
    rerender(<Card card="Qs" flip />)
    expect(screen.getByRole('img', { name: 'Queen of spades' })).toHaveAttribute(
      'data-flip',
      'true',
    )
  })

  it('rank large top-left, one suit shape bottom-right', () => {
    render(<Card card="Jd" />)
    const el = screen.getByRole('img', { name: 'Jack of diamonds' })
    const texts = el.querySelectorAll('text')
    expect(texts).toHaveLength(1)
    expect(texts[0]!).toHaveTextContent('J')
    expect(texts[0]!).toHaveAttribute('x', '9')
    expect(texts[0]!).toHaveAttribute('y', '47')
    expect(texts[0]!).toHaveAttribute('font-size', '50')
    const suit = el.querySelectorAll('svg svg')
    expect(suit).toHaveLength(1)
    const svg = suit[0]!
    for (const [k, v] of [
      ['x', '44'],
      ['y', '76'],
      ['width', '48'],
      ['height', '56'],
    ] as const) {
      expect(svg).toHaveAttribute(k, v)
    }
    expect(svg.querySelectorAll('path')).toHaveLength(1)
    expect(el.textContent).not.toContain('\u2666')
  })

  it('"10" fits', () => {
    render(<Card card="Th" />)
    const text = screen.getByRole('img', { name: 'Ten of hearts' }).querySelector('text')!
    expect(text).toHaveTextContent('10')
    expect(text).toHaveAttribute('font-size', '44')
    expect(text).toHaveAttribute('letter-spacing', '-4')
  })

  it('keeps its names', () => {
    render(
      <>
        <Card card="Jd" />
        <Card card={null} faceDown />
      </>,
    )
    expect(screen.getByRole('img', { name: 'Jack of diamonds' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'face-down card' })).toBeInTheDocument()
  })

  it('the deal marker clears when the deal ends', () => {
    const { rerender } = render(<Card card="Jd" dealDelayMs={0} />)
    const el = screen.getByRole('img', { name: 'Jack of diamonds' })
    expect(el).toHaveAttribute('data-dealing', 'true')
    fireEvent.animationEnd(el)
    expect(el).not.toHaveAttribute('data-dealing')
    rerender(<Card card="Jd" dealDelayMs={0} />)
    expect(el).not.toHaveAttribute('data-dealing')
    rerender(<Card card="Jd" dealDelayMs={120} />)
    expect(el).toHaveAttribute('data-dealing', 'true')
  })

  it('ignores animationend bubbling from a child', () => {
    render(<Card card="Jd" dealDelayMs={0} />)
    const el = screen.getByRole('img', { name: 'Jack of diamonds' })
    fireEvent.animationEnd(el.querySelector('text')!)
    expect(el).toHaveAttribute('data-dealing', 'true')
  })

  it('the flip marker clears the same way', () => {
    const { rerender } = render(<Card card="Qs" flip />)
    const el = screen.getByRole('img', { name: 'Queen of spades' })
    expect(el).toHaveAttribute('data-flip', 'true')
    fireEvent.animationEnd(el)
    expect(el).not.toHaveAttribute('data-flip')
    rerender(<Card card="Qs" flip />)
    expect(el).not.toHaveAttribute('data-flip')
  })

  it('drops the deal marker and the delay when the delay goes away', () => {
    const { rerender } = render(<Card card="Jd" dealDelayMs={0} />)
    const el = screen.getByRole('img', { name: 'Jack of diamonds' })
    rerender(<Card card="Jd" dealDelayMs={undefined} />)
    expect(el).not.toHaveAttribute('data-dealing')
    expect(el.getAttribute('style') ?? '').not.toContain('undefined')
  })

  it('a cancelled animation clears the markers too', () => {
    render(<Card card="Qs" dealDelayMs={0} flip />)
    const el = screen.getByRole('img', { name: 'Queen of spades' })
    fireEvent(el.querySelector('text')!, new Event('animationcancel', { bubbles: true }))
    expect(el).toHaveAttribute('data-dealing', 'true')
    fireEvent(el, new Event('animationcancel', { bubbles: true }))
    expect(el).not.toHaveAttribute('data-dealing')
    expect(el).not.toHaveAttribute('data-flip')
  })
})
