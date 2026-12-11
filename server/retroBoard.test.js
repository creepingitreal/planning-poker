import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  assignCard,
  DEFAULT_TIMER_DURATION,
  MAX_TIMER_DURATION,
  addCard,
  addColumn,
  boardForParticipant,
  bringCardToFront,
  deleteCard,
  deleteColumn,
  editCard,
  likeCard,
  newRetroBoard,
  newRetroTimer,
  pauseTimer,
  resetTimer,
  setBoardRevealed,
  stackCards,
  startTimer,
  tickTimer,
  unstackCard,
  unlikeCard,
  updateColumnTitle,
} from './retroBoard.js'
import { MAX_CARDS, MAX_COLUMNS } from './limits.js'

const alex = { id: 'alex', color: '#111111' }
const sam = { id: 'sam', color: '#222222' }

const boardWithCard = (text = 'Shipped it') => {
  const board = newRetroBoard()
  addCard(board, alex, { columnId: 'went-well', text })
  return { board, card: board.cards[0] }
}

test('a new board has the three default columns and no cards', () => {
  assert.deepEqual(newRetroBoard(), {
    columns: [
      { id: 'went-well', title: 'Went Well' },
      { id: 'to-improve', title: 'To Improve' },
      { id: 'action-items', title: 'Action Items' },
    ],
    cards: [],
    revealed: false,
    hasBeenRevealed: false,
  })
})

test('addCard trims text and records the author', () => {
  const { board, card } = boardWithCard('  Shipped it  ')
  assert.equal(board.cards.length, 1)
  assert.equal(card.text, 'Shipped it')
  assert.equal(card.authorId, 'alex')
  assert.equal(card.color, '#111111')
  assert.equal(card.assignee, null)
  assert.match(card.id, /^card-/)
})

test('addCard rejects unknown columns, blank or oversized text, and a full board', () => {
  const board = newRetroBoard()
  assert.equal(addCard(board, alex, { columnId: 'nope', text: 'x' }), false)
  assert.equal(
    addCard(board, alex, { columnId: 'went-well', text: ' ' }),
    false,
  )
  assert.equal(addCard(board, alex, { columnId: 'went-well', text: 5 }), false)
  assert.equal(
    addCard(board, alex, { columnId: 'went-well', text: 'x'.repeat(501) }),
    false,
  )
  assert.equal(addCard(board, alex, { columnId: { id: 1 }, text: 'x' }), false)

  for (let i = 0; i < MAX_CARDS; i++) {
    addCard(board, alex, { columnId: 'went-well', text: `${i}` })
  }
  assert.equal(
    addCard(board, alex, { columnId: 'went-well', text: 'x' }),
    false,
  )
  assert.equal(board.cards.length, MAX_CARDS)
})

test('only the author can edit or delete a card', () => {
  const { board, card } = boardWithCard()

  assert.equal(
    editCard(board, sam, { cardId: card.id, text: 'Hijacked' }),
    false,
  )
  assert.equal(deleteCard(board, sam, { cardId: card.id }), false)
  assert.equal(editCard(board, alex, { cardId: card.id, text: ' ' }), false)
  assert.equal(editCard(board, alex, { cardId: 'missing', text: 'x' }), false)
  assert.equal(card.text, 'Shipped it')

  assert.equal(
    editCard(board, alex, { cardId: card.id, text: ' Edited ' }),
    true,
  )
  assert.equal(card.text, 'Edited')
  assert.equal(deleteCard(board, alex, { cardId: card.id }), true)
  assert.deepEqual(board.cards, [])
  assert.equal(deleteCard(board, alex, { cardId: card.id }), false)
})

test('only revealed action items accept a bounded assignee or null', () => {
  const board = newRetroBoard()
  addCard(board, alex, { columnId: 'action-items', text: 'Send follow-up' })
  addCard(board, sam, { columnId: 'to-improve', text: 'Other card' })
  const [actionCard, otherCard] = board.cards

  assert.equal(
    assignCard(board, { cardId: actionCard.id, assignee: 'Alex' }),
    false,
  )
  setBoardRevealed(board, true)
  assert.equal(
    assignCard(board, { cardId: otherCard.id, assignee: 'Alex' }),
    false,
  )
  assert.equal(
    assignCard(board, { cardId: 'missing', assignee: 'Alex' }),
    false,
  )

  assert.equal(
    assignCard(board, { cardId: actionCard.id, assignee: '  Alex  ' }),
    true,
  )
  assert.equal(actionCard.assignee, 'Alex')
  for (const assignee of ['', '  ', 'x'.repeat(41), 5, {}]) {
    assert.equal(assignCard(board, { cardId: actionCard.id, assignee }), false)
    assert.equal(actionCard.assignee, 'Alex')
  }

  assert.equal(
    assignCard(board, { cardId: actionCard.id, assignee: null }),
    true,
  )
  assert.equal(actionCard.assignee, null)
})

test('participants can stack revealed cards in one column and merge stacks', () => {
  const board = newRetroBoard()
  addCard(board, alex, { columnId: 'went-well', text: 'First' })
  addCard(board, sam, { columnId: 'went-well', text: 'Second' })
  addCard(board, alex, { columnId: 'went-well', text: 'Third' })
  addCard(board, alex, { columnId: 'to-improve', text: 'Different column' })
  addCard(board, sam, { columnId: 'action-items', text: 'Action item' })
  const [first, second, third, otherColumn, actionItem] = board.cards

  assert.equal(
    stackCards(board, { cardId: first.id, targetCardId: second.id }),
    false,
  )
  setBoardRevealed(board, true)
  assert.equal(
    stackCards(board, { cardId: actionItem.id, targetCardId: first.id }),
    false,
  )
  assert.equal(
    stackCards(board, { cardId: first.id, targetCardId: actionItem.id }),
    false,
  )
  assert.equal(actionItem.stackId, undefined)
  assert.equal(
    stackCards(board, { cardId: first.id, targetCardId: second.id }),
    true,
  )
  assert.ok(first.stackId)
  assert.equal(first.stackId, second.stackId)
  assert.equal(
    stackCards(board, { cardId: third.id, targetCardId: first.id }),
    true,
  )
  assert.equal(third.stackId, first.stackId)
  assert.equal(second.stackId, first.stackId)
  assert.equal(
    stackCards(board, { cardId: first.id, targetCardId: first.id }),
    false,
  )
  assert.equal(
    stackCards(board, { cardId: first.id, targetCardId: otherColumn.id }),
    false,
  )
  assert.equal(
    stackCards(board, { cardId: 'missing', targetCardId: second.id }),
    false,
  )
})

test('participants can unstack one revealed card and dissolve singleton groups', () => {
  const board = newRetroBoard()
  addCard(board, alex, { columnId: 'went-well', text: 'First' })
  addCard(board, sam, { columnId: 'went-well', text: 'Second' })
  const [first, second] = board.cards

  assert.equal(unstackCard(board, { cardId: first.id }), false)
  setBoardRevealed(board, true)
  assert.equal(
    stackCards(board, { cardId: first.id, targetCardId: second.id }),
    true,
  )
  assert.equal(unstackCard(board, { cardId: first.id }), true)
  assert.equal(first.stackId, undefined)
  assert.equal(second.stackId, undefined)
  assert.equal(unstackCard(board, { cardId: first.id }), false)
})

test('participants can bring a card to the front of its stack', () => {
  const board = newRetroBoard()
  addCard(board, alex, { columnId: 'went-well', text: 'First' })
  addCard(board, sam, { columnId: 'went-well', text: 'Second' })
  addCard(board, alex, { columnId: 'went-well', text: 'Third' })
  addCard(board, alex, { columnId: 'to-improve', text: 'Other board' })
  const [first, second, third, otherBoard] = board.cards

  assert.equal(bringCardToFront(board, { cardId: first.id }), false)
  setBoardRevealed(board, true)
  stackCards(board, { cardId: first.id, targetCardId: second.id })
  stackCards(board, { cardId: third.id, targetCardId: first.id })

  assert.equal(bringCardToFront(board, { cardId: first.id }), true)
  assert.deepEqual(board.cards, [second, third, first, otherBoard])
  assert.equal(bringCardToFront(board, { cardId: first.id }), false)
  assert.equal(bringCardToFront(board, { cardId: otherBoard.id }), false)
})

test('deleting a card removes a singleton stack and hides stack membership until reveal', () => {
  const board = newRetroBoard()
  addCard(board, alex, { columnId: 'went-well', text: 'First' })
  addCard(board, sam, { columnId: 'went-well', text: 'Second' })
  const [first, second] = board.cards
  setBoardRevealed(board, true)
  stackCards(board, { cardId: first.id, targetCardId: second.id })

  assert.equal(
    boardForParticipant(board, 'alex').cards[0].stackId,
    first.stackId,
  )
  setBoardRevealed(board, false)
  assert.equal('stackId' in boardForParticipant(board, 'alex').cards[0], false)
  assert.equal(deleteCard(board, sam, { cardId: second.id }), true)
  assert.equal(first.stackId, undefined)
})

test('column titles are trimmed and bounded', () => {
  const board = newRetroBoard()
  assert.equal(
    updateColumnTitle(board, { columnId: 'went-well', title: ' Wins ' }),
    true,
  )
  assert.equal(board.columns[0].title, 'Wins')
  assert.equal(
    updateColumnTitle(board, { columnId: 'went-well', title: 'x'.repeat(41) }),
    false,
  )
  assert.equal(
    updateColumnTitle(board, { columnId: 'nope', title: 'X' }),
    false,
  )
  assert.equal(board.columns[0].title, 'Wins')
})

test('addColumn stops at the column limit', () => {
  const board = newRetroBoard()
  while (board.columns.length < MAX_COLUMNS) {
    assert.equal(addColumn(board), true)
  }
  assert.equal(addColumn(board), false)
  assert.equal(board.columns.length, MAX_COLUMNS)
  assert.equal(board.columns.at(-1).title, 'New Board')
  assert.equal(
    new Set(board.columns.map((column) => column.id)).size,
    MAX_COLUMNS,
  )
})

test('deleteColumn removes its cards and allows deleting the last board', () => {
  const { board } = boardWithCard()
  addCard(board, sam, { columnId: 'to-improve', text: 'Keep until deleted' })
  setBoardRevealed(board, true)

  assert.equal(deleteColumn(board, { columnId: 'missing' }), false)
  assert.equal(deleteColumn(board, {}), false)
  assert.equal(board.columns.length, 3)
  assert.equal(board.cards.length, 2)

  assert.equal(deleteColumn(board, { columnId: 'went-well' }), true)
  assert.deepEqual(
    board.columns.map(({ id }) => id),
    ['to-improve', 'action-items'],
  )
  assert.deepEqual(
    board.cards.map(({ columnId }) => columnId),
    ['to-improve'],
  )
  assert.equal(board.revealed, true)
  assert.equal(deleteColumn(board, { columnId: 'to-improve' }), true)
  assert.equal(deleteColumn(board, { columnId: 'action-items' }), true)
  assert.deepEqual(board.columns, [])
  assert.deepEqual(board.cards, [])
  assert.equal(board.revealed, false)
  assert.equal(board.hasBeenRevealed, false)
})

test('likes need a revealed board and are tallied per participant', () => {
  const { board, card } = boardWithCard()
  assert.equal(likeCard(board, sam, { cardId: card.id }), false)

  setBoardRevealed(board, true)
  likeCard(board, sam, { cardId: card.id })
  likeCard(board, sam, { cardId: card.id })
  likeCard(board, alex, { cardId: card.id })
  assert.deepEqual(card.likes, { sam: 2, alex: 1 })
  assert.equal(likeCard(board, sam, { cardId: 'missing' }), false)

  assert.equal(unlikeCard(board, sam, { cardId: card.id }), true)
  assert.equal(unlikeCard(board, alex, { cardId: card.id }), true)
  assert.deepEqual(card.likes, { sam: 1 })
  assert.equal(unlikeCard(board, alex, { cardId: card.id }), false)
  assert.equal(unlikeCard(board, alex, { cardId: 'missing' }), false)

  setBoardRevealed(board, false)
  assert.equal(unlikeCard(board, sam, { cardId: card.id }), false)
})

test('setBoardRevealed defaults to revealing and ignores non-booleans', () => {
  const board = newRetroBoard()
  assert.equal(setBoardRevealed(board), true)
  assert.equal(board.revealed, true)
  assert.equal(board.hasBeenRevealed, true)
  assert.equal(setBoardRevealed(board, false), true)
  assert.equal(board.revealed, false)
  assert.equal(board.hasBeenRevealed, true)
  assert.equal(setBoardRevealed(board, 'yes'), false)
  assert.equal(board.revealed, false)
})

test('cards stay private to their author until the board is revealed', () => {
  const { board, card } = boardWithCard()
  const colourFor = () => '#999999'

  assert.deepEqual(boardForParticipant(board, 'alex', colourFor).cards, [
    {
      id: card.id,
      columnId: 'went-well',
      isOwn: true,
      color: '#111111',
      likes: 0,
      myLikes: 0,
      text: 'Shipped it',
    },
  ])
  assert.deepEqual(boardForParticipant(board, 'sam', colourFor).cards[0], {
    id: card.id,
    columnId: 'went-well',
    isOwn: false,
    color: '#111111',
    likes: 0,
    myLikes: 0,
    text: null,
    hidden: true,
  })

  setBoardRevealed(board, true)
  likeCard(board, sam, { cardId: card.id })
  const revealed = boardForParticipant(board, 'sam', colourFor)
  assert.equal(revealed.revealed, true)
  assert.equal(revealed.cards[0].text, 'Shipped it')
  assert.equal(revealed.cards[0].myLikes, 1)
  assert.equal(revealed.cards[0].likes, 1)
})

test('hiding a revealed board masks cards for authors but keeps their text', () => {
  const { board } = boardWithCard()
  setBoardRevealed(board, true)
  setBoardRevealed(board, false)

  const own = boardForParticipant(board, 'alex').cards[0]
  assert.equal(own.hidden, true)
  assert.equal(own.text, 'Shipped it')
  assert.equal(boardForParticipant(board, 'sam').cards[0].text, null)
})

test('card colour falls back to the author lookup, then null', () => {
  const { board, card } = boardWithCard()
  card.color = null
  assert.equal(
    boardForParticipant(board, 'sam', () => '#abcdef').cards[0].color,
    '#abcdef',
  )
  assert.equal(boardForParticipant(board, 'sam').cards[0].color, null)
})

test('assignees are shared only for revealed action items', () => {
  const board = newRetroBoard()
  addCard(board, alex, { columnId: 'action-items', text: 'Send follow-up' })
  const [card] = board.cards

  assert.equal('assignee' in boardForParticipant(board, 'sam').cards[0], false)
  setBoardRevealed(board, true)
  assignCard(board, { cardId: card.id, assignee: 'Alex' })
  assert.equal(boardForParticipant(board, 'sam').cards[0].assignee, 'Alex')
  setBoardRevealed(board, false)
  assert.equal('assignee' in boardForParticipant(board, 'sam').cards[0], false)
})

test('the timer starts only when stopped with time left', () => {
  const timer = newRetroTimer()
  assert.deepEqual(timer, {
    duration: DEFAULT_TIMER_DURATION,
    remaining: DEFAULT_TIMER_DURATION,
    running: false,
  })
  assert.equal(startTimer(timer), true)
  assert.equal(startTimer(timer), false)
  assert.equal(pauseTimer(timer), true)
  assert.equal(timer.running, false)

  timer.remaining = 0
  assert.equal(startTimer(timer), false)
})

test('resetTimer accepts whole durations within the limit', () => {
  const timer = newRetroTimer()
  timer.running = true
  timer.remaining = 10

  resetTimer(timer, 120)
  assert.deepEqual(timer, { duration: 120, remaining: 120, running: false })

  for (const duration of [
    0,
    -5,
    1.5,
    MAX_TIMER_DURATION + 1,
    '60',
    undefined,
  ]) {
    resetTimer(timer, duration)
    assert.equal(timer.duration, 120)
  }
  resetTimer(timer, MAX_TIMER_DURATION)
  assert.equal(timer.duration, MAX_TIMER_DURATION)
})

test('tickTimer counts down and stops at zero', () => {
  const timer = { duration: 2, remaining: 2, running: true }
  assert.equal(tickTimer(timer), false)
  assert.deepEqual(timer, { duration: 2, remaining: 1, running: true })
  assert.equal(tickTimer(timer), true)
  assert.deepEqual(timer, { duration: 2, remaining: 0, running: false })
  assert.equal(tickTimer(timer), true)
  assert.equal(timer.remaining, 0)
})
