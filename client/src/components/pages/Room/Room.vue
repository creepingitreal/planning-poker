<template>
  <section>
    <Transition name="room-fade">
      <section
        v-if="joined"
        class="room"
        :class="{ retro: activeTool === 'retro' }"
      >
        <Transition name="tool-fade">
          <RetroBoard
            v-show="activeTool === 'retro'"
            class="full-width-section"
            :room="room"
            :players="players"
            :board="board"
            :timer="timer"
            @start-timer="startTimer"
            @pause-timer="pauseTimer"
            @reset-timer="resetTimer"
            @set-timer="setTimer"
          />
        </Transition>
        <Transition name="tool-fade">
          <GameBoard
            v-show="activeTool === 'poker'"
            :room="room"
            :players="players"
            :revealed="pokerRevealed"
          />
        </Transition>
        <Transition name="tool-fade">
          <SpinTheWheel
            v-show="activeTool === 'wheel'"
            :players="players"
            :manual-names="wheelManualNames"
          />
        </Transition>
      </section>
    </Transition>
  </section>
</template>

<script setup>
import GameBoard from '../../organisms/Poker/Poker.vue'
import RetroBoard from '../../organisms/RetroBoard/RetroBoard.vue'
import SpinTheWheel from '../../organisms/SpinTheWheel/SpinTheWheel.vue'
import './room.css'
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  activeTool,
  roomPlayers,
  wheelManualNames,
  restoreActiveTool,
  persistActiveTool,
  setCurrentRoom,
  TOOLS,
} from '../../../js/roomNav.js'
import socket from '../../../js/socket.js'
import { showMessage } from '../../../js/messages.js'
import { loadSession, removeSession, saveSession } from '../../../js/session.js'
import {
  defaultRetroColumns,
  newRetroTimer,
} from '../../../../../shared/retroDefaults.mjs'

const route = useRoute()
const router = useRouter()

const joined = ref(false)
// True between sending joinRoom and the server's reply, so an error in that
// window is treated as a failed (re)join rather than a failed action.
let awaitingJoin = false
const name = ref('')
const room = ref({
  roomId: route.params.roomId,
  roomName: '',
})
const players = roomPlayers
const pokerRevealed = ref(false)
const createEmptyBoard = () => ({
  columns: defaultRetroColumns(),
  cards: [],
  revealed: false,
})
const board = ref(createEmptyBoard())
const timer = ref(newRetroTimer())

const syncToolQuery = (tool) => {
  if (!joined.value || route.query.tool === tool) return
  router.replace({ query: { ...route.query, tool } })
}

const activateRoom = () => {
  restoreActiveTool(room.value.roomId, route.query.tool)
  persistActiveTool(room.value.roomId)
  syncToolQuery(activeTool.value)
}

watch(activeTool, syncToolQuery)
watch(
  () => route.query.tool,
  (tool) => {
    if (joined.value && TOOLS.includes(tool)) activeTool.value = tool
  },
)

const startTimer = () => {
  socket.emit('startTimer', { roomId: room.value.roomId })
}

const pauseTimer = () => {
  socket.emit('pauseTimer', { roomId: room.value.roomId })
}

const resetTimer = () => {
  socket.emit('resetTimer', { roomId: room.value.roomId })
}

const setTimer = (duration) => {
  socket.emit('resetTimer', { roomId: room.value.roomId, duration })
}

const handleRoomJoined = ({ roomId, roomName, sessionToken }) => {
  room.value.roomId = roomId
  room.value.roomName = roomName

  saveSession(room.value, name.value, sessionToken)
  setCurrentRoom(roomId, roomName)

  awaitingJoin = false
  joined.value = true
  activateRoom()
}

const redirectToJoin = () => {
  const inviteTool = TOOLS.includes(route.query.tool) ? route.query.tool : ''
  router.replace({
    path: '/',
    state: { inviteRoomId: route.params.roomId, inviteTool },
  })
}

const handleRoomError = ({ message }) => {
  showMessage(message, { variant: 'error' })

  if (!joined.value || awaitingJoin) {
    awaitingJoin = false
    removeSession(route.params.roomId)
    redirectToJoin()
  }
}

const handleUpdateRoom = ({ roomName, revealed }) => {
  if (roomName) room.value.roomName = roomName
  if (typeof revealed === 'boolean') pokerRevealed.value = revealed
}

const handleUpdateBoard = ({ board: boardData }) => {
  board.value = boardData ?? createEmptyBoard()
}

const handleUpdateTimer = ({ timer: timerData }) => {
  if (timerData) timer.value = timerData
}

socket.on('roomJoined', handleRoomJoined)
socket.on('roomError', handleRoomError)
socket.on('updateRoom', handleUpdateRoom)
socket.on('updateBoard', handleUpdateBoard)
socket.on('updateTimer', handleUpdateTimer)

const joinSavedSession = () => {
  const session = loadSession(route.params.roomId)

  if (!session) {
    redirectToJoin()
    return
  }

  room.value = session.room
  name.value = session.name
  awaitingJoin = true
  socket.emit('joinRoom', {
    room: session.room,
    user: session.name,
    sessionToken: session.sessionToken,
  })
}

// A reconnect gives the socket a new ID that the server doesn't know, so
// rejoin with the saved session token to take back the same seat.
socket.io.on('reconnect', joinSavedSession)

onMounted(joinSavedSession)

onUnmounted(() => {
  socket.io.off('reconnect', joinSavedSession)
  socket.off('roomJoined', handleRoomJoined)
  socket.off('roomError', handleRoomError)
  socket.off('updateRoom', handleUpdateRoom)
  socket.off('updateBoard', handleUpdateBoard)
  socket.off('updateTimer', handleUpdateTimer)
})
</script>
