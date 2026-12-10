import { flushPromises, shallowMount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import socket from '../../../js/socket.js'
import { createTestRouter, receiveSocketEvent } from '../../../test/helpers.js'
import {
  activeTool,
  currentRoom,
  roomPlayers,
  wheelManualNames,
} from '../../../js/roomNav.js'
import Poker from '../../organisms/Poker/Poker.vue'
import RetroBoard from '../../organisms/RetroBoard/RetroBoard.vue'
import Layout from '../../templates/Layout/Layout.vue'
import Room from './Room.vue'
import { currentMessage } from '../../../js/messages.js'

const createSession = (overrides = {}) => ({
  room: { roomId: 'room-one', roomName: 'Team' },
  name: 'Alex',
  sessionToken: 'saved-token',
  savedAt: Date.now(),
  ...overrides,
})

const mountRoom = async ({
  path = '/room/room-one?tool=retro',
  session = createSession(),
} = {}) => {
  if (session)
    localStorage.setItem('poker_session_room-one', JSON.stringify(session))
  const router = await createTestRouter(path)
  shallowMount(Layout, { global: { plugins: [router] } })
  const wrapper = shallowMount(Room, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

describe('Room', () => {
  it('rejoins a saved session with its private session token', async () => {
    const { wrapper } = await mountRoom()

    expect(socket.emit).toHaveBeenCalledWith('joinRoom', {
      room: { roomId: 'room-one', roomName: 'Team' },
      user: 'Alex',
      sessionToken: 'saved-token',
    })
    expect(wrapper.find('.room').exists()).toBe(false)
  })

  it('joins as a new participant when an older session has no token', async () => {
    await mountRoom({ session: createSession({ sessionToken: undefined }) })

    expect(socket.emit).toHaveBeenCalledWith('joinRoom', {
      room: { roomId: 'room-one', roomName: 'Team' },
      user: 'Alex',
      sessionToken: undefined,
    })
  })

  it.each(['missing', 'expired', 'unreadable'])(
    'returns to join when the session is %s',
    async (kind) => {
      const session =
        kind === 'expired'
          ? createSession({ savedAt: Date.now() - 24 * 60 * 60 * 1000 - 1 })
          : null
      if (kind === 'unreadable')
        localStorage.setItem('poker_session_room-one', '{not json')
      const { router } = await mountRoom({ session })

      expect(router.currentRoute.value.fullPath).toBe('/')
      expect(router.options.history.state).toMatchObject({
        inviteRoomId: 'room-one',
        inviteTool: 'retro',
      })
      expect(localStorage.getItem('poker_session_room-one')).toBeNull()
      expect(socket.emit).not.toHaveBeenCalled()
    },
  )

  it('activates the requested tool only after join confirmation', async () => {
    const { wrapper } = await mountRoom()

    await receiveSocketEvent('roomJoined', {
      roomId: 'room-one',
      roomName: 'Team',
      sessionToken: 'server-token',
    })

    expect(wrapper.find('.room.retro').exists()).toBe(true)
    expect(activeTool.value).toBe('retro')
    expect(currentRoom.value).toEqual({ roomId: 'room-one', roomName: 'Team' })
    expect(wrapper.getComponent(RetroBoard).isVisible()).toBe(true)
    expect(JSON.parse(localStorage.getItem('poker_session_room-one'))).toEqual({
      room: { roomId: 'room-one', roomName: 'Team' },
      name: 'Alex',
      sessionToken: 'server-token',
      savedAt: expect.any(Number),
    })
  })

  it('passes the server poker reveal state to the poker tool', async () => {
    const { wrapper } = await mountRoom({ path: '/room/room-one?tool=poker' })
    await receiveSocketEvent('roomJoined', {
      roomId: 'room-one',
      roomName: 'Team',
    })
    const poker = wrapper.getComponent(Poker)
    expect(poker.props('revealed')).toBe(false)

    await receiveSocketEvent('updateRoom', { players: {}, revealed: true })
    expect(poker.props('revealed')).toBe(true)

    await receiveSocketEvent('updateRoom', { players: {} })
    expect(poker.props('revealed')).toBe(true)

    await receiveSocketEvent('updateRoom', { players: {}, revealed: false })
    expect(poker.props('revealed')).toBe(false)
  })

  it('keeps the url in sync with the selected tool', async () => {
    const { router } = await mountRoom()
    await receiveSocketEvent('roomJoined', {
      roomId: 'room-one',
      roomName: 'Team',
    })

    activeTool.value = 'poker'
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/room/room-one?tool=poker')

    await router.replace('/room/room-one?tool=wheel')
    await flushPromises()
    expect(activeTool.value).toBe('wheel')
  })

  it('adds the restored tool to the url when none is requested', async () => {
    localStorage.setItem('poker_active_tool_room-one', 'retro')
    const { router } = await mountRoom({ path: '/room/room-one' })
    await receiveSocketEvent('roomJoined', {
      roomId: 'room-one',
      roomName: 'Team',
    })
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/room/room-one?tool=retro')
  })

  it('passes server participant, board, and timer updates to the retro tool', async () => {
    const { wrapper } = await mountRoom()
    await receiveSocketEvent('roomJoined', {
      roomId: 'room-one',
      roomName: 'Team',
    })
    const players = {
      'test-socket': { user: 'Alex', color: '#123456', vote: null },
    }
    const board = {
      columns: [{ id: 'well', title: 'Well' }],
      cards: [{ id: 'card-one', text: 'Saved card' }],
      revealed: true,
    }
    const timer = { duration: 300, remaining: 90, running: true }

    await receiveSocketEvent('updateRoom', {
      players,
      roomName: 'Renamed Team',
      hostId: 'test-socket',
    })
    await receiveSocketEvent('updateBoard', { board })
    await receiveSocketEvent('updateTimer', { timer })

    const retro = wrapper.getComponent(RetroBoard)
    expect(retro.props('players')).toEqual(players)
    expect(retro.props('room').roomName).toBe('Renamed Team')
    expect(retro.props('board')).toEqual(board)
    expect(retro.props('timer')).toEqual(timer)

    await receiveSocketEvent('updateBoard', { board: null })
    expect(retro.props('board').cards).toEqual([])
    expect(retro.props('board').columns).toHaveLength(3)
  })

  it('forwards retro timer events with the current room ID', async () => {
    const { wrapper } = await mountRoom()
    await receiveSocketEvent('roomJoined', {
      roomId: 'room-one',
      roomName: 'Team',
    })
    const retro = wrapper.getComponent(RetroBoard)

    for (const [event, command] of [
      ['start-timer', 'startTimer'],
      ['pause-timer', 'pauseTimer'],
      ['reset-timer', 'resetTimer'],
    ]) {
      retro.vm.$emit(event)
      expect(socket.emit).toHaveBeenLastCalledWith(command, {
        roomId: 'room-one',
      })
    }

    retro.vm.$emit('set-timer', 600)
    expect(socket.emit).toHaveBeenLastCalledWith('resetTimer', {
      roomId: 'room-one',
      duration: 600,
    })
  })

  it('clears a rejected session and preserves the tool when redirecting to join', async () => {
    const { router } = await mountRoom()

    await receiveSocketEvent('roomError', { message: 'Session not found.' })
    await flushPromises()

    expect(currentMessage.value).toMatchObject({
      message: 'Session not found.',
      variant: 'error',
    })
    expect(localStorage.getItem('poker_session_room-one')).toBeNull()
    expect(router.currentRoute.value.fullPath).toBe('/')
    expect(router.options.history.state).toMatchObject({
      inviteRoomId: 'room-one',
      inviteTool: 'retro',
    })
  })

  it('does not discard an active session for subsequent room errors', async () => {
    const { router } = await mountRoom()
    await receiveSocketEvent('roomJoined', {
      roomId: 'room-one',
      roomName: 'Team',
    })

    await receiveSocketEvent('roomError', { message: 'Action failed.' })

    expect(currentMessage.value).toMatchObject({
      message: 'Action failed.',
      variant: 'error',
    })
    expect(localStorage.getItem('poker_session_room-one')).not.toBeNull()
    expect(router.currentRoute.value.path).toBe('/room/room-one')
  })

  it('removes its listeners but preserves room participants on unmount', async () => {
    const { wrapper } = await mountRoom()
    const listeners = socket.on.mock.calls.slice(1)
    await receiveSocketEvent('roomJoined', {
      roomId: 'room-one',
      roomName: 'Team',
    })
    roomPlayers.value = { alex: { user: 'Alex' } }
    wheelManualNames.value = ['Guest']

    wrapper.unmount()

    for (const [event, handler] of listeners) {
      expect(socket.off).toHaveBeenCalledWith(event, handler)
    }
    expect(roomPlayers.value).toEqual({ alex: { user: 'Alex' } })
    expect(wheelManualNames.value).toEqual(['Guest'])
    expect(localStorage.getItem('poker_session_room-one')).not.toBeNull()
  })
})
