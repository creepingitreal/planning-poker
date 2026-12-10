// Integration tests for the room and planning poker socket contract.
import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import {
  createRoom,
  joinRoom,
  nextEvent,
  settledEvent,
  startServer,
} from './socketHarness.js'
import { HIDDEN_VOTE } from '../shared/voteDeck.mjs'

let harness

beforeEach(async () => {
  harness = await startServer({ baseUrl: 'https://scrumble.test' })
})

afterEach(async () => {
  await harness.close()
})

const emitAndSettle = async (listener, sender, event, payload) => {
  const update = settledEvent(listener, 'updateRoom')
  sender.emit(event, payload)
  return update
}

test('creating a room returns a session token and broadcasts the room', async () => {
  const host = await harness.connect()
  const update = nextEvent(host, 'updateRoom')
  const joined = await createRoom(host, { roomName: 'Sprint 9' })

  assert.equal(joined.roomName, 'Sprint 9')
  assert.match(joined.sessionToken, /^[\w-]{43}$/)
  const [participant] = harness.state.rooms
    .get(joined.roomId)
    .participants.values()
  assert.deepEqual(await update, {
    players: {
      [host.id]: { user: 'Alex', vote: null, color: participant.color },
    },
    shareUrl: `https://scrumble.test/room/${joined.roomId}`,
    roomName: 'Sprint 9',
    hostId: host.id,
    revealed: false,
  })
})

test('invalid create and join requests get a roomError', async () => {
  const client = await harness.connect()

  let error = nextEvent(client, 'roomError')
  client.emit('createRoom', { room: { roomName: 'x'.repeat(61) }, user: 'A' })
  assert.match((await error).message, /up to 60 characters/)

  error = nextEvent(client, 'roomError')
  client.emit('joinRoom', { room: { roomId: 'missing' }, user: 'A' })
  assert.equal((await error).message, 'Session not found.')
})

test('getRoomName resolves known rooms only', async () => {
  const host = await harness.connect()
  const { roomId } = await createRoom(host, { roomName: 'Lookup' })

  let reply = nextEvent(host, 'roomNameResolved')
  host.emit('getRoomName', roomId)
  assert.deepEqual(await reply, { roomName: 'Lookup' })

  reply = nextEvent(host, 'roomNameResolved')
  host.emit('getRoomName', { roomId })
  assert.deepEqual(await reply, { error: 'Session not found' })
})

test('votes must be cards from the deck', async () => {
  const host = await harness.connect()
  const { roomId } = await createRoom(host)
  await settledEvent(host, 'updateRoom')

  let update = await emitAndSettle(host, host, 'castVote', { roomId, vote: 8 })
  assert.equal(update.players[host.id].vote, 8)

  update = await emitAndSettle(host, host, 'castVote', {
    roomId,
    vote: 'x'.repeat(10_000),
  })
  assert.equal(update, undefined)
  assert.equal(
    [...harness.state.rooms.get(roomId).participants.values()][0].vote,
    8,
  )
})

test('people outside the room cannot vote, reveal or clear', async () => {
  const host = await harness.connect()
  const stranger = await harness.connect()
  const { roomId } = await createRoom(host)
  await settledEvent(host, 'updateRoom')

  const update = settledEvent(host, 'updateRoom')
  stranger.emit('castVote', { roomId, vote: 3 })
  stranger.emit('revealVotes', { roomId, visibility: true })
  stranger.emit('clearVotes', { roomId })

  assert.equal(await update, undefined)
  assert.equal(harness.state.rooms.get(roomId).revealed, false)
})

test('reveal state is stored on the server and sent to late joiners', async () => {
  const host = await harness.connect()
  const { roomId } = await createRoom(host)
  await settledEvent(host, 'updateRoom')

  const update = await emitAndSettle(host, host, 'revealVotes', {
    roomId,
    visibility: true,
  })
  assert.equal(update.revealed, true)

  const late = await harness.connect()
  const lateView = settledEvent(late, 'updateRoom')
  await joinRoom(late, { room: { roomId }, user: 'Late' })
  assert.equal((await lateView).revealed, true)
})

test('clearing votes resets every vote and hides the round', async () => {
  const host = await harness.connect()
  const guest = await harness.connect()
  const { roomId } = await createRoom(host)
  await joinRoom(guest, { room: { roomId }, user: 'Sam' })
  await settledEvent(host, 'updateRoom')

  host.emit('castVote', { roomId, vote: 5 })
  guest.emit('castVote', { roomId, vote: '?' })
  host.emit('revealVotes', { roomId, visibility: true })
  await settledEvent(host, 'updateRoom')

  const update = await emitAndSettle(host, guest, 'clearVotes', { roomId })
  assert.equal(update.revealed, false)
  assert.deepEqual(
    Object.values(update.players).map((player) => player.vote),
    [null, null],
  )
})

test('votes stay hidden on the wire until the round is revealed', async () => {
  const host = await harness.connect()
  const guest = await harness.connect()
  const { roomId } = await createRoom(host)
  await joinRoom(guest, { room: { roomId }, user: 'Sam' })
  await settledEvent(host, 'updateRoom')

  const hostView = settledEvent(host, 'updateRoom')
  const guestView = settledEvent(guest, 'updateRoom')
  host.emit('castVote', { roomId, vote: 13 })
  assert.equal((await hostView).players[host.id].vote, 13)
  assert.equal((await guestView).players[host.id].vote, HIDDEN_VOTE)

  let revealed = await emitAndSettle(guest, guest, 'revealVotes', {
    roomId,
    visibility: true,
  })
  assert.equal(revealed.players[host.id].vote, 13)

  revealed = await emitAndSettle(guest, guest, 'revealVotes', {
    roomId,
    visibility: false,
  })
  assert.equal(revealed.players[host.id].vote, HIDDEN_VOTE)
})

test('rejoining with the session token restores the same seat and vote', async () => {
  const host = await harness.connect()
  const { roomId, sessionToken } = await createRoom(host)
  host.emit('castVote', { roomId, vote: 13 })
  await settledEvent(host, 'updateRoom')
  host.disconnect()

  const refreshed = await harness.connect()
  const update = settledEvent(refreshed, 'updateRoom')
  const { joined } = await joinRoom(refreshed, {
    room: { roomId },
    user: 'Alex',
    sessionToken,
  })
  const view = await update

  assert.equal(joined.sessionToken, sessionToken)
  assert.deepEqual(Object.keys(view.players), [refreshed.id])
  assert.equal(view.players[refreshed.id].vote, 13)
  assert.equal(view.hostId, refreshed.id)
})

test('a reconnect takes the seat before the server notices the old socket dropped', async () => {
  const stale = await harness.connect()
  const { roomId, sessionToken } = await createRoom(stale)
  stale.emit('castVote', { roomId, vote: 8 })
  await settledEvent(stale, 'updateRoom')

  const reconnected = await harness.connect()
  await joinRoom(reconnected, { room: { roomId }, user: 'Alex', sessionToken })
  await settledEvent(reconnected, 'updateRoom')

  // Let the server process the old socket's disconnect, then look at the room
  // through a newcomer's eyes and through Alex's own.
  stale.disconnect()
  await settledEvent(reconnected, 'updateRoom', 150)
  const observer = await harness.connect()
  const update = settledEvent(observer, 'updateRoom')
  const ownUpdate = settledEvent(reconnected, 'updateRoom')
  await joinRoom(observer, { room: { roomId }, user: 'Sam' })
  const view = await update

  assert.deepEqual(
    Object.keys(view.players).sort(),
    [observer.id, reconnected.id].sort(),
  )
  assert.equal(view.players[reconnected.id].user, 'Alex')
  assert.equal(view.players[reconnected.id].vote, HIDDEN_VOTE)
  assert.equal(view.hostId, reconnected.id)
  assert.equal((await ownUpdate).players[reconnected.id].vote, 8)
})
