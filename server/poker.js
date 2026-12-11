// Room and Planning Poker socket handlers. They validate membership, call the
// pure functions in rooms.js and broadcast the result.

import { onSafe } from './safeHandler.js'
import {
  castVote,
  clearVotes,
  createRoom,
  joinRoom,
  memberOf,
  roomView,
  setVotesRevealed,
} from './rooms.js'
import { isId } from './limits.js'

// Each connected person gets their own view, because votes are hidden from
// everyone but the voter until the round is revealed.
export const broadcastRoom = (io, room, baseUrl) => {
  for (const participant of room.participants.values()) {
    if (!participant.socketId) continue
    io.to(participant.socketId).emit(
      'updateRoom',
      roomView(room, baseUrl, participant.socketId),
    )
  }
}

export const registerPokerHandlers = (
  io,
  socket,
  { state, baseUrl, onRoomJoined },
) => {
  const enter = ({ room, participant, error }) => {
    if (error) {
      socket.emit('roomError', { message: error })
      return
    }

    socket.join(room.id)
    socket.emit('roomJoined', {
      roomId: room.id,
      roomName: room.name,
      sessionToken: participant.token,
    })
    onRoomJoined?.(room)
    broadcastRoom(io, room, baseUrl)
  }

  onSafe(socket, 'createRoom', (payload) => {
    enter(createRoom(state, payload, socket.id))
  })

  onSafe(socket, 'joinRoom', (payload) => {
    enter(joinRoom(state, payload, socket.id))
  })

  onSafe(socket, 'getRoomName', (_, roomId) => {
    const room = isId(roomId) ? state.rooms.get(roomId) : undefined
    socket.emit(
      'roomNameResolved',
      room ? { roomName: room.name } : { error: 'Session not found' },
    )
  })

  const onMember = (event, action) => {
    onSafe(socket, event, (payload) => {
      const member = memberOf(state, payload.roomId, socket.id)
      if (member && action(member, payload)) {
        broadcastRoom(io, member.room, baseUrl)
      }
    })
  }

  onMember('castVote', ({ participant }, { vote }) =>
    castVote(participant, vote),
  )
  onMember('revealVotes', ({ room }, { visibility }) =>
    setVotesRevealed(room, visibility),
  )
  onMember('clearVotes', ({ room }) => clearVotes(room))
}
