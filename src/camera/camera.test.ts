import { describe, expect, it } from 'vitest'
import { cameraProblem, readingArea } from './camera'

describe('readingArea', () => {
  it('takes the central 84% x 76% of the frame', () => {
    expect(readingArea(1280, 720)).toEqual({ x: 102, y: 86, width: 1075, height: 547 })
  })

  it('never returns an empty area for a tiny frame', () => {
    const area = readingArea(1, 1)
    expect(area.width).toBeGreaterThanOrEqual(1)
    expect(area.height).toBeGreaterThanOrEqual(1)
  })
})

describe('cameraProblem', () => {
  it('maps a refused permission to denied', () => {
    expect(cameraProblem({ name: 'NotAllowedError' })).toBe('denied')
    expect(cameraProblem({ name: 'SecurityError' })).toBe('denied')
  })

  it('maps a missing device to noCamera', () => {
    expect(cameraProblem({ name: 'NotFoundError' })).toBe('noCamera')
    expect(cameraProblem({ name: 'OverconstrainedError' })).toBe('noCamera')
  })

  it('maps anything else to failed', () => {
    expect(cameraProblem({ name: 'NotReadableError' })).toBe('failed')
    expect(cameraProblem(new Error('boom'))).toBe('failed')
    expect(cameraProblem(null)).toBe('failed')
  })
})
