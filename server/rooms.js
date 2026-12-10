// Pure room and planning poker logic: creating, joining and leaving rooms, and
// the poker round. Functions return results instead of emitting, so they can be
// tested without sockets.

import { generateUniqueColour } from '../shared/colourAllocation.mjs'
import { HIDDEN_VOTE, isValidVote } from '../shared/voteDeck.mjs'
import {
  MAX_PARTICIPANTS,
  MAX_ROOMS,
  MAX_ROOM_NAME_LENGTH,
  MAX_STORED_PARTICIPANTS,
  MAX_USER_NAME_LENGTH,
  isId,
  isPlainObject,
  readText,
} from './limits.js'
import {
  hasConnectedParticipants,
  isConnected,
  newParticipant,
  newRoom,
  newRoomId,
  participantForSocket,
  participantForToken,
  stopTimerInterval,
} from './state.js'

export const ERRORS = Object.freeze({
  required: 'Session name and username are required.',
  userTooLong: `Usernames can be up to ${MAX_USER_NAME_LENGTH} characters.`,
  roomNameTooLong: `Session names can be up to ${MAX_ROOM_NAME_LENGTH} characters.`,
  notFound: 'Session not found.',
  inviteOnly: 'This session is invite-only.',
  roomFull: 'This session is full.',
  serverFull: 'Too many sessions are open. Please try again later.',
  nameTaken: (name) => `Session "${name}" already exists.`,
})

const nameKey = (name) => name.trim().toLocaleLowerCase()

export const findRoomByName = (state, name) => {
  if (typeof name !== 'string' || !name.trim()) return undefined
  const key = nameKey(name)
  for (const room of state.rooms.values()) {
    if (nameKey(room.name) === key) return room
  }
  return undefined
}

const readUser = (user) => {
  const { value, error } = readText(user, MAX_USER_NAME_LENGTH)
  if (error === 'too-long') return { error: ERRORS.userTooLong }
  if (error) return { error: ERRORS.required }
  return { value }
}

// The host is the longest-connected participant (Map order is join order).
const ensureHost = (room) => {
  if (isConnected(room.participants.get(room.hostId))) return
  const nextHost = [...room.participants.values()].find(isConnected)
  room.hostId = nextHost?.id ?? null
}

const addParticipant = (room, user, socketId) => {
  const takenColours = new Set(
    [...room.participants.values()].map((participant) => participant.color),
  )
  const participant = newParticipant({
    user,
    color: generateUniqueColour(takenColours),
    socketId,
  })
  room.participants.set(participant.id, participant)
  return participant
}

// At the room limit, the room that has been empty longest makes way, so
// abandoned rooms can't block new ones for the whole grace period.
const evictLongestEmptyRoom = (state) => {
  let oldest
  for (const room of state.rooms.values()) {
    if (room.emptySince === null) continue
    if (!oldest || room.emptySince < oldest.emptySince) oldest = room
  }
  if (!oldest) return false

  stopTimerInterval(state, oldest.id)
  state.rooms.delete(oldest.id)
  return true
}

// Only connected people count towards the room limit. Seats kept for people
// who might come back are capped too, dropping the earliest-joined absentee.
const makeRoomForNewcomer = (room) => {
  const participants = [...room.participants.values()]
  if (participants.filter(isConnected).length >= MAX_PARTICIPANTS) return false

  if (participants.length >= MAX_STORED_PARTICIPANTS) {
    const absentee = participants.find(
      (participant) => !isConnected(participant),
    )
    room.participants.delete(absentee.id)
  }
  return true
}

export const createRoom = (state, payload, socketId) => {
  const target = isPlainObject(payload?.room) ? payload.room : {}
  const roomName = readText(target.roomName, MAX_ROOM_NAME_LENGTH)
  if (roomName.error === 'too-long') return { error: ERRORS.roomNameTooLong }
  const user = readUser(payload?.user)
  if (roomName.error) return { error: ERRORS.required }
  if (user.error) return { error: user.error }

  if (findRoomByName(state, roomName.value)) {
    return { error: ERRORS.nameTaken(roomName.value) }
  }
  if (state.rooms.size >= MAX_ROOMS && !evictLongestEmptyRoom(state)) {
    return { error: ERRORS.serverFull }
  }

  let id = newRoomId()
  while (state.rooms.has(id)) id = newRoomId()

  const room = newRoom({
    id,
    name: roomName.value,
    locked: target.locked === true,
  })
  state.rooms.set(id, room)
  const participant = addParticipant(room, user.value, socketId)
  room.hostId = participant.id

  return { room, participant }
}

// Locked rooms can only be joined by room ID, which only comes from the invite
// link. Any client-sent "fromLink" flag is ignored.
const findTargetRoom = (state, target) => {
  if (isId(target.roomId)) {
    const room = state.rooms.get(target.roomId)
    return room ? { room } : { error: ERRORS.notFound }
  }

  const room = findRoomByName(state, target.roomName)
  if (!room) return { error: ERRORS.notFound }
  if (room.locked) return { error: ERRORS.inviteOnly }
  return { room }
}

export const joinRoom = (state, payload, socketId) => {
  const target = isPlainObject(payload?.room) ? payload.room : {}
  const { room, error } = findTargetRoom(state, target)
  if (error) return { error }

  const current = participantForSocket(room, socketId)
  let participant = participantForToken(room, payload.sessionToken) ?? current
  if (current && current !== participant) current.socketId = null

  if (!participant) {
    const user = readUser(payload.user)
    if (user.error) return { error: user.error }
    if (!makeRoomForNewcomer(room)) return { error: ERRORS.roomFull }
    participant = addParticipant(room, user.value, socketId)
  }

  participant.socketId = socketId
  room.emptySince = null
  ensureHost(room)

  return { room, participant }
}

// Marks the socket's participants as disconnected. Rooms that become empty
// start their grace period and pause their timer. Returns the affected rooms.
export const leaveRooms = (state, socketId, now) => {
  const affected = []
  for (const room of state.rooms.values()) {
    const participant = participantForSocket(room, socketId)
    if (!participant) continue

    participant.socketId = null
    ensureHost(room)
    if (!hasConnectedParticipants(room)) {
      room.emptySince = now
      room.timer.running = false
    }
    affected.push(room)
  }
  return affected
}

// Resolves the room and the sender's participant, or null when the sender is
// not a connected member of that room.
export const memberOf = (state, roomId, socketId) => {
  if (!isId(roomId)) return null
  const room = state.rooms.get(roomId)
  const participant = participantForSocket(room, socketId)
  return participant ? { room, participant } : null
}

export const castVote = (participant, vote) => {
  if (!isValidVote(vote)) return false
  participant.vote = vote
  return true
}

export const setVotesRevealed = (room, visibility) => {
  if (typeof visibility !== 'boolean') return false
  room.revealed = visibility
  return true
}

export const clearVotes = (room) => {
  for (const participant of room.participants.values()) {
    participant.vote = null
  }
  room.revealed = false
  return true
}

// The view of a room for one viewer. Participant IDs and session tokens never
// leave the server; players are keyed by socket ID, which the client already
// knows. Until the round is revealed, the viewer only sees their own vote and
// that other people have voted.
export const roomView = (room, baseUrl, viewerSocketId) => {
  const players = {}
  for (const participant of room.participants.values()) {
    if (!participant.socketId) continue
    const hidden =
      !room.revealed &&
      participant.vote !== null &&
      participant.socketId !== viewerSocketId
    players[participant.socketId] = {
      user: participant.user,
      vote: hidden ? HIDDEN_VOTE : participant.vote,
      color: participant.color,
    }
  }

  return {
    players,
    shareUrl: `${baseUrl}/room/${room.id}`,
    roomName: room.name,
    hostId: room.participants.get(room.hostId)?.socketId ?? null,
    revealed: room.revealed,
  }
}
