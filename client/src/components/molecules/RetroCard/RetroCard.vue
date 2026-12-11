<template>
  <component
    :is="as"
    ref="cardElement"
    class="retro-card"
    :class="{
      'retro-card-hidden': hidden,
      'retro-card-row': row,
    }"
    :style="retroCardStyle"
    :draggable="draggable ? 'true' : null"
    @dragstart="emit('drag-start', $event)"
    @dragover.prevent="emit('drag-over', $event)"
    @dragleave="emit('drag-leave', $event)"
    @drop.prevent="emit('drop', $event)"
    @dragend="emit('drag-end', $event)"
    @click="emit('activate', $event)"
  >
    <div v-if="iconButtons.length" class="card-actions">
      <button
        v-for="button in iconButtons"
        :key="button.name"
        type="button"
        class="icon-only card-icon-btn"
        :class="button.class"
        @click="handleIconClick(button.name)"
        :aria-label="button.label"
        :title="button.title"
      >
        <Icon
          v-if="button.iconName"
          :name="button.iconName"
          class-name="card-icon-svg"
          :is-icon="false"
          aria-hidden="true"
        />
        <template v-else>{{ button.icon }}</template>
      </button>
    </div>

    <slot />

    <div v-if="showLike || $slots.footerAction" class="card-footer-controls">
      <slot name="footer-action" />
      <div v-if="showLike" class="card-like-controls">
        <button
          v-if="myLikes > 0"
          type="button"
          class="card-unlike-button"
          aria-label="Remove one of your likes"
          title="Remove one of your likes"
          @click="unlikeCard"
        >
          <span aria-hidden="true">♡</span>
        </button>
        <button
          type="button"
          class="card-like-button"
          :class="{ liked: myLikes > 0 }"
          :aria-label="likeLabel"
          :title="likeLabel"
          @click="likeCard"
        >
          <span class="card-like-heart" aria-hidden="true">{{
            myLikes > 0 ? '♥' : '♡'
          }}</span>
          <span>{{ likes }}</span>
        </button>
      </div>
    </div>
  </component>
</template>

<script setup>
import { computed, ref } from 'vue'
import Icon from '../../atoms/Icon/Icon.vue'
import { getContrastingTextColour } from '../../../../../shared/colourAllocation.mjs'
import './retro-card.css'

const props = defineProps({
  as: {
    type: String,
    default: 'div',
  },
  color: {
    type: String,
    default: null,
  },
  hidden: {
    type: Boolean,
    default: false,
  },
  iconButtons: {
    type: Array,
    default: () => [],
  },
  row: {
    type: Boolean,
    default: false,
  },
  likes: {
    type: Number,
    default: 0,
  },
  myLikes: {
    type: Number,
    default: 0,
  },
  showLike: {
    type: Boolean,
    default: true,
  },
  draggable: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits([
  'icon-click',
  'like',
  'unlike',
  'drag-start',
  'drag-over',
  'drag-leave',
  'drop',
  'drag-end',
  'activate',
])

const cardElement = ref(null)

const handleIconClick = (buttonName) => {
  emit('icon-click', buttonName)
}

const likeCard = () => {
  if (!props.showLike || props.hidden) return
  emit('like')
}

const unlikeCard = () => {
  if (!props.showLike || props.hidden || props.myLikes <= 0) return
  emit('unlike')
}

const likeLabel = computed(() => {
  if (!props.myLikes) return 'Like card'
  return `Like card again (you liked ${props.myLikes} ${props.myLikes === 1 ? 'time' : 'times'})`
})

const retroCardStyle = computed(() => {
  if (!props.color) return {}

  return {
    backgroundColor: props.color,
    '--retro-card-border-color': props.color,
    color: getContrastingTextColour(props.color),
  }
})

defineExpose({
  cardElement,
})
</script>
