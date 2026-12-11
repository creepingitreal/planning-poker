// Pure retro board and timer logic. Functions mutate the room's board or timer
// and return whether anything changed, so handlers know when to broadcast.

import {
  MAX_CARDS,
  MAX_CARD_TEXT_LENGTH,
  MAX_COLUMNS,
  MAX_COLUMN_TITLE_LENGTH,
  MAX_USER_NAME_LENGTH,
  isId,
  readText,
} from './limits.js'
import {
  MAX_TIMER_DURATION,
  defaultRetroColumns,
} from '../shared/retroDefaults.mjs'

export {
  DEFAULT_TIMER_DURATION,
  MAX_TIMER_DURATION,
  newRetroTimer,
} from '../shared/retroDefaults.mjs'

// cards: [{ id, columnId, authorId, text, color, likes: { [participantId]: count } }]
export const newRetroBoard = () => ({
  columns: defaultRetroColumns(),
  cards: [],
  revealed: false,
  hasBeenRevealed: false,
})

let idCounter = 0
const nextId = (prefix) => `${prefix}-${Date.now()}-${idCounter++}`

const findColumn = (board, columnId) =>
  isId(columnId) ? board.columns.find((column) => column.id === columnId) : null

const findCard = (board, cardId) =>
  isId(cardId) ? board.cards.find((card) => card.id === cardId) : null

const totalLikes = (likes) =>
  Object.values(likes).reduce((total, count) => total + count, 0)

export const addCard = (board, participant, { columnId, text }) => {
  const { value } = readText(text, MAX_CARD_TEXT_LENGTH)
  if (!findColumn(board, columnId) || !value) return false
  if (board.cards.length >= MAX_CARDS) return false

  board.cards.push({
    id: nextId('card'),
    columnId,
    text: value,
    authorId: participant.id,
    color: participant.color ?? null,
    assignee: null,
    likes: {},
  })
  return true
}

export const assignCard = (board, { cardId, assignee }) => {
  const card = findCard(board, cardId)
  if (!board.revealed || !card || card.columnId !== 'action-items') {
    return false
  }
  if (assignee === null) {
    card.assignee = null
    return true
  }

  const { value } = readText(assignee, MAX_USER_NAME_LENGTH)
  if (!value) return false

  card.assignee = value
  return true
}

export const editCard = (board, participant, { cardId, text }) => {
  const card = findCard(board, cardId)
  const { value } = readText(text, MAX_CARD_TEXT_LENGTH)
  if (!card || card.authorId !== participant.id || !value) return false

  card.text = value
  return true
}

export const deleteCard = (board, participant, { cardId }) => {
  const card = findCard(board, cardId)
  if (!card || card.authorId !== participant.id) return false

  board.cards = board.cards.filter((candidate) => candidate !== card)
  normaliseStacks(board)
  return true
}

const normaliseStacks = (board) => {
  const stackCounts = new Map()
  for (const card of board.cards) {
    if (card.stackId) {
      stackCounts.set(card.stackId, (stackCounts.get(card.stackId) ?? 0) + 1)
    }
  }
  for (const card of board.cards) {
    if (card.stackId && stackCounts.get(card.stackId) < 2) {
      delete card.stackId
    }
  }
}

export const stackCards = (board, { cardId, targetCardId }) => {
  const card = findCard(board, cardId)
  const target = findCard(board, targetCardId)
  if (
    !board.revealed ||
    !card ||
    !target ||
    card === target ||
    card.columnId !== target.columnId ||
    card.columnId === 'action-items'
  ) {
    return false
  }

  const stackId = target.stackId ?? card.stackId ?? nextId('stack')
  const stackIds = new Set([card.stackId, target.stackId].filter(Boolean))
  for (const candidate of board.cards) {
    if (
      candidate === card ||
      candidate === target ||
      stackIds.has(candidate.stackId)
    ) {
      candidate.stackId = stackId
    }
  }
  return true
}

export const bringCardToFront = (board, { cardId }) => {
  const card = findCard(board, cardId)
  if (!board.revealed || !card?.stackId) return false

  const stack = board.cards.filter(
    (candidate) => candidate.stackId === card.stackId,
  )
  if (stack.at(-1) === card) return false

  const firstStackIndex = board.cards.findIndex(
    (candidate) => candidate.stackId === card.stackId,
  )
  const remainingCards = board.cards.filter(
    (candidate) => candidate.stackId !== card.stackId,
  )
  const reorderedStack = [
    ...stack.filter((candidate) => candidate !== card),
    card,
  ]
  remainingCards.splice(firstStackIndex, 0, ...reorderedStack)
  board.cards = remainingCards
  return true
}

export const unstackCard = (board, { cardId }) => {
  const card = findCard(board, cardId)
  if (!board.revealed || !card?.stackId) return false

  delete card.stackId
  normaliseStacks(board)
  return true
}

export const updateColumnTitle = (board, { columnId, title }) => {
  const column = findColumn(board, columnId)
  const { value } = readText(title, MAX_COLUMN_TITLE_LENGTH)
  if (!column || !value) return false

  column.title = value
  return true
}

export const addColumn = (board) => {
  if (board.columns.length >= MAX_COLUMNS) return false
  board.columns.push({ id: nextId('board'), title: 'New Board' })
  return true
}

export const deleteColumn = (board, { columnId }) => {
  if (!findColumn(board, columnId)) return false

  board.columns = board.columns.filter((column) => column.id !== columnId)
  board.cards = board.cards.filter((card) => card.columnId !== columnId)
  normaliseStacks(board)
  if (board.columns.length === 0) {
    board.revealed = false
    board.hasBeenRevealed = false
  }
  return true
}

// Likes are only allowed once the board is revealed. A participant may like a
// card more than once; each person's count is tallied.
export const likeCard = (board, participant, { cardId }) => {
  const card = findCard(board, cardId)
  if (!board.revealed || !card) return false

  card.likes[participant.id] = (card.likes[participant.id] ?? 0) + 1
  return true
}

export const unlikeCard = (board, participant, { cardId }) => {
  const card = findCard(board, cardId)
  const count = card?.likes[participant.id] ?? 0
  if (!board.revealed || count <= 0) return false

  if (count === 1) delete card.likes[participant.id]
  else card.likes[participant.id] = count - 1
  return true
}

export const setBoardRevealed = (board, visibility = true) => {
  if (typeof visibility !== 'boolean') return false

  board.revealed = visibility
  if (visibility) board.hasBeenRevealed = true
  return true
}

// Cards are private to their author until the board is revealed. After the
// board has been revealed once, hiding it masks cards for their authors too,
// but authors still receive their own text so they can edit or delete them.
export const boardForParticipant = (board, participantId, colourFor) => {
  const cards = board.cards.map((card) => {
    const isOwn = card.authorId === participantId
    const shared = {
      id: card.id,
      columnId: card.columnId,
      isOwn,
      color: card.color ?? colourFor?.(card.authorId) ?? null,
      likes: totalLikes(card.likes),
      myLikes: card.likes[participantId] ?? 0,
      ...(board.revealed && card.columnId === 'action-items'
        ? { assignee: card.assignee ?? null }
        : {}),
      ...(board.revealed && card.stackId ? { stackId: card.stackId } : {}),
    }

    if (board.revealed || (isOwn && !board.hasBeenRevealed)) {
      return { ...shared, text: card.text }
    }
    return { ...shared, text: isOwn ? card.text : null, hidden: true }
  })

  return { columns: board.columns, cards, revealed: board.revealed }
}

export const startTimer = (timer) => {
  if (timer.running || timer.remaining <= 0) return false
  timer.running = true
  return true
}

export const pauseTimer = (timer) => {
  timer.running = false
  return true
}

export const resetTimer = (timer, duration) => {
  if (
    Number.isInteger(duration) &&
    duration > 0 &&
    duration <= MAX_TIMER_DURATION
  ) {
    timer.duration = duration
  }
  timer.remaining = timer.duration
  timer.running = false
  return true
}

// Advances a running timer by one second. Returns true when it has just finished.
export const tickTimer = (timer) => {
  timer.remaining = Math.max(0, timer.remaining - 1)
  if (timer.remaining > 0) return false
  timer.running = false
  return true
}
