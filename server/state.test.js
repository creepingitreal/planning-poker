import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ROOM_GRACE_MS,
  createState,
  hasConnectedParticipants,
  newParticipant,
  newRoom,
  newRoomId,
  newSessionToken,
  participantForSocket,
  participantForToken,
  stopTimerInterval,
  sweepEmptyRooms,
} from './state.js'

const roomWith = (...participants) => {
  const room = newRoom({ id: 'r', name: 'Room' })
  for (const participant of participants) {
    room.participants.set(participant.id, participant)
  }
  return room
}

test('IDs and tokens are unguessable and unique', () => {
  const ids = new Set(Array.from({ length: 200 }, newRoomId))
  const tokens = new Set(Array.from({ length: 200 }, newSessionToken))
  assert.equal(ids.size, 200)
  assert.equal(tokens.size, 200)
  for (const id of ids) assert.match(id, /^[\w-]{16}$/)
  for (const token of tokens) assert.match(token, /^[\w-]{43}$/)
})

test('newRoom starts unlocked, hidden and with a fresh board and timer', () => {
  const room = newRoom({ id: 'r', name: 'Room' })
  assert.equal(room.locked, false)
  assert.equal(room.revealed, false)
  assert.equal(room.hostId, null)
  assert.equal(room.emptySince, null)
  assert.equal(room.board.columns.length, 3)
  assert.equal(room.timer.running, false)
})

test('participants are found by socket or token only with exact values', () => {
  const alex = newParticipant({
    user: 'Alex',
    color: '#123456',
    socketId: 's1',
  })
  const room = roomWith(alex)

  assert.equal(participantForSocket(room, 's1'), alex)
  assert.equal(participantForSocket(room, 's2'), undefined)
  assert.equal(participantForSocket(room, null), undefined)
  assert.equal(participantForSocket(undefined, 's1'), undefined)
  assert.equal(participantForToken(room, alex.token), alex)
  assert.equal(participantForToken(room, 'nope'), undefined)
  assert.equal(participantForToken(room, ''), undefined)
  assert.equal(participantForToken(room, { token: alex.token }), undefined)
})

test('hasConnectedParticipants tracks socket attachment', () => {
  const alex = newParticipant({
    user: 'Alex',
    color: '#123456',
    socketId: 's1',
  })
  const room = roomWith(alex)
  assert.equal(hasConnectedParticipants(room), true)
  alex.socketId = null
  assert.equal(hasConnectedParticipants(room), false)
})

test('sweepEmptyRooms removes rooms empty for at least the grace period', () => {
  const state = createState()
  const stale = newRoom({ id: 'stale', name: 'Stale' })
  const recent = newRoom({ id: 'recent', name: 'Recent' })
  const active = newRoom({ id: 'active', name: 'Active' })
  stale.emptySince = 0
  recent.emptySince = 1
  state.rooms.set('stale', stale).set('recent', recent).set('active', active)
  const interval = setInterval(() => {}, 1000)
  state.timerIntervals.set('stale', interval)

  assert.deepEqual(sweepEmptyRooms(state, ROOM_GRACE_MS), ['stale'])
  assert.deepEqual([...state.rooms.keys()], ['recent', 'active'])
  assert.equal(state.timerIntervals.has('stale'), false)
  clearInterval(interval)
})

test('the default grace period matches the client 24-hour session restore', () => {
  assert.equal(ROOM_GRACE_MS, 24 * 60 * 60 * 1000)
})

test('stopTimerInterval is safe when no timer is running', () => {
  const state = createState()
  assert.doesNotThrow(() => stopTimerInterval(state, 'none'))
})
