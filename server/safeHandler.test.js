import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mock, test } from 'node:test'
import { onSafe } from './safeHandler.js'

test('passes object payloads through and turns anything else into {}', () => {
  const socket = new EventEmitter()
  const handler = mock.fn()
  onSafe(socket, 'event', handler)

  socket.emit('event', { roomId: 'r' })
  socket.emit('event')
  socket.emit('event', 'room-id')
  socket.emit('event', ['a'])

  assert.deepEqual(
    handler.mock.calls.map((call) => call.arguments),
    [
      [{ roomId: 'r' }, { roomId: 'r' }],
      [{}, undefined],
      [{}, 'room-id'],
      [{}, ['a']],
    ],
  )
})

test('logs errors from a handler instead of throwing', (t) => {
  const socket = new EventEmitter()
  const error = t.mock.method(console, 'error', () => {})
  onSafe(socket, 'boom', () => {
    throw new Error('bad payload')
  })

  assert.doesNotThrow(() => socket.emit('boom', {}))
  assert.equal(error.mock.callCount(), 1)
  assert.match(error.mock.calls[0].arguments[0], /"boom"/)
})
