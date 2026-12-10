import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import socket from '../../../js/socket.js'
import { HIDDEN_VOTE } from '../../../../../shared/voteDeck.mjs'
import Poker from './Poker.vue'

const mountPoker = (players = {}, props = {}) =>
  mount(Poker, {
    props: { players, room: { roomId: 'room-one' }, ...props },
  })

describe('Poker', () => {
  it('renders all voting options and disables reveal without votes', () => {
    const wrapper = mountPoker()

    expect(
      wrapper.findAll('.vote-option').map((button) => button.text()),
    ).toEqual(['1', '2', '3', '5', '8', '13', '21', '34', '55', '89', '?', ''])
    expect(
      wrapper
        .findAll('.vote-option')
        .at(-1)
        .find('[name="coffee-icon"]')
        .exists(),
    ).toBe(true)
    expect(wrapper.get('.reveal-btn').element.disabled).toBe(true)
  })

  it('sends a coffee break vote', async () => {
    const wrapper = mountPoker()
    const option = wrapper.findAll('.vote-option').at(-1)

    await option.trigger('click')

    expect(socket.emit).toHaveBeenLastCalledWith('castVote', {
      roomId: 'room-one',
      vote: 'coffee',
    })
    expect(option.classes()).toContain('selected')
  })

  it('colours the vote options with the current player colour', () => {
    const wrapper = mountPoker({
      'test-socket': { user: 'Alex', vote: null, color: '#123456' },
      other: { user: 'Sam', vote: null, color: '#abcdef' },
    })

    expect(
      wrapper
        .findAll('.vote-option')
        .map((option) => option.element.style.getPropertyValue('--vote-bg')),
    ).toEqual(Array(12).fill('#123456'))
  })

  it('colours each vote with its own seat colour, even when names match', () => {
    const wrapper = mountPoker({
      'test-socket': { user: 'Alex', vote: 3, color: '#123456' },
      other: { user: 'Alex', vote: 5, color: '#abcdef' },
    })

    expect(
      wrapper
        .findAll('.players-container .vote')
        .map((vote) => vote.element.style.backgroundColor),
    ).toEqual(['rgb(18, 52, 86)', 'rgb(171, 205, 239)'])
    expect(
      wrapper.get('.vote-option').element.style.getPropertyValue('--vote-bg'),
    ).toBe('#123456')
  })

  it('keeps the default option colour before the player joins', () => {
    const wrapper = mountPoker()

    expect(
      wrapper.get('.vote-option').element.style.getPropertyValue('--vote-bg'),
    ).toBe('')
  })

  it('sends the selected vote and highlights its button', async () => {
    const wrapper = mountPoker()
    const option = wrapper
      .findAll('.vote-option')
      .find((button) => button.text() === '8')

    await option.trigger('click')

    expect(socket.emit).toHaveBeenLastCalledWith('castVote', {
      roomId: 'room-one',
      vote: 8,
    })
    expect(option.classes()).toContain('selected')
  })

  it('shows a face-down card for a hidden vote and allows reveal', () => {
    const wrapper = mountPoker({
      'test-socket': { user: 'Alex', vote: null, color: '#123456' },
      sam: { user: 'Sam', vote: HIDDEN_VOTE, color: '#abcdef' },
    })

    const cards = wrapper.findAll('.players-container .vote')
    expect(cards).toHaveLength(1)
    expect(cards[0].text()).toBe('')
    expect(cards[0].classes()).not.toContain('visible')
    expect(wrapper.get('.reveal-btn').element.disabled).toBe(false)
  })

  it('reveals votes only when the server says the round is revealed', async () => {
    const wrapper = mountPoker({
      alex: { user: 'Alex', vote: 3, color: '#123456' },
    })

    expect(wrapper.get('.vote').text()).toBe('')
    expect(wrapper.get('.reveal-btn').element.disabled).toBe(false)
    await wrapper.get('.reveal-btn').trigger('click')
    expect(socket.emit).toHaveBeenLastCalledWith('revealVotes', {
      roomId: 'room-one',
      visibility: true,
    })
    expect(wrapper.get('.vote').text()).toBe('')

    await wrapper.setProps({ revealed: true })
    expect(wrapper.get('.vote').text()).toBe('3')
    expect(wrapper.get('.reveal-btn').text()).toBe('Hide Votes')
  })

  it('shows a revealed round straight away to late joiners', () => {
    const wrapper = mountPoker(
      { alex: { user: 'Alex', vote: 5, color: '#123456' } },
      { revealed: true },
    )

    expect(wrapper.get('.vote').text()).toBe('5')
  })

  it('asks for confirmation before clearing votes', async () => {
    const wrapper = mountPoker()
    const dialog = document.querySelector('dialog')
    expect(dialog.open).toBe(false)

    await wrapper.get('.button-section .accent').trigger('click')
    expect(dialog.open).toBe(true)
    expect(dialog.querySelector('h2').textContent).toBe('Clear votes?')
    expect(socket.emit).not.toHaveBeenCalled()

    dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
    await wrapper.vm.$nextTick()
    expect(dialog.open).toBe(false)
    expect(socket.emit).not.toHaveBeenCalled()

    await wrapper.get('.button-section .accent').trigger('click')
    dialog.querySelector('.message-modal-confirm').click()
    await wrapper.vm.$nextTick()
    expect(dialog.open).toBe(false)
    expect(socket.emit).toHaveBeenCalledExactlyOnceWith('clearVotes', {
      roomId: 'room-one',
    })
  })

  it("restores the player's own vote from the server after a refresh", () => {
    const wrapper = mountPoker({
      'test-socket': { user: 'Alex', vote: 13, color: '#123456' },
    })

    expect(wrapper.get('.vote-option.selected').text()).toBe('13')
  })

  it('clears the local selection when the server resets votes', async () => {
    const wrapper = mountPoker({
      'test-socket': { user: 'Alex', vote: 8, color: '#123456' },
    })
    expect(wrapper.find('.vote-option.selected').exists()).toBe(true)

    await wrapper.setProps({
      players: {
        'test-socket': { user: 'Alex', vote: null, color: '#123456' },
      },
    })

    expect(wrapper.find('.vote-option.selected').exists()).toBe(false)
  })
})
