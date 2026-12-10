// Retro board and timer defaults, shared so the client renders the same empty
// board and timer the server creates.
export const DEFAULT_TIMER_DURATION = 5 * 60 // seconds
export const MAX_TIMER_DURATION = 99 * 60 + 59 // 99:59, in seconds
export const MAX_RETRO_COLUMNS = 10

// Functions rather than constants so every board gets its own mutable copy.
export const defaultRetroColumns = () => [
  { id: 'went-well', title: 'Went Well' },
  { id: 'to-improve', title: 'To Improve' },
  { id: 'action-items', title: 'Action Items' },
]

export const newRetroTimer = () => ({
  duration: DEFAULT_TIMER_DURATION,
  remaining: DEFAULT_TIMER_DURATION,
  running: false,
})
