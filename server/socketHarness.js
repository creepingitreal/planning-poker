// Helpers for Socket.IO integration tests: a real server on an ephemeral port
// and real clients, so tests exercise the actual event contract.
import { once } from 'node:events'
import { io as connectClient } from 'socket.io-client'
import { createApp } from './app.js'

export const startServer = async (options) => {
  const context = createApp(options)
  context.server.listen(0)
  await once(context.server, 'listening')
  const url = `http://localhost:${context.server.address().port}`
  const clients = []

  const connect = async () => {
    const client = connectClient(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    })
    clients.push(client)
    await once(client, 'connect')
    return client
  }

  const close = async () => {
    clients.forEach((client) => client.disconnect())
    await context.close?.()
    await new Promise((resolve) => context.io.close(resolve))
  }

  return { ...context, url, connect, close }
}

export const nextEvent = (socket, event, timeoutMs = 1000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler)
      reject(new Error(`Timed out waiting for "${event}"`))
    }, timeoutMs)
    const handler = (payload) => {
      clearTimeout(timer)
      resolve(payload)
    }
    socket.once(event, handler)
  })

// Resolves once no `event` arrives for `quietMs`, returning the last payload.
export const settledEvent = (socket, event, quietMs = 100) =>
  new Promise((resolve) => {
    let latest
    let timer = setTimeout(done, quietMs)
    function done() {
      socket.off(event, handler)
      resolve(latest)
    }
    function handler(payload) {
      latest = payload
      clearTimeout(timer)
      timer = setTimeout(done, quietMs)
    }
    socket.on(event, handler)
  })

export const createRoom = async (
  client,
  { roomName = 'Sprint 1', user = 'Alex', locked = false } = {},
) => {
  const joined = nextEvent(client, 'roomJoined')
  client.emit('createRoom', { room: { roomName, locked }, user })
  return joined
}

export const joinRoom = (client, payload) =>
  new Promise((resolve) => {
    const settle = (result) => {
      client.off('roomJoined', onJoined)
      client.off('roomError', onError)
      resolve(result)
    }
    const onJoined = (joined) => settle({ joined })
    const onError = (error) => settle({ error })
    client.on('roomJoined', onJoined)
    client.on('roomError', onError)
    client.emit('joinRoom', payload)
  })

// Polls until `condition` is true, for server-side effects with no event.
export const waitFor = async (condition, timeoutMs = 1000) => {
  const deadline = Date.now() + timeoutMs
  while (!condition()) {
    if (Date.now() > deadline)
      throw new Error('Timed out waiting for condition')
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
