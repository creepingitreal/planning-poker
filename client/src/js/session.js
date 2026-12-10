// Remembers which rooms this browser has joined so a refresh or invite link can
// rejoin with the server-issued session token. Matches the server's 24-hour
// grace period for empty rooms.
export const SESSION_TTL = 24 * 60 * 60 * 1000

const sessionKey = (roomId) => `poker_session_${roomId}`

export const saveSession = (room, name, sessionToken) => {
  localStorage.setItem(
    sessionKey(room.roomId),
    JSON.stringify({ room, name, sessionToken, savedAt: Date.now() }),
  )
}

export const removeSession = (roomId) => {
  localStorage.removeItem(sessionKey(roomId))
}

// Returns the saved session, or null when there is none, it has expired or it
// can't be read. Expired and unreadable sessions are removed.
export const loadSession = (roomId) => {
  const saved = localStorage.getItem(sessionKey(roomId))
  if (!saved) return null

  try {
    const session = JSON.parse(saved)
    if (Date.now() - session.savedAt < SESSION_TTL) return session
  } catch {
    // Fall through and discard the unreadable entry.
  }

  removeSession(roomId)
  return null
}
