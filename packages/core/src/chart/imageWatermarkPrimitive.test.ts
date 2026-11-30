import { describe, expect, it } from 'vitest'
import { imageWatermarkRect, WORDMARK_LAYOUT } from './imageWatermarkPrimitive'

describe('imageWatermarkRect', () => {
  it('centers horizontally at 48% width below the middle', () => {
    const rect = imageWatermarkRect(500, 400, WORDMARK_LAYOUT)
    const height = (240 * 220) / 900
    expect(rect?.x).toBe(130)
    expect(rect?.width).toBe(240)
    expect(rect?.height).toBeCloseTo(height)
    expect(rect?.y).toBeCloseTo(232 - height / 2)
  })

  it('caps the width on wide panes', () => {
    const rect = imageWatermarkRect(2000, 800, WORDMARK_LAYOUT)
    expect(rect?.width).toBe(380)
    expect(rect?.x).toBe(810)
  })

  it('returns null for an empty pane', () => {
    expect(imageWatermarkRect(0, 400, WORDMARK_LAYOUT)).toBeNull()
  })
})
