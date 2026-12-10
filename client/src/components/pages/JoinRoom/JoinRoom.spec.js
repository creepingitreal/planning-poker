import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import socket from '../../../js/socket.js'
import { createTestRouter, receiveSocketEvent } from '../../../test/helpers.js'
import {
  clearCurrentRoom,
  currentRoom,
  roomPlayers,
  setCurrentRoom,
  wheelManualNames,
} from '../../../js/roomNav.js'
import Layout from '../../templates/Layout/Layout.vue'
import JoinRoom from './JoinRoom.vue'
import { currentMessage } from '../../../js/messages.js'

vi.mock('../../../js/generators.js', () => ({
  randomNameGenerator: () => 'Generated Sprint',
}))

const mountJoin = async (invite) => {
  const router = await createTestRouter('/', invite)
  const wrapper = mount(JoinRoom, { global: { plugins: [router] } })
  return { wrapper, router }
}

describe('JoinRoom', () => {
  it('keeps the users live on the dashboard immediately after creating a room', async () => {
    const router = await createTestRouter('/')
    const app = mount(Layout, {
      global: { plugins: [router], stubs: { RouterView: true } },
    })
    const join = mount(JoinRoom, { global: { plugins: [router] } })
    await join.get('[placeholder="Username *"]').setValue('Alex')
    await join.get('.accent').trigger('click')
    await receiveSocketEvent('roomJoined', {
      roomId: 'generated-room',
      roomName: 'Team',
    })
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/dashboard')
    join.unmount()

    await receiveSocketEvent('updateRoom', {
      players: { alex: { user: 'Alex', color: '#123456' } },
    })
    await app.get('.logo').trigger('click')
    expect(app.get('.users-list').text()).toContain('Alex')

    wheelManualNames.value = ['Guest']
    setCurrentRoom('generated-room', 'Renamed Team')
    expect(roomPlayers.value.alex.user).toBe('Alex')
    expect(wheelManualNames.value).toEqual(['Guest'])
    setCurrentRoom('other-room', 'Other Team')
    expect(roomPlayers.value).toEqual({})
    expect(wheelManualNames.value).toEqual([])

    roomPlayers.value = { sam: { user: 'Sam' } }
    wheelManualNames.value = ['Guest']
    clearCurrentRoom()
    expect(roomPlayers.value).toEqual({})
    expect(wheelManualNames.value).toEqual([])
  })

  it.each(['.button-section > button', '.accent'])(
    'requires a username for %s',
    async (selector) => {
      const { wrapper } = await mountJoin()

      await wrapper.get(selector).trigger('click')

      expect(currentMessage.value).toMatchObject({
        message: 'Please enter your name',
        variant: 'warning',
      })
      expect(socket.emit).not.toHaveBeenCalled()
    },
  )

  it('requires a room name when joining without an invite link', async () => {
    const { wrapper } = await mountJoin()
    await wrapper.get('[placeholder="Username *"]').setValue('Alex')

    await wrapper.get('.button-section > button').trigger('click')

    expect(currentMessage.value).toMatchObject({
      message: 'Please enter a session name',
      variant: 'warning',
    })
    expect(socket.emit).not.toHaveBeenCalled()
  })

  it('joins a named room without sending any client identity', async () => {
    const { wrapper } = await mountJoin()
    await wrapper.get('[placeholder="Username *"]').setValue('Alex')
    await wrapper.get('[placeholder="Sprint Name"]').setValue('Team Sprint')

    await wrapper.get('.button-section > button').trigger('click')

    expect(socket.emit).toHaveBeenCalledWith('joinRoom', {
      room: { roomId: '', roomName: 'Team Sprint' },
      user: 'Alex',
    })
  })

  it('resolves invite room names and allows joining with enter', async () => {
    const { wrapper } = await mountJoin({
      inviteRoomId: 'room-one',
      inviteTool: 'retro',
    })

    expect(socket.emit).toHaveBeenCalledWith('getRoomName', 'room-one')
    await receiveSocketEvent('roomNameResolved', { roomName: 'Team Sprint' })
    expect(wrapper.get('h1').text()).toBe('Team Sprint')
    expect(wrapper.find('[placeholder="Sprint Name"]').exists()).toBe(false)
    await wrapper.get('[placeholder="Username *"]').setValue('Alex')
    await wrapper
      .get('[placeholder="Username *"]')
      .trigger('keyup', { key: 'Enter' })

    expect(socket.emit).toHaveBeenLastCalledWith('joinRoom', {
      room: { roomId: 'room-one', roomName: '' },
      user: 'Alex',
    })
  })

  it.each(['[placeholder="Sprint Name"]', '[placeholder="Username *"]'])(
    'creates a room when pressing enter in %s without an invite link',
    async (selector) => {
      const { wrapper } = await mountJoin()
      await wrapper.get('[placeholder="Username *"]').setValue('Alex')
      await wrapper.get('[placeholder="Sprint Name"]').setValue('Team Sprint')

      await wrapper.get(selector).trigger('keyup', { key: 'Enter' })

      expect(socket.emit).toHaveBeenLastCalledWith('createRoom', {
        room: { roomName: 'Team Sprint', locked: false },
        user: 'Alex',
      })
    },
  )

  it.each([
    ['', 'Generated Sprint'],
    ['Team Sprint', 'Team Sprint'],
  ])(
    'creates an invite-only room with name %j',
    async (inputName, expectedName) => {
      const { wrapper, router } = await mountJoin()
      await wrapper.get('[placeholder="Username *"]').setValue('Alex')
      await wrapper.get('[placeholder="Sprint Name"]').setValue(inputName)
      await wrapper.get('#invite-only').setValue(true)
      expect(wrapper.find('.confirmation-text').exists()).toBe(true)

      await wrapper.get('.accent').trigger('click')

      expect(socket.emit).toHaveBeenCalledWith('createRoom', {
        room: { roomName: expectedName, locked: true },
        user: 'Alex',
      })
      expect(wrapper.get('#invite-only').element.checked).toBe(false)
      await receiveSocketEvent('roomJoined', {
        roomId: 'generated-room',
        roomName: expectedName,
      })
      await flushPromises()
      expect(router.currentRoute.value.path).toBe('/dashboard')
      expect(router.currentRoute.value.query).toEqual({})
    },
  )

  it('takes invited users straight to the shared tool', async () => {
    const { wrapper, router } = await mountJoin({
      inviteRoomId: 'room-one',
      inviteTool: 'wheel',
    })
    await wrapper.get('[placeholder="Username *"]').setValue('Alex')
    await wrapper.get('.button-section > button').trigger('click')

    await receiveSocketEvent('roomJoined', {
      roomId: 'room-one',
      roomName: 'Team',
    })
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/room/room-one?tool=wheel')
  })

  it('saves a joined session and shows the dashboard when no tool is shared', async () => {
    const { wrapper, router } = await mountJoin({ inviteRoomId: 'room-one' })
    await wrapper.get('[placeholder="Username *"]').setValue('Alex')
    await wrapper.get('.button-section > button').trigger('click')

    await receiveSocketEvent('roomJoined', {
      roomId: 'room-one',
      roomName: 'Team',
      sessionToken: 'server-token',
    })
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/dashboard')
    expect(currentRoom.value).toEqual({ roomId: 'room-one', roomName: 'Team' })
    expect(JSON.parse(localStorage.getItem('poker_session_room-one'))).toEqual({
      room: { roomId: 'room-one', roomName: 'Team' },
      name: 'Alex',
      sessionToken: 'server-token',
      savedAt: expect.any(Number),
    })
  })

  it('brands the join screen with the welcome message', async () => {
    const { wrapper } = await mountJoin()

    expect(wrapper.get('.join-welcome').text()).toBe('Welcome to the Scrumble')
    expect(wrapper.get('h1').text()).toBe('Join or start a session')
  })

  it('associates labels with the session and participant name inputs', async () => {
    const { wrapper } = await mountJoin()

    expect(wrapper.get('label[for="session-name"]').text()).toBe('Session name')
    expect(wrapper.get('#session-name').attributes('placeholder')).toBe(
      'Sprint Name',
    )
    expect(wrapper.get('label[for="participant-name"]').text()).toBe(
      'Your name *',
    )
    expect(wrapper.get('#participant-name').attributes('placeholder')).toBe(
      'Username *',
    )
  })

  it('drops a missing invite and stays on the root route', async () => {
    const { wrapper, router } = await mountJoin({ inviteRoomId: 'room-one' })

    await receiveSocketEvent('roomError', { message: 'Session not found.' })
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/')
    expect(wrapper.get('h1').text()).toBe('Join or start a session')
    expect(wrapper.find('[placeholder="Sprint Name"]').exists()).toBe(true)
  })

  it('shows room errors and removes registered listeners on unmount', async () => {
    const { wrapper } = await mountJoin()
    const listeners = [...socket.on.mock.calls]

    await receiveSocketEvent('roomError', { message: 'Session not found.' })
    expect(currentMessage.value).toMatchObject({
      message: 'Session not found.',
      variant: 'error',
    })
    wrapper.unmount()

    for (const [event, handler] of listeners) {
      expect(socket.off).toHaveBeenCalledWith(event, handler)
    }
  })
})
