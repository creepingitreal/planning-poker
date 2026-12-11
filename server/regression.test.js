// Regression tests for the bugs reproduced with a live Socket.IO probe before
// Phase 1. Each one failed against the original server.
import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import {
  createRoom,
  joinRoom,
  nextEvent,
  settledEvent,
  startServer,
} from './socketHarness.js'

let harness

beforeEach(async () => {
  harness = await startServer()
})

afterEach(async () => {
  await harness.close()
})

test('a joinRoom packet with no payload does not crash the server', async () => {
  const attacker = await harness.connect()
  attacker.emit('joinRoom')
  attacker.emit('createRoom')
  attacker.emit('castVote')
  attacker.emit('addCard', null)
  attacker.emit('startTimer', 'not-an-object')

  const host = await harness.connect()
  const { roomName } = await createRoom(host, { roomName: 'Still alive' })
  assert.equal(roomName, 'Still alive')
})

test('updateRoom exposes nothing another client can use to take over the host', async () => {
  const host = await harness.connect()
  const guest = await harness.connect()
  const { roomId } = await createRoom(host)

  const update = settledEvent(guest, 'updateRoom')
  await joinRoom(guest, { room: { roomId }, user: 'Guest' })
  const { players, hostId } = await update

  for (const player of Object.values(players)) {
    assert.deepEqual(Object.keys(player).sort(), ['color', 'user', 'vote'])
  }

  const secrets = JSON.stringify(players).match(/[\w-]{8,}/g) ?? []
  for (const secret of secrets) {
    const impostor = await harness.connect()
    await joinRoom(impostor, {
      room: { roomId },
      user: 'Impostor',
      clientId: secret,
      sessionToken: secret,
    })
  }

  const finalState = await settledEvent(host, 'updateRoom')
  const view = finalState ?? { players, hostId }
  assert.equal(view.hostId, host.id)
  assert.equal(view.players[host.id]?.user, 'Alex')
})

test('a client-sent fromLink flag cannot bypass an invite-only session', async () => {
  const host = await harness.connect()
  await createRoom(host, { roomName: 'Private retro', locked: true })

  const outsider = await harness.connect()
  const { error } = await joinRoom(outsider, {
    room: { roomName: 'Private retro' },
    user: 'Outsider',
    fromLink: true,
  })

  assert.equal(error?.message, 'This session is invite-only.')
})

test('the server issues the room ID instead of trusting the client', async () => {
  const host = await harness.connect()
  const joined = nextEvent(host, 'roomJoined')
  host.emit('createRoom', {
    room: { roomId: 'aa-aa-aa-aa', roomName: 'Chosen id' },
    user: 'Alex',
  })
  const { roomId } = await joined

  assert.notEqual(roomId, 'aa-aa-aa-aa')
  assert.match(roomId, /^[A-Za-z0-9_-]{16}$/)
})

test('joining by session name finds the session', async () => {
  const host = await harness.connect()
  const { roomId } = await createRoom(host, { roomName: 'Team Standup' })

  const guest = await harness.connect()
  const { joined, error } = await joinRoom(guest, {
    room: { roomName: 'team standup' },
    user: 'Guest',
  })

  assert.equal(error, undefined)
  assert.equal(joined.roomId, roomId)
})
