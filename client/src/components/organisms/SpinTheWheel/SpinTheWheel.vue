<template>
  <section class="wheel-tool">
    <div class="wheel-winner" aria-live="polite">
      <Transition name="wheel-winner">
        <p v-if="winnerResult" class="wheel-winner-badge">
          {{ winnerResult.text }} wins!
        </p>
      </Transition>
    </div>
    <VueWheelSpinner
      ref="spinner"
      :slices="slices"
      :slice-font-style="sliceFontStyle"
      :slice-text-position="sliceTextPosition"
      :winner-index="safeWinnerIndex"
      :sounds="silentSounds"
      :cursor-angle="cursorAngle"
      :cursor-position="cursorPosition"
      :cursor-distance="cursorDistance"
      @spin-start="onSpinStart"
      @spin-end="onSpinEnd"
    >
      <template #default>
        <button
          class="spin-button"
          :disabled="isSpinning || !participantNames.length"
          @click="handleSpinButtonClick"
        >
          <Icon name="arrow-icon" class="spinner-arrow" />
        </button>
      </template>
    </VueWheelSpinner>
  </section>
</template>

<script>
import VueWheelSpinner from 'vue-wheel-spinner'
import { getContrastingTextColour } from '../../../../../shared/colourAllocation.mjs'
import { allocateRoomParticipantColours } from '../../../js/roomNav.js'
import './spin-the-wheel.css'

export default {
  components: {
    VueWheelSpinner,
  },
  props: {
    players: {
      type: Object,
      default: () => ({}),
    },
    manualNames: {
      type: Array,
      default: () => [],
    },
  },
  data() {
    return {
      winnerResult: null,
      sliceFontStyle: 'bold 16px sans-serif',
      sliceTextPosition: 'edge',
      isSpinning: false,
      defaultWinner: 0,
      // The centre arrow points straight down (canvas angles run clockwise
      // from the right).
      cursorAngle: 90,
      cursorPosition: 'edge',
      cursorDistance: 0,
      silentSounds: {
        spinning: null,
        won: null,
      },
      resizeObserver: null,
      // Names don't fit in narrow slices, so small screens show colours only.
      showSliceNames: true,
      sliceNameQuery: null,
    }
  },
  computed: {
    onlineNames() {
      return Object.values(this.players)
        .map((player) => player.user)
        .filter(Boolean)
    },
    participantNames() {
      return [...new Set([...this.onlineNames, ...this.manualNames])]
    },
    assignedColors() {
      return Object.values(this.players).reduce((colors, player) => {
        if (player.user && player.color) colors[player.user] = player.color
        return colors
      }, {})
    },
    participantColors() {
      return allocateRoomParticipantColours(
        this.participantNames,
        this.assignedColors,
      )
    },
    slices() {
      return this.participantNames.map((name) => ({
        color: this.participantColors[name],
        text: this.showSliceNames ? name : '',
        textColor: getContrastingTextColour(this.participantColors[name]),
      }))
    },
    safeWinnerIndex() {
      return Math.min(this.defaultWinner, Math.max(0, this.slices.length - 1))
    },
  },
  methods: {
    handleSpinButtonClick() {
      this.spinFor(Math.floor(Math.random() * this.slices.length))
    },
    spinFor(index) {
      this.defaultWinner = index
      this.$refs.spinner.spinWheel(this.safeWinnerIndex)
    },
    onSpinStart() {
      this.winnerResult = null
      this.isSpinning = true
    },
    onSpinEnd(reportedIndex) {
      this.isSpinning = false
      const index = this.getLandedSliceIndex() ?? reportedIndex
      const name = this.participantNames[index]
      this.winnerResult = name ? { text: name } : null
    },
    // The spinner always reports the index it was asked for, and its landing
    // maths drifts after the first spin, so read the slice that actually
    // stopped under the arrow from the canvas rotation.
    getLandedSliceIndex() {
      const canvas = this.$refs.spinner?.$el?.querySelector?.('canvas')
      const match = canvas?.style.transform.match(/(-?[\d.]+)deg/)
      const count = this.participantNames.length
      if (!match || !count) return null
      const pointerOnWheel =
        (((this.cursorAngle - Number(match[1])) % 360) + 360) % 360
      return Math.floor(pointerOnWheel / (360 / count)) % count
    },
    updateSliceNames(event) {
      this.showSliceNames = event.matches
    },
  },
  mounted() {
    this.sliceNameQuery = window.matchMedia?.('(min-width: 640px)') ?? null
    if (this.sliceNameQuery) {
      this.showSliceNames = this.sliceNameQuery.matches
      this.sliceNameQuery.addEventListener('change', this.updateSliceNames)
    }
    const styles = getComputedStyle(this.$el)
    const font =
      styles.getPropertyValue('--font-wheel').trim() ||
      styles.fontFamily ||
      'sans-serif'
    this.sliceFontStyle = `bold 16px ${font}`
    document.fonts?.ready.then(() => this.$refs.spinner?.drawWheel())
    this.resizeObserver = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) {
        this.$refs.spinner.drawWheel()
      }
    })
    this.resizeObserver.observe(this.$el)
  },
  beforeUnmount() {
    this.resizeObserver?.disconnect()
    this.sliceNameQuery?.removeEventListener('change', this.updateSliceNames)
  },
}
</script>
