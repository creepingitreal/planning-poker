// Input limits for everything a client can send. Socket payloads are untrusted,
// so text is type-checked, trimmed and bounded before it reaches state.

export const MAX_USER_NAME_LENGTH = 40
export const MAX_ROOM_NAME_LENGTH = 60
export const MAX_CARD_TEXT_LENGTH = 500
export const MAX_COLUMN_TITLE_LENGTH = 40
export { MAX_RETRO_COLUMNS as MAX_COLUMNS } from '../shared/retroDefaults.mjs'
export const MAX_CARDS = 300
export const MAX_PARTICIPANTS = 50 // connected at once
export const MAX_STORED_PARTICIPANTS = 200 // including people who have left
export const MAX_ROOMS = 1000

// Returns { value } for a usable string, or { error: 'missing' | 'too-long' }.
export const readText = (value, maxLength) => {
  if (typeof value !== 'string') return { error: 'missing' }
  const trimmed = value.trim()
  if (!trimmed) return { error: 'missing' }
  if (trimmed.length > maxLength) return { error: 'too-long' }
  return { value: trimmed }
}

export const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

export const isId = (value) =>
  typeof value === 'string' && value.length > 0 && value.length <= 100
