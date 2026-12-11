<template>
  <div class="action-item-owner" @click.stop>
    <Transition name="owner-control">
      <div
        v-if="!assignee"
        class="owner-control"
        :class="{ 'owner-control-open': isOpen }"
      >
        <button
          ref="triggerButton"
          type="button"
          class="icon-only owner-trigger"
          :class="{ 'is-active': isOpen }"
          :aria-label="`Assign owner for ${cardLabel}`"
          :aria-expanded="isOpen"
          :aria-controls="listboxId"
          :title="`Assign owner for ${cardLabel}`"
          @pointerdown="preservePickerFocus"
          @click.stop="togglePicker"
        >
          <Icon
            name="assign-owner-icon"
            class-name="owner-trigger-icon"
            :is-icon="false"
            aria-hidden="true"
            focusable="false"
          />
        </button>
        <Transition name="owner-control">
          <div v-if="isOpen" key="picker" class="owner-picker">
            <input
              :id="inputId"
              ref="comboboxInput"
              type="text"
              role="combobox"
              aria-autocomplete="list"
              :aria-label="`Assign owner for ${cardLabel}`"
              :aria-controls="listboxId"
              :aria-expanded="true"
              :aria-activedescendant="
                assigneeOptions.length ? optionId(activeOptionIndex) : undefined
              "
              :value="searchQuery"
              maxlength="40"
              autocomplete="off"
              placeholder="Search names"
              @click.stop
              @input="updateSearchQuery"
              @keydown.stop="handleKeydown"
              @blur="closePicker()"
            />
            <Transition name="owner-options">
              <ul
                v-if="isOpen"
                :id="listboxId"
                class="owner-options"
                role="listbox"
              >
                <li
                  v-for="(option, index) in assigneeOptions"
                  :id="optionId(index)"
                  :key="option.key"
                  class="owner-option"
                  role="option"
                  :aria-selected="activeOptionIndex === index"
                  @pointerdown.prevent
                  @click.stop="selectOption(option)"
                >
                  {{ option.label }}
                </li>
              </ul>
            </Transition>
          </div>
        </Transition>
      </div>
    </Transition>
    <span
      v-if="assignee && !isOpen"
      class="owner-label"
      :title="`Assigned to: ${assignee}`"
    >
     Assigned: {{ assignee.toUpperCase() }}
    </span>
    <button
      v-if="assignee && !isOpen"
      type="button"
      class="icon-only owner-unassign"
      :aria-label="`Unassign owner for ${cardLabel}`"
      :title="`Unassign owner for ${cardLabel}`"
      @click.stop="emit('assign', null)"
    >
      <Icon
        name="close-icon"
        class-name="owner-unassign-icon"
        :is-icon="false"
        aria-hidden="true"
        focusable="false"
      />
    </button>
  </div>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import Icon from '../../atoms/Icon/Icon.vue'
import './action-item-assignee.css'

const props = defineProps({
  cardId: {
    type: String,
    required: true,
  },
  cardText: {
    type: String,
    required: true,
  },
  assignee: {
    type: String,
    default: null,
  },
  participants: {
    type: Array,
    default: () => [],
  },
})

const emit = defineEmits(['assign'])
const isOpen = ref(false)
const searchQuery = ref('')
const activeOptionIndex = ref(0)
const triggerButton = ref(null)
const comboboxInput = ref(null)
const cardLabel = computed(() => props.cardText || 'action item')
const inputId = computed(() => `assignee-input-${props.cardId}`)
const listboxId = computed(() => `assignee-options-${props.cardId}`)

const assigneeOptions = computed(() => {
  const query = searchQuery.value.trim()
  const normalisedQuery = query.toLocaleLowerCase()
  const participants = props.participants
    .filter(
      (participant) =>
        typeof participant?.name === 'string' && participant.name.trim(),
    )
    .map((participant) => ({
      key: `participant-${participant.id}-${participant.name}`,
      label: participant.name.trim(),
      value: participant.name.trim(),
    }))
  const matchingParticipants = participants.filter((participant) =>
    participant.label.toLocaleLowerCase().includes(normalisedQuery),
  )
  const hasExactMatch = participants.some(
    (participant) =>
      participant.label.toLocaleLowerCase() === normalisedQuery &&
      normalisedQuery,
  )

  if (query && !hasExactMatch) {
    matchingParticipants.push({
      key: `custom-${query}`,
      label: `Assign to ${query}`,
      value: query,
    })
  }

  return [
    ...matchingParticipants,
  ]
})

const optionId = (index) => `${listboxId.value}-option-${index}`

const openPicker = () => {
  isOpen.value = true
  searchQuery.value = ''
  activeOptionIndex.value = 0
  void nextTick(() => comboboxInput.value?.focus())
}

const togglePicker = () => {
  if (isOpen.value) {
    closePicker(true)
    return
  }
  openPicker()
}

const preservePickerFocus = (event) => {
  if (isOpen.value) event.preventDefault()
}

const closePicker = (restoreFocus = false) => {
  isOpen.value = false
  searchQuery.value = ''
  activeOptionIndex.value = 0
  if (restoreFocus) nextTick(() => triggerButton.value?.focus())
}

const updateSearchQuery = (event) => {
  searchQuery.value = event.target.value
  activeOptionIndex.value = 0
}

const selectOption = (option) => {
  emit('assign', option.value)
  closePicker(true)
}

const handleKeydown = (event) => {
  const optionCount = assigneeOptions.value.length
  if (event.key === 'ArrowDown' && optionCount) {
    event.preventDefault()
    activeOptionIndex.value = (activeOptionIndex.value + 1) % optionCount
  } else if (event.key === 'ArrowUp' && optionCount) {
    event.preventDefault()
    activeOptionIndex.value =
      (activeOptionIndex.value - 1 + optionCount) % optionCount
  } else if (event.key === 'Enter' && optionCount) {
    event.preventDefault()
    selectOption(assigneeOptions.value[activeOptionIndex.value])
  } else if (event.key === 'Escape') {
    event.preventDefault()
    closePicker(true)
  }
}
</script>
