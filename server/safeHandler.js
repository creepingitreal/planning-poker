import { isPlainObject } from './limits.js'

// Registers a socket listener that can never crash the process: non-object
// payloads become {}, and any error is logged instead of thrown.
export const onSafe = (socket, event, handler) => {
  socket.on(event, (payload) => {
    try {
      handler(isPlainObject(payload) ? payload : {}, payload)
    } catch (error) {
      console.error(`Error handling "${event}":`, error)
    }
  })
}
