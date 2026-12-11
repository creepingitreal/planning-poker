import { describe, expect, it, vi } from 'vitest'
import { randomNameGenerator } from './generators.js'

describe('randomNameGenerator', () => {
  it('returns three capitalised words', () => {
    expect(randomNameGenerator()).toMatch(/^[A-Z][\w-]* [A-Z][\w-]* [A-Z]\w*$/)
  })

  it('picks deterministically from the word lists', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const first = randomNameGenerator()

    expect(randomNameGenerator()).toBe(first)
    Math.random.mockReturnValue(0.9999)
    expect(randomNameGenerator()).not.toBe(first)
  })
})
