// Integration tests for the retro board, timer, disconnects and room cleanup.
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import {
  createRoom,
  joinRoom,
  nextEvent,
  settledEvent,
  pause,
  startServer,
  waitFor,
} from './socketHarness.js'

let harness

const start = async (options) => {
  harness = await startServer({ timerTickMs: 20, ...options })
  return harness
}

afterEach(async () => {
  await harness?.close()
  harness = undefined
})

const roomWithGuest = async () => {
  const host = await harness.connect()
  const guest = await harness.connect()
  const created = await createRoom(host)
  const hostBoard = settledEvent(host, 'updateBoard')
  const guestBoard = settledEvent(guest, 'updateBoard')
  await joinRoom(guest, { room: { roomId: created.roomId }, user: 'Sam' })
  await Promise.all([hostBoard, guestBoard])
  return { host, guest, ...created }
}

test('joiners receive the board and timer snapshot', async () => {
  await start()
  const host = await harness.connect()
  const board = nextEvent(host, 'updateBoard')
  const timer = nextEvent(host, 'updateTimer')
  await createRoom(host)

  assert.equal((await board).board.columns.length, 3)
  assert.deepEqual((await timer).timer, {
    duration: 300,
    remaining: 300,
    running: false,
  })
})

test('cards are private to their author until the board is revealed', async () => {
  await start()
  const { host, guest, roomId } = await roomWithGuest()

  const hostView = settledEvent(host, 'updateBoard')
  const guestView = settledEvent(guest, 'updateBoard')
  host.emit('addCard', { roomId, columnId: 'went-well', text: 'Secret' })

  assert.equal((await hostView).board.cards[0].text, 'Secret')
  assert.deepEqual(
    { text: null, hidden: true },
    (({ text, hidden }) => ({ text, hidden }))(
      (await guestView).board.cards[0],
    ),
  )

  const revealed = settledEvent(guest, 'updateBoard')
  guest.emit('revealCards', { roomId, visibility: true })
  assert.equal((await revealed).board.cards[0].text, 'Secret')
})

test('board actions from outside the room are ignored', async () => {
  await start()
  const { host, roomId } = await roomWithGuest()
  const stranger = await harness.connect()

  const update = settledEvent(host, 'updateBoard')
  stranger.emit('addCard', { roomId, columnId: 'went-well', text: 'Spam' })
  stranger.emit('addColumn', { roomId })
  stranger.emit('deleteColumn', { roomId, columnId: 'went-well' })
  stranger.emit('revealCards', { roomId, visibility: true })
  stranger.emit('clearBoard', { roomId })

  assert.equal(await update, undefined)
  const { board } = harness.state.rooms.get(roomId)
  assert.equal(board.cards.length, 0)
  assert.equal(board.columns.length, 3)
  assert.equal(board.revealed, false)
})

test('members can edit, like and clear the board', async () => {
  await start()
  const { host, guest, roomId } = await roomWithGuest()

  host.emit('addCard', { roomId, columnId: 'went-well', text: 'Draft' })
  const [{ id: cardId }] = (await settledEvent(host, 'updateBoard')).board.cards

  host.emit('editCard', { roomId, cardId, text: 'Final' })
  host.emit('updateColumnTitle', {
    roomId,
    columnId: 'went-well',
    title: 'Wins',
  })
  host.emit('addColumn', { roomId })
  guest.emit('revealCards', { roomId })
  guest.emit('likeCard', { roomId, cardId })
  guest.emit('likeCard', { roomId, cardId })
  guest.emit('unlikeCard', { roomId, cardId })
  let { board } = await settledEvent(guest, 'updateBoard')

  assert.equal(board.columns[0].title, 'Wins')
  assert.equal(board.columns.length, 4)
  assert.deepEqual(
    (({ text, likes, myLikes }) => ({ text, likes, myLikes }))(board.cards[0]),
    { text: 'Final', likes: 1, myLikes: 1 },
  )

  host.emit('deleteCard', { roomId, cardId })
  ;({ board } = await settledEvent(guest, 'updateBoard'))
  assert.deepEqual(board.cards, [])

  host.emit('addCard', { roomId, columnId: 'went-well', text: 'Again' })
  guest.emit('clearBoard', { roomId })
  ;({ board } = await settledEvent(host, 'updateBoard'))
  assert.equal(board.cards.length, 0)
  assert.equal(board.columns.length, 3)
  assert.equal(board.revealed, false)
})

test('members can assign revealed action items and outsiders are ignored', async () => {
  await start()
  const { host, guest, roomId } = await roomWithGuest()
  const stranger = await harness.connect()

  host.emit('addCard', {
    roomId,
    columnId: 'action-items',
    text: 'Send follow-up',
  })
  await settledEvent(guest, 'updateBoard')
  const [{ id: cardId }] = harness.state.rooms.get(roomId).board.cards

  guest.emit('assignCard', { roomId, cardId, assignee: 'Alex' })
  assert.equal(await settledEvent(host, 'updateBoard'), undefined)
  assert.equal(harness.state.rooms.get(roomId).board.cards[0].assignee, null)

  guest.emit('revealCards', { roomId, visibility: true })
  await settledEvent(host, 'updateBoard')

  const hiddenRequest = settledEvent(host, 'updateBoard')
  stranger.emit('assignCard', { roomId, cardId, assignee: 'Outside' })
  assert.equal(await hiddenRequest, undefined)

  const hostUpdate = nextEvent(host, 'updateBoard')
  const guestUpdate = nextEvent(guest, 'updateBoard')
  guest.emit('assignCard', { roomId, cardId, assignee: '  Alex  ' })
  const [{ board: hostBoard }, { board: guestBoard }] = await Promise.all([
    hostUpdate,
    guestUpdate,
  ])
  assert.equal(hostBoard.cards[0].assignee, 'Alex')
  assert.equal(guestBoard.cards[0].assignee, 'Alex')

  const cleared = nextEvent(host, 'updateBoard')
  guest.emit('assignCard', { roomId, cardId, assignee: null })
  assert.equal((await cleared).board.cards[0].assignee, null)

  const boardCleared = nextEvent(host, 'updateBoard')
  guest.emit('clearBoard', { roomId })
  assert.deepEqual((await boardCleared).board.cards, [])
})

test('members can stack revealed cards and receive the shared stack state', async () => {
  await start()
  const { host, guest, roomId } = await roomWithGuest()
  const cardsUpdated = Promise.all([
    settledEvent(host, 'updateBoard'),
    settledEvent(guest, 'updateBoard'),
  ])
  host.emit('addCard', { roomId, columnId: 'went-well', text: 'First' })
  guest.emit('addCard', { roomId, columnId: 'went-well', text: 'Second' })
  await cardsUpdated
  const cards = harness.state.rooms.get(roomId).board.cards
  const [first, second] = cards
  guest.emit('revealCards', { roomId, visibility: true })
  await settledEvent(host, 'updateBoard')

  const hostUpdate = nextEvent(host, 'updateBoard')
  const guestUpdate = nextEvent(guest, 'updateBoard')
  guest.emit('stackCard', {
    roomId,
    cardId: first.id,
    targetCardId: second.id,
  })

  const [{ board: hostBoard }, { board: guestBoard }] = await Promise.all([
    hostUpdate,
    guestUpdate,
  ])
  assert.equal(hostBoard.cards[0].stackId, hostBoard.cards[1].stackId)
  assert.equal(guestBoard.cards[0].stackId, guestBoard.cards[1].stackId)

  const frontUpdate = nextEvent(guest, 'updateBoard')
  guest.emit('bringCardToFront', { roomId, cardId: first.id })
  const { board: frontBoard } = await frontUpdate
  assert.equal(frontBoard.cards.at(-1).id, first.id)

  const unstackedUpdate = nextEvent(guest, 'updateBoard')
  guest.emit('unstackCard', { roomId, cardId: first.id })
  const { board: unstackedBoard } = await unstackedUpdate
  assert.equal(unstackedBoard.cards[0].stackId, undefined)
  assert.equal(unstackedBoard.cards[1].stackId, undefined)
})

test('unrevealed, cross-column, and outsider stack requests are ignored', async () => {
  await start()
  const { host, roomId } = await roomWithGuest()
  const stranger = await harness.connect()
  host.emit('addCard', { roomId, columnId: 'went-well', text: 'First' })
  host.emit('addCard', { roomId, columnId: 'to-improve', text: 'Second' })
  await settledEvent(host, 'updateBoard')
  const [first, second] = harness.state.rooms.get(roomId).board.cards

  host.emit('stackCard', {
    roomId,
    cardId: first.id,
    targetCardId: second.id,
  })
  stranger.emit('revealCards', { roomId, visibility: true })
  stranger.emit('stackCard', {
    roomId,
    cardId: first.id,
    targetCardId: second.id,
  })
  assert.equal(await settledEvent(host, 'updateBoard'), undefined)
  assert.equal(
    harness.state.rooms.get(roomId).board.cards[0].stackId,
    undefined,
  )

  host.emit('revealCards', { roomId, visibility: true })
  await settledEvent(host, 'updateBoard')
  host.emit('stackCard', {
    roomId,
    cardId: first.id,
    targetCardId: second.id,
  })
  assert.equal(await settledEvent(host, 'updateBoard'), undefined)
  assert.equal(
    harness.state.rooms.get(roomId).board.cards[0].stackId,
    undefined,
  )
})

test('members can delete boards and their cards', async () => {
  await start()
  const { host, guest, roomId } = await roomWithGuest()

  host.emit('addCard', { roomId, columnId: 'went-well', text: 'Remove me' })
  await settledEvent(guest, 'updateBoard')

  const guestBoard = settledEvent(guest, 'updateBoard')
  host.emit('deleteColumn', { roomId, columnId: 'went-well' })
  const { board } = await guestBoard

  assert.deepEqual(
    board.columns.map(({ id }) => id),
    ['to-improve', 'action-items'],
  )
  assert.deepEqual(board.cards, [])
})

test('any member can run the shared timer, which stops at zero', async () => {
  await start()
  const { host, guest, roomId } = await roomWithGuest()

  guest.emit('resetTimer', { roomId, duration: 2 })
  assert.deepEqual((await nextEvent(host, 'updateTimer')).timer, {
    duration: 2,
    remaining: 2,
    running: false,
  })

  guest.emit('startTimer', { roomId })
  assert.equal((await nextEvent(host, 'updateTimer')).timer.running, true)

  const finished = await settledEvent(host, 'updateTimer', 100)
  assert.deepEqual(finished.timer, {
    duration: 2,
    remaining: 0,
    running: false,
  })
  assert.equal(harness.state.timerIntervals.has(roomId), false)
})

test('pausing keeps the remaining time and outsiders cannot touch the timer', async () => {
  await start({ timerTickMs: 60_000 })
  const { host, roomId } = await roomWithGuest()
  const stranger = await harness.connect()

  host.emit('startTimer', { roomId })
  await nextEvent(host, 'updateTimer')
  stranger.emit('pauseTimer', { roomId })
  stranger.emit('resetTimer', { roomId, duration: 10 })
  assert.equal(await settledEvent(host, 'updateTimer'), undefined)

  host.emit('pauseTimer', { roomId })
  assert.deepEqual((await nextEvent(host, 'updateTimer')).timer, {
    duration: 300,
    remaining: 300,
    running: false,
  })
})

test('the host role passes on when the host disconnects', async () => {
  await start()
  const { host, guest } = await roomWithGuest()

  const update = nextEvent(guest, 'updateRoom')
  host.disconnect()
  const view = await update

  assert.equal(view.hostId, guest.id)
  assert.deepEqual(Object.keys(view.players), [guest.id])
})

test('the timer pauses when the room empties and can be restarted', async () => {
  await start({ timerTickMs: 60_000 })
  const host = await harness.connect()
  const { roomId, sessionToken } = await createRoom(host)
  host.emit('startTimer', { roomId })
  await nextEvent(host, 'updateTimer')
  const room = harness.state.rooms.get(roomId)
  host.disconnect()
  await waitFor(() => room.emptySince !== null)

  assert.equal(room.timer.running, false)
  assert.equal(harness.state.timerIntervals.has(roomId), false)
  assert.equal(typeof room.emptySince, 'number')

  const back = await harness.connect()
  const timer = nextEvent(back, 'updateTimer')
  await joinRoom(back, { room: { roomId }, sessionToken })
  assert.equal((await timer).timer.running, false)

  back.emit('startTimer', { roomId })
  assert.equal((await nextEvent(back, 'updateTimer')).timer.running, true)
})

test('empty rooms are deleted after the grace period', async () => {
  let clock = 0
  await start({ graceMs: 1000, sweepIntervalMs: 10, now: () => clock })
  const host = await harness.connect()
  const { roomId } = await createRoom(host)
  const room = harness.state.rooms.get(roomId)
  host.disconnect()
  await waitFor(() => room.emptySince === 0)
  clock = 999
  await pause(30)
  assert.ok(harness.state.rooms.has(roomId))

  clock = 1000
  await waitFor(() => !harness.state.rooms.has(roomId))
})

test('a room that someone is still in is never swept', async () => {
  await start({ graceMs: 0, sweepIntervalMs: 10 })
  const host = await harness.connect()
  const { roomId } = await createRoom(host)
  await pause(30)
  assert.ok(harness.state.rooms.has(roomId))
})
