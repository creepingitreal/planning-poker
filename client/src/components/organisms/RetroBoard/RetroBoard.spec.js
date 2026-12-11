import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import socket from '../../../js/socket.js'
import RetroTimer from '../../molecules/RetroTimer/RetroTimer.vue'
import { MAX_RETRO_COLUMNS } from '../../../../../shared/retroDefaults.mjs'
import RetroBoard from './RetroBoard.vue'

const ownCard = {
  id: 'card-one',
  columnId: 'well',
  text: 'Good collaboration',
  isOwn: true,
  color: '#123456',
  likes: 2,
  myLikes: 0,
}
const otherCard = {
  id: 'card-two',
  columnId: 'well',
  text: 'Clear goals',
  isOwn: false,
  color: '#abcdef',
  likes: 3,
  myLikes: 1,
}
const mountBoard = (props = {}, options = {}) =>
  mount(RetroBoard, {
    ...options,
    props: {
      room: { roomId: 'room-one' },
      players: { 'test-socket': { color: '#123456' } },
      board: {
        columns: [
          { id: 'well', title: 'Went Well' },
          { id: 'improve', title: 'Improve' },
        ],
        cards: [ownCard],
        revealed: false,
      },
      ...props,
    },
  })

const revealedBoard = (cards) => ({
  columns: [{ id: 'well', title: 'Went Well' }],
  cards,
  revealed: true,
})
const firstRow = (wrapper) => wrapper.get('.cards-list .retro-card')
const clickRowTool = async (wrapper, label) => {
  await firstRow(wrapper).get(`[aria-label="${label}"]`).trigger('click')
}

describe('RetroBoard', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lists cards as rows per column with author tools and no likes while hidden', () => {
    const wrapper = mountBoard()
    const columns = wrapper.findAll('.retro-column')
    const row = firstRow(wrapper)

    expect(row.classes()).toContain('retro-card-row')
    expect(row.classes()).not.toContain('retro-card-expanded')
    expect(row.get('.card-text').text()).toBe('Good collaboration')
    expect(row.find('[aria-label="Expand card"]').exists()).toBe(false)
    expect(row.find('[aria-label="Edit card"]').exists()).toBe(true)
    expect(row.find('[aria-label="Delete card"]').exists()).toBe(true)
    expect(columns[1].find('.retro-card').exists()).toBe(false)
    expect(wrapper.find('.card-like-button').exists()).toBe(false)
    expect(wrapper.get('.reveal-btn').text()).toBe('Reveal Cards')
  })

  it('does not render or offer tools on other authors hidden cards', () => {
    const wrapper = mountBoard({
      board: {
        columns: [{ id: 'well', title: 'Went Well' }],
        cards: [
          { ...ownCard, text: 'Private text', hidden: true, isOwn: false },
        ],
        revealed: false,
      },
    })

    expect(wrapper.text()).not.toContain('Private text')
    expect(wrapper.find('.retro-card-placeholder').exists()).toBe(true)
    expect(wrapper.find('.card-actions').exists()).toBe(false)
  })

  it('keeps author tools once revealed, shows likes, and expands rows to fit their content', () => {
    const wrapper = mountBoard({ board: revealedBoard([ownCard, otherCard]) })
    const [ownRow, otherRow] = wrapper.findAll('.cards-list .retro-card')

    for (const row of [ownRow, otherRow]) {
      expect(row.classes()).toContain('retro-card-expanded')
      expect(row.find('.card-like-button').exists()).toBe(true)
    }
    expect(ownRow.find('[aria-label="Edit card"]').exists()).toBe(true)
    expect(ownRow.find('[aria-label="Delete card"]').exists()).toBe(true)
    expect(otherRow.find('.card-actions').exists()).toBe(false)
  })

  it('offers owner assignment only on revealed Action Items cards', async () => {
    const actionCard = {
      ...otherCard,
      id: 'action-card',
      columnId: 'action-items',
      text: 'Send follow-up',
    }
    const feedbackCard = {
      ...ownCard,
      id: 'feedback-card',
      text: 'Share appreciation',
    }
    const wrapper = mountBoard({
      players: { 'test-socket': { user: 'Alex', color: '#123456' } },
      board: {
        columns: [
          { id: 'action-items', title: 'Renamed Actions' },
          { id: 'well', title: 'Went Well' },
        ],
        cards: [actionCard, feedbackCard],
        revealed: false,
      },
    })

    expect(wrapper.find('[role="combobox"]').exists()).toBe(false)
    await wrapper.setProps({
      board: {
        columns: [
          { id: 'action-items', title: 'Renamed Actions' },
          { id: 'well', title: 'Went Well' },
        ],
        cards: [actionCard, feedbackCard],
        revealed: true,
      },
    })
    expect(wrapper.get('.card-text').text()).toBe('Send follow-up')
    expect(
      wrapper
        .find('[aria-label="Assign owner for Share appreciation"]')
        .exists(),
    ).toBe(false)
    const actionRow = wrapper.get('.retro-card[data-card-id="action-card"]')
    expect(actionRow.attributes('draggable')).not.toBe('true')
    expect(actionRow.attributes('role')).toBeUndefined()
    const footer = wrapper.get('.card-footer-controls')
    expect(footer.find('.action-item-owner').exists()).toBe(true)
    expect(footer.find('.card-like-controls').exists()).toBe(true)

    await wrapper
      .get('[aria-label="Assign owner for Send follow-up"]')
      .trigger('click')
    expect(wrapper.get('[role="listbox"]').text()).toContain('Alex')
    await wrapper.get('[role="combobox"]').setValue('Morgan')
    await wrapper.get('[role="option"]').trigger('click')

    expect(socket.emit).toHaveBeenCalledWith('assignCard', {
      roomId: 'room-one',
      cardId: 'action-card',
      assignee: 'Morgan',
    })

    await wrapper.setProps({
      board: {
        columns: [
          { id: 'action-items', title: 'Renamed Actions' },
          { id: 'well', title: 'Went Well' },
        ],
        cards: [{ ...actionCard, assignee: 'Morgan' }, feedbackCard],
        revealed: true,
      },
    })
    await wrapper
      .get('[aria-label="Unassign owner for Send follow-up"]')
      .trigger('click')

    expect(socket.emit).toHaveBeenLastCalledWith('assignCard', {
      roomId: 'room-one',
      cardId: 'action-card',
      assignee: null,
    })
  })

  it('does not allow action item cards to be stacked', async () => {
    const actionCards = [
      { ...ownCard, id: 'action-one', columnId: 'action-items' },
      { ...otherCard, id: 'action-two', columnId: 'action-items' },
    ]
    const wrapper = mountBoard({
      board: {
        columns: [{ id: 'action-items', title: 'Action Items' }],
        cards: actionCards,
        revealed: true,
      },
    })
    const [firstActionCard] = wrapper.findAll('.cards-list .retro-card')

    expect(firstActionCard.attributes('draggable')).not.toBe('true')
    expect(firstActionCard.attributes('role')).toBeUndefined()
    await firstActionCard.trigger('keydown', { key: 'Enter' })
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(socket.emit).not.toHaveBeenCalledWith('stackCard', expect.anything())
  })

  it('groups stacked cards and supports keyboard stacking without extra controls', async () => {
    const wrapper = mountBoard({ board: revealedBoard([ownCard, otherCard]) })
    const [firstCard, secondCard] = wrapper.findAll('.cards-list .retro-card')

    expect(firstCard.attributes('role')).toBe('group')
    expect(firstCard.attributes('tabindex')).toBe('0')
    expect(firstCard.attributes('aria-label')).toContain('Press Enter or Space')
    expect(wrapper.find('.stack-card-controls').exists()).toBe(false)
    await firstCard.trigger('keydown', { key: 'Enter' })
    expect(wrapper.get('[role="status"]').text()).toContain(
      'Choose another card',
    )
    expect(firstCard.attributes('aria-label')).toContain('Selected to stack')
    await secondCard.trigger('keydown', { key: 'Enter' })

    expect(socket.emit).toHaveBeenLastCalledWith('stackCard', {
      roomId: 'room-one',
      cardId: 'card-one',
      targetCardId: 'card-two',
    })

    await wrapper.setProps({
      board: revealedBoard([
        { ...ownCard, stackId: 'stack-one' },
        { ...otherCard, stackId: 'stack-one' },
      ]),
    })
    expect(wrapper.get('.retro-card-stack-count').text()).toContain('2 cards')
    const stackedFirstCard = wrapper.find(
      '.retro-card[data-card-id="card-one"]',
    )
    expect(stackedFirstCard.attributes('aria-keyshortcuts')).toContain('U')
    await stackedFirstCard.trigger('keydown', { key: 'u' })
    expect(socket.emit).toHaveBeenLastCalledWith('unstackCard', {
      roomId: 'room-one',
      cardId: 'card-one',
    })
  })

  it('stacks by dropping onto a card and unstacks by dropping back onto its board', async () => {
    const wrapper = mountBoard({ board: revealedBoard([ownCard, otherCard]) })
    const [source, target] = wrapper.findAll('.cards-list .retro-card')
    const dataTransfer = {
      effectAllowed: '',
      dropEffect: '',
      setData: vi.fn(),
      getData: vi.fn(() => 'card-one'),
    }

    expect(source.attributes('draggable')).toBe('true')
    await source.trigger('dragstart', { dataTransfer })
    expect(dataTransfer.setData).toHaveBeenCalledWith('text/plain', 'card-one')
    await target.trigger('dragover', { dataTransfer })
    expect(target.classes()).toContain('retro-card-drop-target')
    expect(dataTransfer.dropEffect).toBe('move')
    await target.trigger('drop', { dataTransfer })
    expect(socket.emit).toHaveBeenLastCalledWith('stackCard', {
      roomId: 'room-one',
      cardId: 'card-one',
      targetCardId: 'card-two',
    })
    expect(socket.emit).not.toHaveBeenCalledWith(
      'unstackCard',
      expect.anything(),
    )

    await wrapper.setProps({
      board: revealedBoard([
        { ...ownCard, stackId: 'stack-one' },
        { ...otherCard, stackId: 'stack-one' },
      ]),
    })
    const stackedSource = wrapper.get('.retro-card[data-card-id="card-one"]')
    const stackedTarget = wrapper.get('.retro-card[data-card-id="card-two"]')
    await stackedSource.trigger('dragstart', { dataTransfer })
    await stackedTarget.trigger('drop', { dataTransfer })
    expect(socket.emit).toHaveBeenLastCalledWith('stackCard', {
      roomId: 'room-one',
      cardId: 'card-one',
      targetCardId: 'card-two',
    })
    expect(socket.emit).not.toHaveBeenCalledWith(
      'unstackCard',
      expect.anything(),
    )

    await stackedSource.trigger('dragstart', { dataTransfer })
    const boardArea = wrapper.get('.cards-list')
    await boardArea.trigger('dragover', { dataTransfer })
    expect(boardArea.classes()).toContain('cards-list-drop-target')
    expect(wrapper.get('.retro-board-drop-hint').text()).toBe(
      'Drop here to unstack',
    )
    await boardArea.trigger('drop', { dataTransfer })
    expect(socket.emit).toHaveBeenLastCalledWith('unstackCard', {
      roomId: 'room-one',
      cardId: 'card-one',
    })

    await wrapper.setProps({
      board: revealedBoard([
        { ...ownCard, stackId: 'stack-one' },
        { ...otherCard, stackId: 'stack-one' },
      ]),
    })
    expect(wrapper.get('.retro-card-stack-count').text()).toContain('2 cards')
    expect(wrapper.find('.stack-card-controls').exists()).toBe(false)
  })

  it('lets a stacked card be clicked or focused to bring it to the front', async () => {
    const wrapper = mountBoard({
      board: revealedBoard([
        { ...ownCard, stackId: 'stack-one' },
        { ...otherCard, stackId: 'stack-one' },
        { ...otherCard, id: 'card-three', stackId: 'stack-one' },
      ]),
    })
    const backCard = wrapper.get('.retro-card[data-card-id="card-one"]')
    const middleCard = wrapper.get('.retro-card[data-card-id="card-two"]')
    const frontCard = wrapper.get('.retro-card[data-card-id="card-three"]')

    expect(backCard.element.style.position).toBe('relative')
    expect(backCard.element.style.top).toBe('16px')
    expect(backCard.element.style.gridColumn).toBe('1')
    expect(backCard.element.style.gridRow).toBe('1')
    expect(backCard.element.style.width).toBe('100%')
    expect(backCard.element.style.marginLeft).toBe('0px')
    expect(middleCard.element.style.top).toBe('8px')
    expect(middleCard.element.style.width).toBe('calc(100% - 6px)')
    expect(middleCard.element.style.marginLeft).toBe('3px')
    expect(frontCard.element.style.position).toBe('relative')
    expect(frontCard.element.style.top).toBe('0px')
    expect(frontCard.element.style.width).toBe('calc(100% - 12px)')
    expect(frontCard.element.style.marginLeft).toBe('6px')
    expect(backCard.attributes('aria-label')).toContain('3-card stack')
    expect(backCard.find('.card-like-button').exists()).toBe(false)
    expect(frontCard.find('.card-like-button').exists()).toBe(true)

    await backCard.trigger('click')
    expect(socket.emit).toHaveBeenLastCalledWith('bringCardToFront', {
      roomId: 'room-one',
      cardId: 'card-one',
    })
    await middleCard.trigger('click')
    expect(socket.emit).toHaveBeenLastCalledWith('bringCardToFront', {
      roomId: 'room-one',
      cardId: 'card-two',
    })
    await frontCard.trigger('keydown', { key: 'f' })
    expect(socket.emit).toHaveBeenLastCalledWith('bringCardToFront', {
      roomId: 'room-one',
      cardId: 'card-three',
    })
  })

  it('keeps stacking unavailable until revealed and rejects cross-board keyboard selection', async () => {
    const wrapper = mountBoard()
    const source = wrapper.get('.cards-list .retro-card')
    expect(source.attributes('draggable')).toBeUndefined()
    expect(source.attributes('tabindex')).toBeUndefined()

    await wrapper.setProps({
      board: {
        columns: [
          { id: 'well', title: 'Went Well' },
          { id: 'improve', title: 'Improve' },
        ],
        cards: [ownCard, { ...otherCard, columnId: 'improve' }],
        revealed: true,
      },
    })
    const [firstCard, secondCard] = wrapper.findAll('.cards-list .retro-card')
    await firstCard.trigger('keydown', { key: 'Enter' })
    await firstCard.trigger('keydown', { key: 'Escape' })
    expect(wrapper.get('[role="status"]').text()).toBe(
      'Card stacking cancelled.',
    )
    await firstCard.trigger('keydown', { key: 'Enter' })
    await secondCard.trigger('keydown', { key: 'Enter' })

    expect(socket.emit).not.toHaveBeenCalledWith('stackCard', expect.anything())
    expect(wrapper.get('[role="status"]').text()).toContain('same board')
  })

  it('keeps author tools on their own masked cards and edits them without exposing text in the row', async () => {
    const wrapper = mountBoard({
      board: {
        columns: [{ id: 'well', title: 'Went Well' }],
        cards: [{ ...ownCard, hidden: true }],
        revealed: false,
      },
    })

    expect(firstRow(wrapper).find('.retro-card-placeholder').exists()).toBe(
      true,
    )
    expect(firstRow(wrapper).find('.card-text').exists()).toBe(false)

    await clickRowTool(wrapper, 'Edit card')
    expect(wrapper.get('.edit-card-form textarea').element.value).toBe(
      'Good collaboration',
    )
    await clickRowTool(wrapper, 'Delete card')
    const dialog = Array.from(document.querySelectorAll('dialog')).find(
      (candidate) =>
        candidate.querySelector('h2')?.textContent === 'Delete card?',
    )
    expect(dialog.open).toBe(true)
    expect(dialog.getAttribute('role')).toBe('alertdialog')
    expect(dialog.classList.contains('compact')).toBe(true)
    expect(socket.emit).not.toHaveBeenCalledWith(
      'deleteCard',
      expect.anything(),
    )
    dialog.querySelector('.message-modal-confirm').click()
    await wrapper.vm.$nextTick()
    expect(socket.emit).toHaveBeenLastCalledWith('deleteCard', {
      roomId: 'room-one',
      cardId: 'card-one',
    })
  })

  it('opens edits in the centred card form and saves with enter or the save button', async () => {
    const wrapper = mountBoard({}, { attachTo: document.body })

    await clickRowTool(wrapper, 'Edit card')
    await wrapper.vm.$nextTick()
    const form = wrapper.get('.edit-card-form')
    const input = form.get('textarea')
    expect(form.classes()).toContain('card-overlay')
    expect(wrapper.find('.add-card-form').exists()).toBe(false)
    expect(wrapper.get('.add-card-toggle').attributes('aria-expanded')).toBe(
      'false',
    )
    expect(input.attributes('aria-label')).toBe('Card text')
    expect(input.attributes('maxlength')).toBe('500')
    expect(input.element.value).toBe('Good collaboration')
    expect(document.activeElement).toBe(input.element)
    const editingPencil = firstRow(wrapper).get('[aria-label="Editing card"]')
    expect(editingPencil.classes()).toContain('is-active')
    expect(editingPencil.attributes('title')).toBe('Being edited')
    expect(firstRow(wrapper).find('[aria-label="Edit card"]').exists()).toBe(
      false,
    )
    expect(firstRow(wrapper).find('[aria-label="Delete card"]').exists()).toBe(
      true,
    )

    await input.setValue('   ')
    await form.get('[aria-label="Save card"]').trigger('click')
    expect(socket.emit).not.toHaveBeenCalled()

    await input.setValue('Updated feedback')
    await input.trigger('keydown', { key: 'Enter' })
    expect(socket.emit).toHaveBeenCalledTimes(1)
    expect(socket.emit).toHaveBeenCalledWith('editCard', {
      roomId: 'room-one',
      cardId: 'card-one',
      text: 'Updated feedback',
    })
    expect(wrapper.find('.card-overlay').exists()).toBe(false)
    expect(firstRow(wrapper).find('.is-active').exists()).toBe(false)
    expect(firstRow(wrapper).get('.card-text').text()).toBe(
      'Good collaboration',
    )

    await clickRowTool(wrapper, 'Edit card')
    await wrapper.get('.edit-card-form textarea').setValue('Via button')
    await wrapper.get('[aria-label="Save card"]').trigger('click')
    expect(socket.emit).toHaveBeenLastCalledWith('editCard', {
      roomId: 'room-one',
      cardId: 'card-one',
      text: 'Via button',
    })
    wrapper.unmount()
  })

  it('exits an edit without saving when clicking outside or pressing escape', async () => {
    const wrapper = mountBoard()

    await clickRowTool(wrapper, 'Edit card')
    await wrapper.get('.edit-card-form textarea').setValue('Abandoned')
    await wrapper.get('[data-testid="card-overlay-backdrop"]').trigger('click')
    expect(wrapper.find('.card-overlay').exists()).toBe(false)

    await clickRowTool(wrapper, 'Edit card')
    expect(wrapper.get('.edit-card-form textarea').element.value).toBe(
      'Good collaboration',
    )
    await wrapper
      .get('.edit-card-form textarea')
      .trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('.card-overlay').exists()).toBe(false)
    expect(socket.emit).not.toHaveBeenCalled()
  })

  it('keeps the add draft separate from edits', async () => {
    const wrapper = mountBoard()

    await wrapper.get('.add-card-toggle').trigger('click')
    await wrapper.get('.add-card-form textarea').setValue('Draft idea')
    await wrapper.get('[data-testid="card-overlay-backdrop"]').trigger('click')
    await clickRowTool(wrapper, 'Edit card')
    expect(wrapper.get('.edit-card-form textarea').element.value).toBe(
      'Good collaboration',
    )
    await wrapper.get('[data-testid="card-overlay-backdrop"]').trigger('click')
    await wrapper.get('.add-card-toggle').trigger('click')
    expect(wrapper.get('.add-card-form textarea').element.value).toBe(
      'Draft idea',
    )
  })

  it('requests deletion without removing a card before the server update', async () => {
    const wrapper = mountBoard()

    await clickRowTool(wrapper, 'Delete card')

    const dialog = Array.from(document.querySelectorAll('dialog')).find(
      (candidate) =>
        candidate.querySelector('h2')?.textContent === 'Delete card?',
    )
    expect(dialog.open).toBe(true)
    expect(dialog.querySelector('.message-modal-message').textContent).toBe(
      'This card will be permanently removed from the board.',
    )
    expect(socket.emit).not.toHaveBeenCalledWith('deleteCard', {
      roomId: 'room-one',
      cardId: 'card-one',
    })
    dialog.querySelector('.message-modal-actions button').click()
    await wrapper.vm.$nextTick()
    expect(dialog.open).toBe(false)
    expect(socket.emit).not.toHaveBeenCalledWith(
      'deleteCard',
      expect.anything(),
    )

    await clickRowTool(wrapper, 'Delete card')
    dialog.querySelector('.message-modal-confirm').click()
    await wrapper.vm.$nextTick()
    expect(socket.emit).toHaveBeenLastCalledWith('deleteCard', {
      roomId: 'room-one',
      cardId: 'card-one',
    })
    expect(firstRow(wrapper).get('.card-text').text()).toBe(
      'Good collaboration',
    )
  })

  it('closes the edit form when the card is removed from the board', async () => {
    const wrapper = mountBoard()

    await clickRowTool(wrapper, 'Edit card')
    await wrapper.setProps({
      board: {
        columns: [{ id: 'well', title: 'Went Well' }],
        cards: [],
        revealed: false,
      },
    })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.card-overlay').exists()).toBe(false)
  })

  it('places an icon-only add button in each column', () => {
    const wrapper = mountBoard()
    const buttons = wrapper.findAll('.add-card-toggle')

    expect(buttons).toHaveLength(2)
    expect(buttons[0].classes()).toContain('icon-only')
    expect(buttons[0].attributes('aria-label')).toBe('Add card')
    expect(buttons[0].attributes('aria-expanded')).toBe('false')
    expect(buttons[0].find('svg.add-card-icon').exists()).toBe(true)
  })

  it('adds a board outside the final board without an optimistic update', async () => {
    const wrapper = mountBoard()
    const button = wrapper.get('button.add-board-toggle')
    const finalRow = wrapper.findAll('.board-row').at(-1)
    const finalBoard = wrapper.findAll('.retro-column').at(-1)

    expect(button.attributes('aria-label')).toBe('Add board')
    expect(button.attributes('type')).toBe('button')
    expect(button.find('svg.add-board-icon').exists()).toBe(true)
    expect(button.element.parentElement).toBe(finalRow.element)
    expect(button.element.previousElementSibling).toBe(finalBoard.element)
    await button.trigger('click')

    expect(socket.emit).toHaveBeenLastCalledWith('addColumn', {
      roomId: 'room-one',
    })
    expect(wrapper.findAll('.retro-column')).toHaveLength(2)
  })

  it('keeps three full-height boards until a fourth wraps them and adapts to width', async () => {
    const columns = Array.from({ length: 6 }, (_, index) => ({
      id: `column-${index}`,
      title: `Board ${index + 1}`,
    }))
    const originalWidth = window.innerWidth
    const wrapper = mountBoard()
    const setWidth = (width) => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: width,
      })
      window.dispatchEvent(new Event('resize'))
    }

    expect(wrapper.findAll('.board-row')).toHaveLength(1)
    expect(
      wrapper
        .findAll('.board-row')
        .map((row) => row.findAll('.retro-column').length),
    ).toEqual([2])
    expect(
      wrapper
        .findAll('.board-row')[0]
        .element.style.getPropertyValue('--board-columns-per-row'),
    ).toBe('3')
    expect(wrapper.find('.board-row').classes()).not.toContain(
      'board-row-short',
    )

    await wrapper.setProps({
      board: { columns: columns.slice(0, 3), cards: [], revealed: false },
    })
    expect(wrapper.findAll('.board-row')).toHaveLength(1)
    expect(
      wrapper
        .findAll('.board-row')
        .map((row) => row.findAll('.retro-column').length),
    ).toEqual([3])
    expect(
      wrapper
        .findAll('.board-row')[0]
        .element.style.getPropertyValue('--board-columns-per-row'),
    ).toBe('3')
    expect(wrapper.find('.board-row').classes()).not.toContain(
      'board-row-short',
    )

    await wrapper.setProps({
      board: { columns: columns.slice(0, 4), cards: [], revealed: false },
    })
    expect(wrapper.findAll('.board-row')).toHaveLength(2)
    expect(
      wrapper
        .findAll('.board-row')
        .map((row) => row.findAll('.retro-column').length),
    ).toEqual([3, 1])
    expect(
      wrapper
        .findAll('.board-row')
        .every((row) => row.classes().includes('board-row-short')),
    ).toBe(true)

    await wrapper.setProps({
      board: { columns, cards: [], revealed: false },
    })
    expect(wrapper.findAll('.board-row')).toHaveLength(2)
    expect(
      wrapper.findAll('.board-row')[0].findAll('.retro-column'),
    ).toHaveLength(3)
    const finalRow = wrapper.findAll('.board-row').at(-1)
    const finalBoard = finalRow.findAll('.retro-column').at(-1)
    const addBoardButton = finalRow.get('.add-board-toggle')
    expect(addBoardButton.element.previousElementSibling).toBe(
      finalBoard.element,
    )
    expect(addBoardButton.element.style.gridColumn).toBe('4')

    setWidth(800)
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.board-row')).toHaveLength(3)
    expect(
      wrapper.findAll('.board-row')[0].findAll('.retro-column'),
    ).toHaveLength(2)

    setWidth(500)
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.board-row')).toHaveLength(6)
    expect(
      wrapper.findAll('.board-row')[0].findAll('.retro-column'),
    ).toHaveLength(1)

    wrapper.unmount()
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: originalWidth,
    })
  })

  it('shows the empty state and keeps the add-board control available', async () => {
    const wrapper = mountBoard({
      board: { columns: [], cards: [], revealed: false },
    })

    expect(wrapper.get('.empty-board-state').text()).toContain(
      'Add boards to begin',
    )
    await wrapper.get('.empty-board-state .add-board-toggle').trigger('click')

    expect(socket.emit).toHaveBeenLastCalledWith('addColumn', {
      roomId: 'room-one',
    })
    expect(wrapper.findAll('.retro-column')).toHaveLength(0)
    expect(wrapper.get('.empty-board-state').exists()).toBe(true)
  })

  it('hides the add-board button at the column limit', () => {
    const columns = Array.from({ length: MAX_RETRO_COLUMNS }, (_, index) => ({
      id: `column-${index}`,
      title: `Board ${index + 1}`,
    }))
    const wrapper = mountBoard({
      board: { columns, cards: [], revealed: false },
    })

    expect(wrapper.findAll('.retro-column')).toHaveLength(MAX_RETRO_COLUMNS)
    expect(wrapper.find('button.add-board-toggle').exists()).toBe(false)
  })

  it('confirms board deletion and waits for the server update', async () => {
    const wrapper = mountBoard()
    const deleteButton = wrapper.get('[aria-label="Delete board Went Well"]')

    expect(wrapper.findAll('.delete-board-toggle')).toHaveLength(2)
    await deleteButton.trigger('click')
    const dialog = Array.from(document.querySelectorAll('dialog')).find(
      (candidate) =>
        candidate.querySelector('h2')?.textContent === 'Delete board?',
    )

    expect(dialog.open).toBe(true)
    expect(dialog.textContent).toContain(
      'This will delete the board and all of its cards.',
    )
    expect(socket.emit).not.toHaveBeenCalledWith(
      'deleteColumn',
      expect.anything(),
    )

    dialog.querySelector('button').click()
    await wrapper.vm.$nextTick()
    expect(dialog.open).toBe(false)
    expect(socket.emit).not.toHaveBeenCalledWith(
      'deleteColumn',
      expect.anything(),
    )

    await deleteButton.trigger('click')
    dialog.querySelector('.message-modal-confirm').click()
    await wrapper.vm.$nextTick()

    expect(dialog.open).toBe(false)
    expect(socket.emit).toHaveBeenLastCalledWith('deleteColumn', {
      roomId: 'room-one',
      columnId: 'well',
    })
    expect(wrapper.findAll('.retro-column')).toHaveLength(2)
  })

  it('opens a composer over the board, rejects blank text, and sends a new card', async () => {
    const wrapper = mountBoard({}, { attachTo: document.body })
    const toggle = wrapper.get('.add-card-toggle')

    await toggle.trigger('click')
    await wrapper.vm.$nextTick()
    expect(toggle.attributes('aria-expanded')).toBe('true')
    const form = wrapper.get('.add-card-form')
    expect(form.classes()).toContain('card-overlay')
    expect(form.attributes('id')).toBe(toggle.attributes('aria-controls'))
    expect(document.activeElement).toBe(form.get('textarea').element)

    await form.get('textarea').setValue('   ')
    await form.get('[aria-label="Add card"]').trigger('click')
    expect(socket.emit).not.toHaveBeenCalled()

    await form.get('textarea').setValue('A useful action')
    await form.get('textarea').trigger('keydown', { key: 'Enter' })

    expect(socket.emit).toHaveBeenLastCalledWith('addCard', {
      roomId: 'room-one',
      columnId: 'well',
      text: 'A useful action',
    })
    expect(wrapper.find('.add-card-form').exists()).toBe(false)
    expect(wrapper.find('.card-overlay-backdrop').exists()).toBe(false)
    expect(wrapper.findAll('.card-text')).toHaveLength(1)
    wrapper.unmount()
  })

  it('exits the composer when clicking outside or pressing escape, keeping the draft', async () => {
    const wrapper = mountBoard()

    await wrapper.findAll('.add-card-toggle')[1].trigger('click')
    expect(
      wrapper.findAll('.retro-column')[1].find('.add-card-form').exists(),
    ).toBe(true)
    await wrapper.get('.add-card-form textarea').setValue('Draft idea')
    await wrapper.get('[data-testid="card-overlay-backdrop"]').trigger('click')
    expect(wrapper.find('.add-card-form').exists()).toBe(false)
    expect(socket.emit).not.toHaveBeenCalled()

    await wrapper.findAll('.add-card-toggle')[1].trigger('click')
    expect(wrapper.get('.add-card-form textarea').element.value).toBe(
      'Draft idea',
    )
    await wrapper
      .get('.add-card-form textarea')
      .trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('.add-card-form').exists()).toBe(false)
  })

  it('wraps rows into two columns only when they no longer fit the height', async () => {
    const observers = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback) {
          this.callback = callback
          this.observe = vi.fn()
          this.unobserve = vi.fn()
          this.disconnect = vi.fn()
          observers.push(this)
        }
      },
    )
    const cards = Array.from({ length: 5 }, (_, index) => ({
      ...otherCard,
      id: `card-${index}`,
    }))
    let listHeight = 1000
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(300)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(
      () => listHeight,
    )
    const wrapper = mountBoard({
      board: {
        columns: [
          { id: 'well', title: 'Went Well' },
          { id: 'improve', title: 'Improve' },
        ],
        cards,
        revealed: false,
      },
    })
    await wrapper.vm.$nextTick()
    const [list, emptyList] = wrapper.findAll('.cards-list')
    const stack = list.get('.cards-stack')

    expect(observers[0].observe).toHaveBeenCalledWith(list.element)
    expect(stack.classes()).not.toContain('two-columns')

    listHeight = 100
    observers[0].callback()
    await wrapper.vm.$nextTick()
    expect(stack.classes()).toContain('two-columns')
    expect(emptyList.get('.cards-stack').classes()).not.toContain('two-columns')

    listHeight = 1000
    observers[0].callback()
    await wrapper.vm.$nextTick()
    expect(stack.classes()).not.toContain('two-columns')

    wrapper.unmount()
    expect(observers[0].disconnect).toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('sends likes for revealed cards and supports board reveal and clear', async () => {
    const wrapper = mountBoard({
      board: {
        columns: [{ id: 'well', title: 'Well' }],
        cards: [ownCard, otherCard],
        revealed: true,
      },
    })
    const [ownLike, otherLike] = wrapper.findAll('.card-like-button')

    expect(ownLike.text()).toContain('2')
    await ownLike.trigger('click')
    expect(socket.emit).toHaveBeenLastCalledWith('likeCard', {
      roomId: 'room-one',
      cardId: 'card-one',
    })

    expect(otherLike.text()).toContain('3')
    expect(otherLike.classes()).toContain('liked')
    await otherLike.trigger('click')
    await otherLike.trigger('click')
    expect(socket.emit).toHaveBeenCalledTimes(3)
    expect(socket.emit).toHaveBeenLastCalledWith('likeCard', {
      roomId: 'room-one',
      cardId: 'card-two',
    })
    await wrapper.get('.card-unlike-button').trigger('click')
    expect(socket.emit).toHaveBeenLastCalledWith('unlikeCard', {
      roomId: 'room-one',
      cardId: 'card-two',
    })
    await wrapper.get('.reveal-btn').trigger('click')
    expect(socket.emit).toHaveBeenLastCalledWith('revealCards', {
      roomId: 'room-one',
      visibility: false,
    })
    await wrapper.get('.button-section .accent').trigger('click')
    const dialog = document.querySelector('dialog')
    expect(dialog.open).toBe(true)
    expect(dialog.querySelector('h2').textContent).toBe('Clear board?')
    expect(socket.emit).not.toHaveBeenCalledWith(
      'clearBoard',
      expect.anything(),
    )

    dialog.querySelector('button').click()
    await wrapper.vm.$nextTick()
    expect(dialog.open).toBe(false)
    expect(socket.emit).not.toHaveBeenCalledWith(
      'clearBoard',
      expect.anything(),
    )

    await wrapper.get('.button-section .accent').trigger('click')
    dialog.querySelector('.message-modal-confirm').click()
    await wrapper.vm.$nextTick()
    expect(dialog.open).toBe(false)
    expect(socket.emit).toHaveBeenLastCalledWith('clearBoard', {
      roomId: 'room-one',
    })
  })

  it('sends column title changes', async () => {
    const wrapper = mountBoard()

    expect(wrapper.get('.column-title').attributes('maxlength')).toBe('40')
    await wrapper.get('.column-title').setValue('Successes')

    expect(socket.emit).toHaveBeenCalledWith('updateColumnTitle', {
      roomId: 'room-one',
      columnId: 'well',
      title: 'Successes',
    })
  })

  it('limits new card text to 500 characters', async () => {
    const wrapper = mountBoard()

    await wrapper.get('.add-card-toggle').trigger('click')

    expect(wrapper.get('.add-card-form textarea').attributes('maxlength')).toBe(
      '500',
    )
  })

  it('passes the timer to RetroTimer and forwards its commands', async () => {
    const timer = { duration: 300, remaining: 65, running: false }
    const wrapper = mountBoard({ timer })
    const retroTimer = wrapper.getComponent(RetroTimer)

    expect(retroTimer.props('timer')).toEqual(timer)

    retroTimer.vm.$emit('start')
    retroTimer.vm.$emit('pause')
    retroTimer.vm.$emit('reset')
    retroTimer.vm.$emit('set', 450)

    expect(wrapper.emitted('start-timer')).toEqual([[]])
    expect(wrapper.emitted('pause-timer')).toEqual([[]])
    expect(wrapper.emitted('reset-timer')).toEqual([[]])
    expect(wrapper.emitted('set-timer')).toEqual([[450]])
  })

  it('gives RetroTimer a stopped 5-minute timer by default', () => {
    const wrapper = mountBoard()

    expect(wrapper.getComponent(RetroTimer).props('timer')).toEqual({
      duration: 300,
      remaining: 300,
      running: false,
    })
  })
})
