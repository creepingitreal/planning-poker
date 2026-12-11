import { afterEach, beforeEach, vi } from 'vitest'
import { config, enableAutoUnmount } from '@vue/test-utils'
import { currentMessage, dismissMessage } from '../js/messages.js'
import {
  activeTool,
  clearCurrentRoom,
  roomPlayers,
  wheelManualNames,
} from '../js/roomNav.js'

vi.mock('../js/socket.js', () => ({
  default: {
    id: 'test-socket',
    emit: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    io: { on: vi.fn(), off: vi.fn() },
  },
}))

vi.mock('../components/atoms/Icon/Icon.vue', () => ({
  default: {
    name: 'Icon',
    props: ['icon'],
    template: '<span :data-icon="icon" />',
  },
}))

enableAutoUnmount(afterEach)
config.global.stubs.Icon = true

HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

beforeEach(() => {
  while (currentMessage.value) dismissMessage()
  localStorage.clear()
  sessionStorage.clear()
  activeTool.value = 'poker'
  clearCurrentRoom()
  roomPlayers.value = {}
  wheelManualNames.value = []
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
