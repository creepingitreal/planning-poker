import { describe, expect, it, vi } from 'vitest'
import {
  allocateManualNameColours,
  clearCurrentRoom,
  setCurrentRoom,
} from './roomNav.js'

const colourSequence = (...colours) =>
  vi
    .spyOn(Math, 'random')
    .mockImplementation(
      () => Number.parseInt(colours.shift().slice(1), 16) / 0x1000000,
    )

describe('allocateManualNameColours', () => {
  it('gives each name a colour that avoids the room colours', () => {
    setCurrentRoom('room-one', 'Team')
    colourSequence('#123456', '#abcdef', '#111111')

    expect(allocateManualNameColours(['Guest', 'Pat'], ['#ABCDEF'])).toEqual({
      Guest: '#123456',
      Pat: '#111111',
    })
  })

  it('keeps a name colour stable within the room, even after it is removed', () => {
    setCurrentRoom('room-one', 'Team')
    colourSequence('#123456', '#222222')
    allocateManualNameColours(['Guest'])

    expect(allocateManualNameColours([])).toEqual({})
    expect(allocateManualNameColours(['Guest', 'Pat'], [null])).toEqual({
      Guest: '#123456',
      Pat: '#222222',
    })
  })

  it('picks a new colour when someone in the room now has it', () => {
    setCurrentRoom('room-one', 'Team')
    colourSequence('#123456', '#123456', '#333333')
    allocateManualNameColours(['Guest'])

    expect(allocateManualNameColours(['Guest'], ['#123456'])).toEqual({
      Guest: '#333333',
    })
  })

  it('starts again in a new room or after leaving', () => {
    setCurrentRoom('room-one', 'Team')
    colourSequence('#123456', '#444444', '#555555')
    allocateManualNameColours(['Guest'])

    setCurrentRoom('room-two', 'Other team')
    expect(allocateManualNameColours(['Guest'])).toEqual({ Guest: '#444444' })

    clearCurrentRoom()
    setCurrentRoom('room-two', 'Other team')
    expect(allocateManualNameColours(['Guest'])).toEqual({ Guest: '#555555' })
  })
})
