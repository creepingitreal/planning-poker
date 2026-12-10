import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ERRORS,
  castVote,
  clearVotes,
  createRoom,
  findRoomByName,
  joinRoom,
  leaveRooms,
  memberOf,
  roomView,
  setVotesRevealed,
} from './rooms.js'
import { createState, newRoom } from './state.js'
import {
  MAX_PARTICIPANTS,
  MAX_ROOMS,
  MAX_STORED_PARTICIPANTS,
} from './limits.js'
import { HIDDEN_VOTE } from '../shared/voteDeck.mjs'

const setup = (room = { roomName: 'Sprint 1' }) => {
  const state = createState()
  const created = createRoom(state, { room, user: 'Alex' }, 'socket-a')
  return { state, ...created }
}

test('createRoom makes the creator the host with a private token', () => {
  const { state, room, participant } = setup()

  assert.equal(state.rooms.get(room.id), room)
  assert.match(room.id, /^[\w-]{16}$/)
  assert.equal(room.name, 'Sprint 1')
  assert.equal(room.locked, false)
  assert.equal(room.hostId, participant.id)
  assert.equal(participant.user, 'Alex')
  assert.equal(participant.socketId, 'socket-a')
  assert.match(participant.token, /^[\w-]{43}$/)
  assert.match(participant.color, /^#[0-9a-f]{6}$/)
})

test('createRoom trims input and only locks on a real true', () => {
  const state = createState()
  const { room } = createRoom(
    state,
    { room: { roomName: '  Retro  ', locked: 'yes' }, user: ' Sam ' },
    's',
  )
  assert.equal(room.name, 'Retro')
  assert.equal(room.locked, false)
  assert.equal([...room.participants.values()][0].user, 'Sam')

  const locked = createRoom(
    state,
    { room: { roomName: 'Locked', locked: true }, user: 'Sam' },
    's2',
  )
  assert.equal(locked.room.locked, true)
})

test('createRoom rejects missing, oversized and duplicate input', () => {
  const state = createState()
  const cases = [
    [undefined, ERRORS.required],
    [{ room: 'x', user: 'Alex' }, ERRORS.required],
    [{ room: { roomName: 'A' } }, ERRORS.required],
    [{ room: { roomName: 'A' }, user: 'x'.repeat(41) }, ERRORS.userTooLong],
    [
      { room: { roomName: 'x'.repeat(61) }, user: 'Alex' },
      ERRORS.roomNameTooLong,
    ],
  ]
  for (const [payload, error] of cases) {
    assert.deepEqual(createRoom(state, payload, 's'), { error })
  }

  createRoom(state, { room: { roomName: 'Daily' }, user: 'Alex' }, 's')
  assert.deepEqual(
    createRoom(state, { room: { roomName: ' DAILY ' }, user: 'Sam' }, 's2'),
    { error: ERRORS.nameTaken('DAILY') },
  )
})

const fillServer = (state) => {
  for (let i = 0; i < MAX_ROOMS; i++) {
    state.rooms.set(`r${i}`, newRoom({ id: `r${i}`, name: `Room ${i}` }))
  }
}

test('createRoom refuses new rooms when the limit is reached and none are empty', () => {
  const state = createState()
  fillServer(state)
  assert.deepEqual(
    createRoom(state, { room: { roomName: 'One more' }, user: 'A' }, 's'),
    { error: ERRORS.serverFull },
  )
})

test('at the room limit the longest-empty room makes way for a new one', () => {
  const state = createState()
  fillServer(state)
  state.rooms.get('r5').emptySince = 200
  state.rooms.get('r7').emptySince = 100
  const interval = setInterval(() => {}, 1000)
  state.timerIntervals.set('r7', interval)

  const { room } = createRoom(
    state,
    { room: { roomName: 'One more' }, user: 'A' },
    's',
  )

  assert.equal(state.rooms.get(room.id), room)
  assert.equal(state.rooms.has('r7'), false)
  assert.equal(state.rooms.has('r5'), true)
  assert.equal(state.rooms.size, MAX_ROOMS)
  assert.equal(state.timerIntervals.has('r7'), false)
  clearInterval(interval)
})

test('findRoomByName ignores case and surrounding spaces', () => {
  const { state, room } = setup({ roomName: 'Team Standup' })
  assert.equal(findRoomByName(state, '  team STANDUP '), room)
  assert.equal(findRoomByName(state, 'other'), undefined)
  assert.equal(findRoomByName(state, ''), undefined)
  assert.equal(findRoomByName(state, 42), undefined)
})

test('joinRoom by ID or name adds a new participant with a new token', () => {
  const { state, room, participant: host } = setup()

  const byId = joinRoom(state, { room: { roomId: room.id }, user: 'Sam' }, 'b')
  const byName = joinRoom(
    state,
    { room: { roomName: 'sprint 1' }, user: 'Kim' },
    'c',
  )

  assert.equal(byId.room, room)
  assert.equal(byName.room, room)
  assert.notEqual(byId.participant.token, host.token)
  assert.notEqual(byId.participant.color, host.color)
  assert.equal(room.participants.size, 3)
  assert.equal(room.hostId, host.id)
})

test('joinRoom only lets locked rooms be joined by ID', () => {
  const { state, room } = setup({ roomName: 'Private', locked: true })

  assert.deepEqual(
    joinRoom(
      state,
      { room: { roomName: 'Private' }, user: 'Sam', fromLink: true },
      'b',
    ),
    { error: ERRORS.inviteOnly },
  )
  assert.equal(
    joinRoom(state, { room: { roomId: room.id }, user: 'Sam' }, 'b').room,
    room,
  )
})

test('joinRoom reports unknown rooms and bad input', () => {
  const { state, room } = setup()
  const cases = [
    [undefined, ERRORS.notFound],
    [{ room: { roomId: 'missing' }, user: 'Sam' }, ERRORS.notFound],
    [{ room: { roomName: 'missing' }, user: 'Sam' }, ERRORS.notFound],
    [{ room: { roomId: '__proto__' }, user: 'Sam' }, ERRORS.notFound],
    [{ room: { roomId: room.id } }, ERRORS.required],
    [{ room: { roomId: room.id }, user: 'x'.repeat(41) }, ERRORS.userTooLong],
  ]
  for (const [payload, error] of cases) {
    assert.deepEqual(joinRoom(state, payload, 'b'), { error })
  }
})

test('joinRoom rejects newcomers once a room has too many people connected', () => {
  const { state, room, participant } = setup()
  for (let i = 1; i < MAX_PARTICIPANTS; i++) {
    joinRoom(state, { room: { roomId: room.id }, user: `P${i}` }, `s${i}`)
  }
  assert.deepEqual(
    joinRoom(state, { room: { roomId: room.id }, user: 'Late' }, 'late'),
    { error: ERRORS.roomFull },
  )

  leaveRooms(state, 's1', 1)
  assert.equal(
    joinRoom(state, { room: { roomId: room.id }, user: 'Late' }, 'late').room,
    room,
  )
  assert.equal(
    joinRoom(
      state,
      { room: { roomId: room.id }, sessionToken: participant.token },
      'socket-a',
    ).participant,
    participant,
  )
})

test('stored seats are capped by dropping the earliest-joined absentee', () => {
  const { state, room, participant: host } = setup()
  for (let i = 1; i < MAX_STORED_PARTICIPANTS; i++) {
    joinRoom(state, { room: { roomId: room.id }, user: `P${i}` }, `s${i}`)
    if (i > 1) leaveRooms(state, `s${i}`, 1)
  }
  const [, firstGuest, secondGuest] = room.participants.values()
  leaveRooms(state, 's1', 1)
  assert.equal(room.participants.size, MAX_STORED_PARTICIPANTS)

  const { participant } = joinRoom(
    state,
    { room: { roomId: room.id }, user: 'New' },
    'new',
  )

  assert.equal(room.participants.size, MAX_STORED_PARTICIPANTS)
  assert.equal(room.participants.has(firstGuest.id), false)
  assert.equal(room.participants.has(secondGuest.id), true)
  assert.equal(room.participants.has(host.id), true)
  assert.equal(room.participants.get(participant.id), participant)
})

test('a session token rejoins as the same participant on a new socket', () => {
  const { state, room, participant } = setup()
  leaveRooms(state, 'socket-a', 1)

  const rejoined = joinRoom(
    state,
    {
      room: { roomId: room.id },
      user: 'Renamed',
      sessionToken: participant.token,
    },
    'socket-b',
  )

  assert.equal(rejoined.participant, participant)
  assert.equal(participant.socketId, 'socket-b')
  assert.equal(participant.user, 'Alex')
  assert.equal(room.participants.size, 1)
  assert.equal(room.emptySince, null)
  assert.equal(room.hostId, participant.id)
})

test('an unknown token joins as a new participant', () => {
  const { state, room } = setup()
  const { participant } = joinRoom(
    state,
    { room: { roomId: room.id }, user: 'Sam', sessionToken: 'guess' },
    'b',
  )
  assert.equal(participant.user, 'Sam')
  assert.equal(room.participants.size, 2)
})

test('joining again from the same socket reuses its participant', () => {
  const { state, room, participant } = setup()
  const again = joinRoom(
    state,
    { room: { roomId: room.id }, user: 'Alex' },
    'socket-a',
  )
  assert.equal(again.participant, participant)
  assert.equal(room.participants.size, 1)
})

test('switching identity on one socket detaches the previous participant', () => {
  const { state, room, participant: host } = setup()
  const { participant: other } = joinRoom(
    state,
    { room: { roomId: room.id }, user: 'Sam' },
    'b',
  )
  leaveRooms(state, 'b', 1)

  joinRoom(
    state,
    { room: { roomId: room.id }, sessionToken: other.token },
    'socket-a',
  )
  assert.equal(other.socketId, 'socket-a')
  assert.equal(host.socketId, null)
  assert.equal(room.hostId, other.id)
})

test('leaveRooms hands the host role to the longest-connected participant', () => {
  const { state, room, participant: host } = setup()
  const second = joinRoom(state, { room: { roomId: room.id }, user: 'B' }, 'b')
  joinRoom(state, { room: { roomId: room.id }, user: 'C' }, 'c')

  const affected = leaveRooms(state, 'socket-a', 1000)

  assert.deepEqual(affected, [room])
  assert.equal(host.socketId, null)
  assert.equal(room.hostId, second.participant.id)
  assert.equal(room.emptySince, null)
})

test('the last participant leaving starts the grace period and pauses the timer', () => {
  const { state, room } = setup()
  room.timer.running = true
  room.timer.remaining = 42

  leaveRooms(state, 'socket-a', 1000)

  assert.equal(room.emptySince, 1000)
  assert.equal(room.hostId, null)
  assert.deepEqual(room.timer, { duration: 300, remaining: 42, running: false })
})

test('the first person back into an empty room becomes host', () => {
  const { state, room } = setup()
  leaveRooms(state, 'socket-a', 1)
  const { participant } = joinRoom(
    state,
    { room: { roomId: room.id }, user: 'Sam' },
    'b',
  )
  assert.equal(room.hostId, participant.id)
})

test('leaveRooms ignores sockets that are not in any room', () => {
  const { state } = setup()
  assert.deepEqual(leaveRooms(state, 'nobody', 1), [])
})

test('memberOf only resolves connected members of the room', () => {
  const { state, room, participant } = setup()
  assert.deepEqual(memberOf(state, room.id, 'socket-a'), { room, participant })
  assert.equal(memberOf(state, room.id, 'stranger'), null)
  assert.equal(memberOf(state, 'missing', 'socket-a'), null)
  assert.equal(memberOf(state, { id: room.id }, 'socket-a'), null)
})

test('castVote accepts deck cards and null only', () => {
  const { participant } = setup()
  assert.equal(castVote(participant, 8), true)
  assert.equal(participant.vote, 8)
  assert.equal(castVote(participant, 'x'.repeat(1000)), false)
  assert.equal(castVote(participant, { evil: true }), false)
  assert.equal(participant.vote, 8)
  assert.equal(castVote(participant, null), true)
  assert.equal(participant.vote, null)
})

test('setVotesRevealed stores booleans only', () => {
  const { room } = setup()
  assert.equal(setVotesRevealed(room, true), true)
  assert.equal(room.revealed, true)
  assert.equal(setVotesRevealed(room, 'yes'), false)
  assert.equal(room.revealed, true)
})

test('clearVotes resets every vote and hides the round', () => {
  const { state, room, participant } = setup()
  const other = joinRoom(state, { room: { roomId: room.id }, user: 'B' }, 'b')
  participant.vote = 3
  other.participant.vote = '?'
  room.revealed = true

  assert.equal(clearVotes(room), true)
  assert.equal(participant.vote, null)
  assert.equal(other.participant.vote, null)
  assert.equal(room.revealed, false)
})

test('roomView exposes only connected players and no identifiers', () => {
  const { state, room, participant } = setup()
  joinRoom(state, { room: { roomId: room.id }, user: 'Gone' }, 'b')
  leaveRooms(state, 'b', 1)
  participant.vote = 5
  room.revealed = true

  assert.deepEqual(roomView(room, 'https://example.test'), {
    players: {
      'socket-a': { user: 'Alex', vote: 5, color: participant.color },
    },
    shareUrl: `https://example.test/room/${room.id}`,
    roomName: 'Sprint 1',
    hostId: 'socket-a',
    revealed: true,
  })
})

test('roomView reports no host when the room is empty', () => {
  const { state, room } = setup()
  leaveRooms(state, 'socket-a', 1)
  assert.equal(roomView(room, '').hostId, null)
})

test('roomView hides other people’s votes from the viewer until reveal', () => {
  const { state, room, participant } = setup()
  const { participant: sam } = joinRoom(
    state,
    { room: { roomId: room.id }, user: 'Sam' },
    'socket-b',
  )
  joinRoom(state, { room: { roomId: room.id }, user: 'Pat' }, 'socket-c')
  participant.vote = 5
  sam.vote = 'coffee'

  const votesSeenBy = (viewer) =>
    Object.fromEntries(
      Object.entries(roomView(room, '', viewer).players).map(([id, p]) => [
        id,
        p.vote,
      ]),
    )

  assert.deepEqual(votesSeenBy('socket-a'), {
    'socket-a': 5,
    'socket-b': HIDDEN_VOTE,
    'socket-c': null,
  })
  assert.deepEqual(votesSeenBy('socket-c'), {
    'socket-a': HIDDEN_VOTE,
    'socket-b': HIDDEN_VOTE,
    'socket-c': null,
  })
  assert.equal(votesSeenBy(undefined)['socket-a'], HIDDEN_VOTE)

  room.revealed = true
  assert.deepEqual(votesSeenBy('socket-c'), {
    'socket-a': 5,
    'socket-b': 'coffee',
    'socket-c': null,
  })
})
