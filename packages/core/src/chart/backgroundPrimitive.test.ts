import { describe, expect, it } from 'vitest'
import { backgroundSpans } from './backgroundPrimitive'

describe('backgroundSpans', () => {
  it('covers each bar slot and merges neighbours of the same color', () => {
    const spans = backgroundSpans(
      [
        { x: 10, color: 'a' },
        { x: 20, color: 'a' },
        { x: 30, color: 'b' },
        { x: 50, color: 'b' }
      ],
      10
    )
    expect(spans).toEqual([
      { left: 5, width: 20, color: 'a' },
      { left: 25, width: 10, color: 'b' },
      { left: 45, width: 10, color: 'b' }
    ])
  })
})
