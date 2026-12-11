import express from 'express'
import http from 'node:http'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Server } from 'socket.io'
import cors from 'cors'

import { broadcastRoom, registerPokerHandlers } from './poker.js'
import { registerRetroHandlers, sendBoard, sendTimer } from './retro.js'
import { leaveRooms, memberOf } from './rooms.js'
import {
  ROOM_GRACE_MS,
  createState,
  stopTimerInterval,
  sweepEmptyRooms,
} from './state.js'

export const createApp = ({
  state = createState(),
  graceMs = ROOM_GRACE_MS,
  sweepIntervalMs = 60 * 60 * 1000,
  now = Date.now,
  timerTickMs = 1000,
  baseUrl = process.env.PUBLIC_BASE_URL ?? 'http://localhost:5173',
  clientDist = fileURLToPath(new URL('../client/dist/', import.meta.url)),
} = {}) => {
  const app = express()

  app.use(
    cors({
      origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
    }),
  )

  app.get('/health', (req, res) => {
    res.sendStatus(200)
  })

  // The combined image (root Dockerfile, e.g. Render) bundles the built client;
  // the standalone backend image (AWS) does not, so serve it only when present.

  if (existsSync(join(clientDist, 'index.html'))) {
    const noCache = 'no-cache, no-store, must-revalidate'
    app.use(
      '/assets',
      express.static(join(clientDist, 'assets'), {
        fallthrough: false,
        immutable: true,
        maxAge: '1y',
      }),
    )
    app.use(
      express.static(clientDist, {
        setHeaders(res, path) {
          if (path.endsWith('index.html'))
            res.setHeader('Cache-Control', noCache)
        },
      }),
    )
    app.get('/{*path}', (req, res) => {
      res.setHeader('Cache-Control', noCache)
      res.sendFile(join(clientDist, 'index.html'))
    })
  } else {
    app.get('/', (req, res) => {
      res.status(200).send('Tools Platform backend is running')
    })
  }

  const server = http.createServer(app)

  const io = new Server(server, {
    cors: {
      origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
      methods: ['GET', 'POST'],
    },
  })

  io.on('connection', (socket) => {
    // Every room supports both tools, so a joiner also gets the retro board
    // and timer snapshot.
    const onRoomJoined = (room) => {
      const { participant } = memberOf(state, room.id, socket.id)
      sendBoard(io, room, participant)
      sendTimer(socket, room)
    }

    registerPokerHandlers(io, socket, { state, baseUrl, onRoomJoined })
    registerRetroHandlers(io, socket, { state, timerTickMs })

    socket.on('disconnect', () => {
      for (const room of leaveRooms(state, socket.id, now())) {
        broadcastRoom(io, room, baseUrl)
        if (room.emptySince !== null) stopTimerInterval(state, room.id)
      }
    })

    socket.on('error', (error) => {
      console.error('Socket error:', error)
    })
  })

  const sweep = setInterval(
    () => sweepEmptyRooms(state, now(), graceMs),
    sweepIntervalMs,
  )
  sweep.unref()

  const close = () => {
    clearInterval(sweep)
    for (const roomId of state.timerIntervals.keys()) {
      stopTimerInterval(state, roomId)
    }
  }

  return { app, server, io, state, close }
}
