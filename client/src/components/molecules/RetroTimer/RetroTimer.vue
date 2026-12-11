<template>
  <div class="retro-timer">
    <button
      class="icon-only icon-btn-timer"
      @click="emit('start')"
      :disabled="timer.running || timer.remaining <= 0"
      aria-label="Start timer"
      title="Start"
    >
      ▶
    </button>
    <button
      class="icon-only icon-btn-timer"
      @click="emit('pause')"
      :disabled="!timer.running"
      aria-label="Pause timer"
      title="Pause"
    >
      ⏸
    </button>
    <button
      class="icon-only icon-btn-timer"
      @click="emit('reset')"
      aria-label="Reset timer"
      title="Reset"
    >
      ↺
    </button>
    <input
      v-if="isEditing"
      ref="durationInput"
      v-model="durationText"
      class="timer-display timer-input"
      type="text"
      inputmode="numeric"
      maxlength="5"
      placeholder="mm:ss"
      aria-label="Timer duration in minutes and seconds"
      @keydown.enter.prevent="commitEdit"
      @keydown.esc.prevent="cancelEdit"
      @blur="commitEdit"
    />
    <button
      v-else
      class="timer-display timer-edit-btn"
      :disabled="timer.running"
      :aria-label="`Edit timer duration, current time ${formattedTime}`"
      :title="timer.running ? 'Pause to edit the time' : 'Set time'"
      @click="startEdit"
    >
      {{ formattedTime }}
    </button>
  </div>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import { MAX_TIMER_DURATION } from '../../../../../shared/retroDefaults.mjs'
import './retro-timer.css'

const props = defineProps({
  timer: {
    type: Object,
    required: true,
  },
})

const emit = defineEmits(['start', 'pause', 'reset', 'set'])

const isEditing = ref(false)
const durationText = ref('')
const durationInput = ref(null)

const formattedTime = computed(() => {
  const total = Math.max(0, props.timer.remaining ?? 0)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
})

// Accepts "m", "mm", "m:ss" or "mm:ss"; a bare number is treated as minutes.
const parseDuration = (text) => {
  const match = /^\s*(\d{1,2})(?::([0-5]\d))?\s*$/.exec(text ?? '')
  if (!match) return null

  const total = Number(match[1]) * 60 + Number(match[2] ?? 0)
  return total > 0 && total <= MAX_TIMER_DURATION ? total : null
}

const startEdit = async () => {
  if (props.timer.running) return
  durationText.value = formattedTime.value
  isEditing.value = true
  await nextTick()
  durationInput.value?.focus()
  durationInput.value?.select()
}

const cancelEdit = () => {
  isEditing.value = false
}

const commitEdit = () => {
  if (!isEditing.value) return
  isEditing.value = false

  const duration = parseDuration(durationText.value)
  if (duration !== null) emit('set', duration)
}
</script>
