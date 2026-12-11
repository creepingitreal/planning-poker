<template>
  <section class="retro-board section-layout">
    <div class="retro-toolbar">
      <ButtonSection
        :is-visible="board.revealed"
        :has-votes="hasCards"
        :room-id="room.roomId"
        reveal-event="revealCards"
        reveal-label="Reveal Cards"
        hide-label="Hide Cards"
        clear-label="Clear Board"
        @clear="isConfirmingClear = true"
      />
      <MessageModal
        :open="isConfirmingClear"
        title="Clear board?"
        message="This will remove every card from the board."
        variant="warning"
        close-label="Cancel"
        confirm-label="Clear Board"
        @dismiss="isConfirmingClear = false"
        @confirm="clearBoard"
      />
      <MessageModal
        :open="boardToDelete !== null"
        title="Delete board?"
        message="This will delete the board and all of its cards."
        variant="warning"
        close-label="Cancel"
        confirm-label="Delete board"
        @dismiss="boardToDelete = null"
        @confirm="confirmDeleteColumn"
      />
      <MessageModal
        compact
        :open="cardToDelete !== null"
        title="Delete card?"
        message="This card will be permanently removed from the board."
        variant="warning"
        close-label="Cancel"
        confirm-label="Delete card"
        @dismiss="cardToDelete = null"
        @confirm="confirmDeleteCard"
      />
      <RetroTimer
        :timer="timer"
        @start="emit('start-timer')"
        @pause="emit('pause-timer')"
        @reset="emit('reset-timer')"
        @set="emit('set-timer', $event)"
      />
    </div>
    <p v-if="stackStatus" class="stack-status" role="status" aria-live="polite">
      {{ stackStatus }}
    </p>

    <div class="columns-container">
      <div v-if="board.columns.length === 0" class="empty-board-state">
        <p>Add boards to begin</p>
        <button
          type="button"
          class="icon-only add-board-toggle"
          aria-label="Add board"
          title="Add board"
          @click="addColumn"
        >
          <svg
            class="add-board-icon"
            viewBox="0 0 16 16"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M8 3v10M3 8h10" />
          </svg>
        </button>
      </div>
      <template v-else>
        <div
          v-for="(row, rowIndex) in boardRows"
          :key="row[0].id"
          class="board-row"
          :class="{ 'board-row-short': boardRows.length > 1 }"
          :style="{ '--board-columns-per-row': boardColumnsPerRow }"
        >
          <div v-for="column in row" :key="column.id" class="retro-column">
            <div class="column-header">
              <input
                class="column-title"
                :value="column.title"
                maxlength="40"
                aria-label="Board title"
                @change="updateColumnTitle(column.id, $event.target.value)"
                @keydown.enter.prevent="$event.target.blur()"
              />
              <button
                type="button"
                class="icon-only delete-board-toggle"
                :aria-label="`Delete board ${column.title}`"
                title="Delete board"
                @click="boardToDelete = column"
              >
                <span aria-hidden="true">&times;</span>
              </button>
            </div>

            <div
              class="cards-list"
              :class="{
                'cards-list-drop-target': dropZoneColumnId === column.id,
              }"
              :ref="(element) => setCardsList(column.id, element)"
              @dragover.prevent="setBoardDropTarget($event, column.id)"
              @dragleave="clearBoardDropTarget($event, column.id)"
              @drop.prevent="unstackOnBoard($event, column.id)"
            >
              <TransitionGroup
                tag="div"
                name="retro-card"
                class="cards-stack"
                :class="{ 'two-columns': twoColumnLists[column.id] }"
                :move-class="
                  isResizingCards ? 'retro-card-resizing' : undefined
                "
                @before-leave="pinLeavingCard"
              >
                <div
                  v-for="group in cardGroupsForColumn(column.id)"
                  :key="group.id"
                  class="retro-card-group"
                  :class="{ 'retro-card-group-stacked': group.stackId }"
                  :style="stackGroupStyle(group)"
                >
                  <RetroCard
                    v-for="(card, index) in group.cards"
                    :key="card.id"
                    :data-card-id="card.id"
                    row
                    :role="canStack(card) ? 'group' : undefined"
                    :tabindex="canStack(card) ? 0 : undefined"
                    :aria-label="
                      canStack(card)
                        ? stackCardAccessibleLabel(card, group)
                        : undefined
                    "
                    :aria-keyshortcuts="
                      canStack(card) ? stackCardKeyShortcuts(card) : undefined
                    "
                    :draggable="canStack(card)"
                    :style="stackCardStyle(group, index)"
                    :class="{
                      'retro-card-expanded': board.revealed && !card.hidden,
                      'retro-card-drop-target': dropTargetCardId === card.id,
                    }"
                    :hidden="card.hidden"
                    :color="card.color"
                    :icon-buttons="rowIconButtons(card)"
                    :likes="card.likes"
                    :my-likes="card.myLikes"
                    :show-like="
                      board.revealed &&
                      !card.hidden &&
                      (!group.stackId || index === group.cards.length - 1)
                    "
                    @like="likeCard(card.id)"
                    @unlike="unlikeCard(card.id)"
                    @icon-click="(action) => handleCardAction(action, card)"
                    @activate="bringCardToFront(card.id)"
                    @keydown="handleCardKeydown($event, card)"
                    @drag-start="startCardDrag($event, card)"
                    @drag-over="setDropTarget($event, card)"
                    @drag-leave="clearDropTarget($event, card)"
                    @drop="dropOnCard($event, card)"
                    @drag-end="clearDragState"
                  >
                    <span
                      v-if="group.stackId && index === group.cards.length - 1"
                      class="retro-card-stack-count"
                      aria-hidden="true"
                    >
                      {{ group.cards.length }} cards
                    </span>
                    <span
                      v-if="card.hidden"
                      class="retro-card-placeholder"
                    ></span>
                    <span v-else class="card-text">{{ card.text }}</span>
                    <template
                      v-if="
                        board.revealed &&
                        card.columnId === ACTION_ITEMS_COLUMN_ID &&
                        !card.hidden &&
                        (!group.stackId || index === group.cards.length - 1)
                      "
                      #footer-action
                    >
                      <ActionItemAssignee
                        :card-id="card.id"
                        :card-text="card.text ?? ''"
                        :assignee="card.assignee ?? null"
                        :participants="roomParticipants"
                        @assign="assignActionItem(card.id, $event)"
                      />
                    </template>
                  </RetroCard>
                </div>
              </TransitionGroup>
              <p
                v-if="dropZoneColumnId === column.id"
                class="retro-board-drop-hint"
                aria-hidden="true"
              >
                Drop here to unstack
              </p>
            </div>

            <button
              type="button"
              class="icon-only add-card-toggle"
              aria-label="Add card"
              title="Add card"
              :aria-expanded="isAddingCard(column.id)"
              :aria-controls="`card-form-${column.id}`"
              @click="startAddCard(column.id)"
            >
              <svg
                class="add-card-icon"
                viewBox="0 0 16 16"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M8 3v10M3 8h10" />
              </svg>
            </button>

            <Transition name="card-overlay-backdrop">
              <div
                v-if="composer?.columnId === column.id"
                class="card-overlay-backdrop"
                data-testid="card-overlay-backdrop"
                @click="closeComposer"
              ></div>
            </Transition>

            <Transition name="card-overlay">
              <RetroCard
                v-if="composer?.columnId === column.id"
                :id="`card-form-${column.id}`"
                class="card-overlay"
                :class="editingCard ? 'edit-card-form' : 'add-card-form'"
                :color="editingCard?.color ?? myColor"
                :icon-buttons="
                  editingCard ? saveCardIconButtons : addCardIconButtons
                "
                :show-like="false"
                @icon-click="submitComposer"
                @keydown.esc="closeComposer"
              >
                <textarea
                  v-model="composerText"
                  :ref="setComposerInput"
                  maxlength="500"
                  placeholder="Write a card..."
                  :aria-label="editingCard ? 'Card text' : 'New card text'"
                  @input="fitTextInput"
                  @keydown.enter.exact.prevent="submitComposer"
                ></textarea>
              </RetroCard>
            </Transition>
          </div>

          <button
            v-if="
              rowIndex === boardRows.length - 1 &&
              board.columns.length < MAX_RETRO_COLUMNS
            "
            type="button"
            class="icon-only add-board-toggle"
            aria-label="Add board"
            title="Add board"
            :style="{ gridColumn: addBoardGridColumn(row.length) }"
            @click="addColumn"
          >
            <svg
              class="add-board-icon"
              viewBox="0 0 16 16"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M8 3v10M3 8h10" />
            </svg>
          </button>
        </div>
      </template>
    </div>
  </section>
</template>

<script setup>
import socket from '../../../js/socket.js'
import ButtonSection from '../../molecules/ButtonSection/ButtonSection.vue'
import MessageModal from '../../molecules/MessageModal/MessageModal.vue'
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  reactive,
  ref,
  watch,
} from 'vue'
import ActionItemAssignee from '../../molecules/ActionItemAssignee/ActionItemAssignee.vue'
import RetroCard from '../../molecules/RetroCard/RetroCard.vue'
import RetroTimer from '../../molecules/RetroTimer/RetroTimer.vue'
import {
  MAX_RETRO_COLUMNS,
  newRetroTimer,
} from '../../../../../shared/retroDefaults.mjs'
import './retro-board.css'

const props = defineProps({
  room: {
    type: Object,
    required: true,
  },
  players: {
    type: Object,
    default: () => ({}),
  },
  board: {
    type: Object,
    default: () => ({ columns: [], cards: [], revealed: false }),
  },
  timer: {
    type: Object,
    default: newRetroTimer,
  },
})

const emit = defineEmits([
  'start-timer',
  'pause-timer',
  'reset-timer',
  'set-timer',
])

const ACTION_ITEMS_COLUMN_ID = 'action-items'
const newCardText = reactive({})
// { columnId, cardId } — cardId is null while composing a new card.
const composer = ref(null)
const composerInput = ref(null)
const editingText = ref('')
const twoColumnLists = reactive({})
const cardsListElements = {}
const isConfirmingClear = ref(false)
const boardToDelete = ref(null)
const cardToDelete = ref(null)
const boardColumnsPerRow = ref(3)
const STACK_CARD_OFFSET = 8
const STACK_CARD_WIDTH_OFFSET = 6
const selectedCardToStack = ref(null)
const draggedCardId = ref(null)
const dropTargetCardId = ref(null)
const dropZoneColumnId = ref(null)
const stackStatus = ref('')

// Take a removed card out of the flow where it stands, so the remaining cards
// can glide into its space while it fades out (works for both list layouts).
const pinLeavingCard = (element) => {
  const { offsetTop, offsetLeft, offsetWidth, offsetHeight } = element
  Object.assign(element.style, {
    position: 'absolute',
    top: `${offsetTop}px`,
    left: `${offsetLeft}px`,
    width: `${offsetWidth}px`,
    height: `${offsetHeight}px`,
  })
}

const clearBoard = () => {
  isConfirmingClear.value = false
  socket.emit('clearBoard', { roomId: props.room.roomId })
}

const cardActionButtons = [
  {
    name: 'edit',
    class: 'icon-btn-edit',
    label: 'Edit card',
    title: 'Edit',
    iconName: 'edit-icon',
  },
  {
    name: 'delete',
    class: 'icon-btn-delete',
    label: 'Delete card',
    title: 'Delete',
    iconName: 'close-icon',
  },
]
const editingCardButton = {
  ...cardActionButtons[0],
  class: 'icon-btn-edit is-active',
  label: 'Editing card',
  title: 'Being edited',
}
const addCardIconButtons = [
  {
    name: 'add',
    class: 'icon-btn-add add-card-btn',
    label: 'Add card',
    title: 'Add',
    iconName: 'tick-icon',
  },
]
const saveCardIconButtons = [
  {
    name: 'save',
    class: 'icon-btn-add',
    label: 'Save card',
    title: 'Save',
    iconName: 'tick-icon',
  },
]
const maxCardFontSize = 16
const minCardFontSize = 10
let cardsListObserver = null

const myColor = computed(() => props.players?.[socket.id]?.color ?? null)
const roomParticipants = computed(() =>
  Object.entries(props.players ?? {}).flatMap(([id, player]) => {
    const name = typeof player?.user === 'string' ? player.user.trim() : ''
    return name ? [{ id, name }] : []
  }),
)

const boardRows = computed(() => {
  const columns = props.board?.columns ?? []
  const rows = []

  for (
    let index = 0;
    index < columns.length;
    index += boardColumnsPerRow.value
  ) {
    rows.push(columns.slice(index, index + boardColumnsPerRow.value))
  }

  return rows
})
const addBoardGridColumn = (columnsInRow) =>
  Math.min(columnsInRow + 1, boardColumnsPerRow.value + 1)

const cardsForColumn = (columnId) =>
  props.board?.cards?.filter((c) => c.columnId === columnId) ?? []
const cardGroupsForColumn = (columnId) => {
  const groups = new Map()
  for (const card of cardsForColumn(columnId)) {
    const stackId = props.board?.revealed ? card.stackId : null
    const id = stackId ? `stack:${stackId}` : `card:${card.id}`
    if (!groups.has(id)) groups.set(id, { id, stackId, cards: [] })
    groups.get(id).cards.push(card)
  }
  return [...groups.values()]
}
const stackGroupStyle = (group) =>
  group.stackId
    ? { paddingBottom: `${(group.cards.length - 1) * STACK_CARD_OFFSET}px` }
    : {}
const stackCardStyle = (group, index) => {
  if (!group.stackId) return {}

  const offset = (group.cards.length - index - 1) * STACK_CARD_OFFSET
  return {
    position: 'relative',
    gridColumn: '1',
    gridRow: '1',
    top: `${offset}px`,
    marginLeft: `${(index * STACK_CARD_WIDTH_OFFSET) / 2}px`,
    width:
      index === 0
        ? '100%'
        : `calc(100% - ${index * STACK_CARD_WIDTH_OFFSET}px)`,
  }
}
const canStack = (card) =>
  Boolean(
    props.board?.revealed && !card.hidden && card.columnId !== 'action-items',
  )
const stackCardKeyShortcuts = (card) =>
  card.stackId ? 'Enter Space Escape U F' : 'Enter Space Escape'
const stackCardAccessibleLabel = (card, group) => {
  const stackHint = group.stackId
    ? `Part of a ${group.cards.length}-card stack. Click or press F to bring this card to the front. `
    : ''
  if (selectedCardToStack.value === card.id) {
    return `${stackHint}Selected to stack: ${card.text}. Press Enter on another card in the same board, or Escape to cancel.`
  }
  return selectedCardToStack.value
    ? `${stackHint}Stack selected card with: ${card.text}.`
    : card.stackId
      ? `${stackHint}Press Enter or Space to select it for stacking, or U to unstack it.`
      : `Card: ${card.text}. Press Enter or Space to select it for stacking.`
}
const editingCard = computed(() => {
  const cardId = composer.value?.cardId
  if (!cardId) return null
  return props.board?.cards?.find((card) => card.id === cardId) ?? null
})
const rowIconButtons = (card) => {
  if (!card.isOwn) return []
  if (composer.value?.cardId !== card.id) return cardActionButtons
  return [editingCardButton, cardActionButtons[1]]
}
const isAddingCard = (columnId) =>
  composer.value?.columnId === columnId && !composer.value?.cardId
const composerText = computed({
  get: () =>
    composer.value?.cardId
      ? editingText.value
      : (newCardText[composer.value?.columnId] ?? ''),
  set: (text) => {
    if (composer.value?.cardId) {
      editingText.value = text
    } else if (composer.value) {
      newCardText[composer.value.columnId] = text
    }
  },
})

const setCardsList = (columnId, element) => {
  const previous = cardsListElements[columnId]
  if (previous === element) return
  if (previous) cardsListObserver?.unobserve(previous)

  if (element) {
    cardsListElements[columnId] = element
    cardsListObserver?.observe(element)
  } else {
    delete cardsListElements[columnId]
  }
}
// Revealed rows grow with their text, so measure the stack as a single column
// before deciding; toggling the class directly keeps the measurement in sync
// with the DOM even when the reactive value does not change.
const updateCardsListLayout = () => {
  Object.entries(cardsListElements).forEach(([columnId, list]) => {
    const stack = list.firstElementChild
    if (!stack) return

    stack.classList.remove('two-columns')
    const needsTwoColumns =
      stack.querySelectorAll('[data-card-id]').length > 1 &&
      stack.scrollHeight > list.clientHeight
    stack.classList.toggle('two-columns', needsTwoColumns)
    twoColumnLists[columnId] = needsTwoColumns
  })
}

const fitTextElement = (element) => {
  if (!element) return

  element.style.fontSize = `${maxCardFontSize}px`
  element.style.lineHeight = '1.2'

  let fontSize = maxCardFontSize
  while (
    fontSize > minCardFontSize &&
    (element.scrollHeight > element.clientHeight ||
      element.scrollWidth > element.clientWidth)
  ) {
    fontSize -= 1
    element.style.fontSize = `${fontSize}px`
  }
}
const fitTextInput = (event) => {
  fitTextElement(event.target)
}
const setComposerInput = (element) => {
  composerInput.value = element
}

const openComposer = async (columnId, cardId = null) => {
  composer.value = { columnId, cardId }
  await nextTick()
  // Fit the text before focusing so the font never visibly jumps, and don't
  // let focusing scroll the column underneath the overlay.
  fitTextElement(composerInput.value)
  composerInput.value?.focus({ preventScroll: true })
}
const startAddCard = (columnId) => openComposer(columnId)
const startEdit = (card) => {
  editingText.value = card.text ?? ''
  openComposer(card.columnId, card.id)
}
const closeComposer = () => {
  composer.value = null
  editingText.value = ''
}

const hasCards = computed(() => props.board?.cards?.length > 0)

const updateColumnTitle = (columnId, title) => {
  socket.emit('updateColumnTitle', {
    roomId: props.room.roomId,
    columnId,
    title,
  })
}

const addColumn = () => {
  socket.emit('addColumn', { roomId: props.room.roomId })
}

const confirmDeleteColumn = () => {
  const columnId = boardToDelete.value?.id
  boardToDelete.value = null
  if (!columnId) return

  socket.emit('deleteColumn', {
    roomId: props.room.roomId,
    columnId,
  })
}

const likeCard = (cardId) => {
  socket.emit('likeCard', { roomId: props.room.roomId, cardId })
}

const unlikeCard = (cardId) => {
  socket.emit('unlikeCard', { roomId: props.room.roomId, cardId })
}

const assignActionItem = (cardId, assignee) => {
  socket.emit('assignCard', {
    roomId: props.room.roomId,
    cardId,
    assignee,
  })
}

const selectCardToStack = (card) => {
  if (!canStack(card)) return
  if (selectedCardToStack.value === card.id) {
    selectedCardToStack.value = null
    stackStatus.value = ''
    return
  }
  if (!selectedCardToStack.value) {
    selectedCardToStack.value = card.id
    stackStatus.value = 'Choose another card in the same board to stack them.'
    return
  }

  requestStack(card.id, selectedCardToStack.value)
}

const handleCardKeydown = (event, card) => {
  if (event.target !== event.currentTarget) return
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    selectCardToStack(card)
  } else if (
    event.key.toLowerCase() === 'f' &&
    canStack(card) &&
    card.stackId
  ) {
    event.preventDefault()
    bringCardToFront(card.id)
  } else if (event.key === 'Escape') {
    cancelStackSelection()
  } else if (
    event.key.toLowerCase() === 'u' &&
    canStack(card) &&
    card.stackId
  ) {
    event.preventDefault()
    unstackCard(card.id)
  }
}

const requestStack = (targetCardId, cardId = selectedCardToStack.value) => {
  const card = props.board?.cards?.find((candidate) => candidate.id === cardId)
  const target = props.board?.cards?.find(
    (candidate) => candidate.id === targetCardId,
  )
  if (!card || !target || cardId === targetCardId) return
  if (card.columnId !== target.columnId) {
    stackStatus.value = 'Cards can only be stacked within the same board.'
    return
  }

  socket.emit('stackCard', {
    roomId: props.room.roomId,
    cardId,
    targetCardId,
  })
  selectedCardToStack.value = null
  stackStatus.value = 'Stack request sent.'
}

const unstackCard = (cardId) => {
  socket.emit('unstackCard', {
    roomId: props.room.roomId,
    cardId,
  })
  stackStatus.value = 'Unstack request sent.'
}

const bringCardToFront = (cardId) => {
  const card = props.board?.cards?.find((candidate) => candidate.id === cardId)
  if (!card?.stackId || !canStack(card)) return

  socket.emit('bringCardToFront', {
    roomId: props.room.roomId,
    cardId,
  })
}

const startCardDrag = (event, card) => {
  if (!canStack(card)) return
  draggedCardId.value = card.id
  stackStatus.value = ''
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', card.id)
  }
}

const setDropTarget = (event, card) => {
  if (canStack(card) && draggedCardId.value !== card.id) {
    dropTargetCardId.value = card.id
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  }
}

const setBoardDropTarget = (event, columnId) => {
  const cardTarget = event.target.closest?.('[data-card-id]')
  if (cardTarget && event.currentTarget.contains(cardTarget)) return
  const card = props.board?.cards?.find(
    (candidate) =>
      candidate.id ===
      (event.dataTransfer?.getData('text/plain') || draggedCardId.value),
  )
  if (!card?.stackId || card.columnId !== columnId) return
  dropZoneColumnId.value = columnId
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
}

const clearDropTarget = (event, card) => {
  if (event.currentTarget.contains(event.relatedTarget)) return
  if (dropTargetCardId.value === card.id) dropTargetCardId.value = null
}

const clearBoardDropTarget = (event, columnId) => {
  if (event.currentTarget.contains(event.relatedTarget)) return
  if (dropZoneColumnId.value === columnId) dropZoneColumnId.value = null
}

const dropOnCard = (event, card) => {
  event.stopPropagation()
  const sourceCardId =
    event.dataTransfer?.getData('text/plain') || draggedCardId.value
  if (!sourceCardId || !canStack(card)) return
  requestStack(card.id, sourceCardId)
  clearDragState()
}

const unstackOnBoard = (event, columnId) => {
  if (event.target.closest?.('[data-card-id]')) return
  const cardId =
    event.dataTransfer?.getData('text/plain') || draggedCardId.value
  const card = props.board?.cards?.find((candidate) => candidate.id === cardId)
  if (!card?.stackId) return
  if (card.columnId !== columnId) {
    stackStatus.value = 'Drop a stacked card back into its board to unstack it.'
    clearDragState()
    return
  }
  unstackCard(card.id)
  clearDragState()
}

const clearDragState = () => {
  draggedCardId.value = null
  dropTargetCardId.value = null
  dropZoneColumnId.value = null
}

const cancelStackSelection = () => {
  if (!selectedCardToStack.value) return
  selectedCardToStack.value = null
  stackStatus.value = 'Card stacking cancelled.'
}

const addCard = (columnId) => {
  const text = newCardText[columnId]
  if (!text?.trim()) return

  socket.emit('addCard', { roomId: props.room.roomId, columnId, text })
  newCardText[columnId] = ''
  closeComposer()
}

const saveEdit = (cardId) => {
  if (!editingText.value.trim()) return

  socket.emit('editCard', {
    roomId: props.room.roomId,
    cardId,
    text: editingText.value,
  })
  closeComposer()
}

const submitComposer = () => {
  if (!composer.value) return
  if (composer.value.cardId) {
    saveEdit(composer.value.cardId)
  } else {
    addCard(composer.value.columnId)
  }
}

const handleCardAction = (action, card) => {
  if (action === 'edit') {
    startEdit(card)
    return
  }

  if (action === 'delete') {
    cardToDelete.value = card
  }
}

const deleteCard = (cardId) => {
  socket.emit('deleteCard', { roomId: props.room.roomId, cardId })
}

const confirmDeleteCard = () => {
  const cardId = cardToDelete.value?.id
  cardToDelete.value = null
  if (cardId) deleteCard(cardId)
}

watch(
  () =>
    Boolean(
      cardToDelete.value &&
      props.board?.cards?.some((card) => card.id === cardToDelete.value.id),
    ),
  (cardStillExists) => {
    if (!cardStillExists) cardToDelete.value = null
  },
)

const updateBoardColumnsPerRow = () => {
  if (window.innerWidth >= 1024) boardColumnsPerRow.value = 3
  else if (window.innerWidth >= 640) boardColumnsPerRow.value = 2
  else boardColumnsPerRow.value = 1
}

onMounted(() => {
  updateBoardColumnsPerRow()
  window.addEventListener('resize', updateBoardColumnsPerRow)
  if (typeof ResizeObserver !== 'undefined') {
    cardsListObserver = new ResizeObserver(updateCardsListLayout)
    Object.values(cardsListElements).forEach((list) =>
      cardsListObserver.observe(list),
    )
  }
  nextTick(updateCardsListLayout)
})

onUnmounted(() => {
  window.removeEventListener('resize', updateBoardColumnsPerRow)
  cardsListObserver?.disconnect()
  cardsListObserver = null
})

watch(
  () => [props.board?.cards, props.board?.columns, props.board?.revealed],
  () => nextTick(updateCardsListLayout),
  { deep: true, flush: 'post' },
)

watch(
  () => props.board?.revealed,
  (revealed) => {
    if (revealed) return
    selectedCardToStack.value = null
    stackStatus.value = ''
    clearDragState()
  },
)

// Revealing or hiding changes each row's height. Animate every row from its
// old height to its new one so the list grows and shrinks smoothly, and pause
// the list's move transition meanwhile so the two don't fight each other.
const isResizingCards = ref(false)
const cardRevealState = computed(() =>
  Object.fromEntries(
    (props.board?.cards ?? []).map((card) => [
      card.id,
      Boolean(props.board.revealed && !card.hidden),
    ]),
  ),
)
const cardElements = () =>
  Object.values(cardsListElements).flatMap((list) => [
    ...list.querySelectorAll('[data-card-id]'),
  ])
const readMotion = () => {
  const styles = getComputedStyle(document.documentElement)
  return {
    duration: parseFloat(styles.getPropertyValue('--motion-duration')) || 350,
    easing: styles.getPropertyValue('--motion-ease').trim() || 'ease-in-out',
  }
}

watch(
  cardRevealState,
  async (next, previous = {}) => {
    const revealChanged = Object.keys(next).some(
      (id) => id in previous && previous[id] !== next[id],
    )
    const reduceMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches
    if (
      !revealChanged ||
      reduceMotion ||
      typeof Element.prototype.animate !== 'function'
    )
      return

    const oldHeights = new Map(
      cardElements().map((element) => [
        element.dataset.cardId,
        element.offsetHeight,
      ]),
    )
    isResizingCards.value = true
    await nextTick()
    updateCardsListLayout()

    const { duration, easing } = readMotion()
    const animations = cardElements().flatMap((element) => {
      const from = oldHeights.get(element.dataset.cardId)
      const to = element.offsetHeight
      if (from === undefined || from === to) return []
      return element.animate(
        [
          { height: `${from}px`, overflow: 'hidden' },
          { height: `${to}px`, overflow: 'hidden' },
        ],
        { duration, easing },
      )
    })

    await Promise.allSettled(animations.map((animation) => animation.finished))
    isResizingCards.value = false
  },
  { flush: 'pre' },
)

// Close the edit view if the card is deleted or the board is cleared.
watch(editingCard, (card) => {
  if (!card && composer.value?.cardId) closeComposer()
})
</script>
