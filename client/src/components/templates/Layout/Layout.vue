<template>
  <div>
    <Transition name="chrome-fade">
      <SidePanel
        v-if="inSession"
        :players="roomPlayers"
        :allow-manual="activeTool === 'wheel'"
        :manual-names-arr="wheelManualNames"
        :active-tool="selectedTool"
        @update:manual-names-arr="updateWheelManualNames"
        @select-tool="selectTool"
      />
    </Transition>
    <div class="app-frame">
      <div class="app-frame-content">
        <Transition name="chrome-fade">
          <NavBar
            v-if="inSession"
            :room-id="currentRoom.roomId"
            :room-name="currentRoom.roomName"
            :active-tool="activeTool"
            :is-room-route="isRoomRoute"
          />
        </Transition>
        <main>
          <RouterView v-slot="{ Component }">
            <Transition name="page" mode="out-in">
              <component :is="Component" />
            </Transition>
          </RouterView>
        </main>
      </div>
    </div>
  </div>
</template>

<script setup>
import NavBar from '../../organisms/NavBar/NavBar.vue'
import SidePanel from '../../organisms/SidePanel/SidePanel.vue'
import { computed, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import socket from '../../../../socket.js'
import './layout.css'
import {
  activeTool,
  currentRoom,
  roomPlayers,
  wheelManualNames,
} from '../../../js/roomNav.js'

const route = useRoute()
const router = useRouter()

const isRoomRoute = computed(() => route.path.startsWith('/room/'))
// The join screen ("/") never shows session chrome, even if a session is still
// remembered from earlier in the tab.
const inSession = computed(
  () => !!currentRoom.value.roomId && route.path !== '/',
)
const selectedTool = computed(() => (isRoomRoute.value ? activeTool.value : ''))

const selectTool = (tool) => {
  if (isRoomRoute.value) {
    activeTool.value = tool
    return
  }

  router.push({ path: `/room/${currentRoom.value.roomId}`, query: { tool } })
}

const handleUpdateRoom = ({ players = {} }) => {
  roomPlayers.value = players
}

const updateWheelManualNames = (names) => {
  wheelManualNames.value = names
}

socket.on('updateRoom', handleUpdateRoom)
onUnmounted(() => socket.off('updateRoom', handleUpdateRoom))
</script>
