// In-memory state for every room. It lives only for the lifetime of the
// process (no persistence). Each room holds its participants, poker round,
// retro board and timer together, so cleaning up a room is a single delete.

import { randomBytes, randomUUID } from 'node:crypto'
import { newRetroBoard, newRetroTimer } from './retroBoard.js'

// Empty rooms are kept for as long as the client restores a saved session, so
// a refresh or a short break doesn't wipe the room.
export const ROOM_GRACE_MS = 24 * 60 * 60 * 1000

export const createState = () => ({
  rooms: new Map(), // roomId -> room
  timerIntervals: new Map(), // roomId -> interval handle (never broadcast)
})

// The room ID doubles as the invite: it is the only way into a locked room, so
// it must be unguessable.
export const newRoomId = () => randomBytes(12).toString('base64url')

// Private to one participant in one room. Sent only to that participant and
// presented again to rejoin as the same person.
export const newSessionToken = () => randomBytes(32).toString('base64url')

export const newRoom = ({ id, name, locked = false }) => ({
  id,
  name,
  locked,
  participants: new Map(), // participantId -> participant, in join order
  hostId: null,
  revealed: false,
  board: newRetroBoard(),
  timer: newRetroTimer(),
  emptySince: null,
})

export const newParticipant = ({ user, color, socketId }) => ({
  id: randomUUID(),
  token: newSessionToken(),
  user,
  vote: null,
  color,
  socketId,
})

export const participantForSocket = (room, socketId) => {
  if (!room || !socketId) return undefined
  for (const participant of room.participants.values()) {
    if (participant.socketId === socketId) return participant
  }
  return undefined
}

export const participantForToken = (room, token) => {
  if (typeof token !== 'string' || !token) return undefined
  for (const participant of room.participants.values()) {
    if (participant.token === token) return participant
  }
  return undefined
}

export const isConnected = (participant) => Boolean(participant?.socketId)

export const hasConnectedParticipants = (room) =>
  [...room.participants.values()].some(isConnected)

export const stopTimerInterval = (state, roomId) => {
  const interval = state.timerIntervals.get(roomId)
  if (interval) {
    clearInterval(interval)
    state.timerIntervals.delete(roomId)
  }
}

// Deletes rooms that have been empty for longer than the grace period.
// Returns the IDs of the rooms removed.
export const sweepEmptyRooms = (state, now, graceMs = ROOM_GRACE_MS) => {
  const removed = []
  for (const [roomId, room] of state.rooms) {
    if (room.emptySince !== null && now - room.emptySince >= graceMs) {
      stopTimerInterval(state, roomId)
      state.rooms.delete(roomId)
      removed.push(roomId)
    }
  }
  return removed
}
