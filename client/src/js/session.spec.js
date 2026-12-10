import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  SESSION_TTL,
  loadSession,
  removeSession,
  saveSession,
} from './session.js'

const room = { roomId: 'room-one', roomName: 'Sprint Planning' }
const key = 'poker_session_room-one'

describe('session', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-10T10:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('saves the room, name, session token and time under the room key', () => {
    saveSession(room, 'Alex', 'token-1')

    expect(JSON.parse(localStorage.getItem(key))).toEqual({
      room,
      name: 'Alex',
      sessionToken: 'token-1',
      savedAt: Date.now(),
    })
  })

  it('loads a saved session within 24 hours', () => {
    saveSession(room, 'Alex', 'token-1')
    vi.advanceTimersByTime(SESSION_TTL - 1)

    expect(loadSession('room-one')).toEqual({
      room,
      name: 'Alex',
      sessionToken: 'token-1',
      savedAt: new Date('2026-12-10T10:00:00Z').getTime(),
    })
    expect(localStorage.getItem(key)).not.toBeNull()
  })

  it('returns null when nothing is saved for the room', () => {
    saveSession(room, 'Alex', 'token-1')

    expect(loadSession('room-two')).toBeNull()
  })

  it('removes and ignores a session that is 24 hours old', () => {
    saveSession(room, 'Alex', 'token-1')
    vi.advanceTimersByTime(SESSION_TTL)

    expect(loadSession('room-one')).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()
  })

  it.each([
    ['unreadable JSON', '{not json'],
    ['null', 'null'],
    ['a missing timestamp', JSON.stringify({ room, name: 'Alex' })],
  ])('removes and ignores a session with %s', (_, value) => {
    localStorage.setItem(key, value)

    expect(loadSession('room-one')).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()
  })

  it('removes only the given room', () => {
    saveSession(room, 'Alex', 'token-1')
    saveSession({ roomId: 'room-two', roomName: 'Retro' }, 'Alex', 'token-2')

    removeSession('room-one')

    expect(localStorage.getItem(key)).toBeNull()
    expect(localStorage.getItem('poker_session_room-two')).not.toBeNull()
  })
})
