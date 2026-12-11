// Retro board and shared timer socket handlers. Any connected participant may
// change the board or run the timer; everyone else is ignored.

import { onSafe } from './safeHandler.js'
import { memberOf } from './rooms.js'
import { stopTimerInterval } from './state.js'
import {
  assignCard,
  addCard,
  addColumn,
  boardForParticipant,
  bringCardToFront,
  deleteCard,
  deleteColumn,
  editCard,
  likeCard,
  newRetroBoard,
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

const colourLookup = (room) => (participantId) =>
  room.participants.get(participantId)?.color

// Each participant gets their own filtered view of the board.
export const sendBoard = (io, room, participant) => {
  if (!participant.socketId) return
  io.to(participant.socketId).emit('updateBoard', {
    board: boardForParticipant(room.board, participant.id, colourLookup(room)),
  })
}

export const broadcastBoard = (io, room) => {
  for (const participant of room.participants.values()) {
    sendBoard(io, room, participant)
  }
}

export const sendTimer = (target, room) => {
  target.emit('updateTimer', { timer: room.timer })
}

export const broadcastTimer = (io, room) => sendTimer(io.to(room.id), room)

export const registerRetroHandlers = (
  io,
  socket,
  { state, timerTickMs = 1000 },
) => {
  const onMember = (event, action, broadcast) => {
    onSafe(socket, event, (payload) => {
      const member = memberOf(state, payload.roomId, socket.id)
      if (member && action(member, payload)) broadcast(io, member.room)
    })
  }

  const onBoard = (event, action) => onMember(event, action, broadcastBoard)
  const onTimer = (event, action) => onMember(event, action, broadcastTimer)

  onBoard('addCard', ({ room, participant }, payload) =>
    addCard(room.board, participant, payload),
  )
  onBoard('assignCard', ({ room }, payload) => assignCard(room.board, payload))
  onBoard('editCard', ({ room, participant }, payload) =>
    editCard(room.board, participant, payload),
  )
  onBoard('deleteCard', ({ room, participant }, payload) =>
    deleteCard(room.board, participant, payload),
  )
  onBoard('stackCard', ({ room }, payload) => stackCards(room.board, payload))
  onBoard('bringCardToFront', ({ room }, payload) =>
    bringCardToFront(room.board, payload),
  )
  onBoard('unstackCard', ({ room }, payload) =>
    unstackCard(room.board, payload),
  )
  onBoard('likeCard', ({ room, participant }, payload) =>
    likeCard(room.board, participant, payload),
  )
  onBoard('unlikeCard', ({ room, participant }, payload) =>
    unlikeCard(room.board, participant, payload),
  )
  onBoard('updateColumnTitle', ({ room }, payload) =>
    updateColumnTitle(room.board, payload),
  )
  onBoard('addColumn', ({ room }) => addColumn(room.board))
  onBoard('deleteColumn', ({ room }, payload) =>
    deleteColumn(room.board, payload),
  )
  onBoard('revealCards', ({ room }, { visibility }) =>
    setBoardRevealed(room.board, visibility),
  )
  onBoard('clearBoard', ({ room }) => {
    room.board = newRetroBoard()
    return true
  })

  onTimer('startTimer', ({ room }) => {
    if (!startTimer(room.timer)) return false
    stopTimerInterval(state, room.id)
    state.timerIntervals.set(
      room.id,
      setInterval(() => {
        if (tickTimer(room.timer)) stopTimerInterval(state, room.id)
        broadcastTimer(io, room)
      }, timerTickMs),
    )
    return true
  })
  onTimer('pauseTimer', ({ room }) => {
    stopTimerInterval(state, room.id)
    return pauseTimer(room.timer)
  })
  onTimer('resetTimer', ({ room }, { duration }) => {
    stopTimerInterval(state, room.id)
    return resetTimer(room.timer, duration)
  })
}
