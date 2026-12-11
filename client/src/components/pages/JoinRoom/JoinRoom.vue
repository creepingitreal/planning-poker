<template>
  <section>
    <div class="join-room">
      <header class="join-brand">
        <BrandLogo class="icon xlarge fill-current text-current" />
        <p class="join-welcome">{{ brand.welcome }}</p>
      </header>

      <div class="section-title">
        <h1 class="title">
          {{ roomId ? roomName || 'Join Session' : 'Join or start a session' }}
        </h1>

        <div v-if="!roomId" class="join-field">
          <label for="session-name">Session name</label>
          <input
            id="session-name"
            v-model="roomNameInput"
            placeholder="Sprint Name"
            @keyup.enter="createRoom"
          />
        </div>

        <div class="join-field">
          <label for="participant-name">Your name *</label>
          <input
            id="participant-name"
            v-model="name"
            type="text"
            placeholder="Username *"
            autocomplete="given-name"
            @keyup.enter="roomId ? joinRoom() : createRoom()"
          />
        </div>
      </div>

      <div class="button-section">
        <div v-if="!roomId" class="container-create-btn">
          <input
            id="invite-only"
            type="checkbox"
            v-model="locked"
            class="checkbox"
          />
          <label for="invite-only"> Invite-only </label>
          <p v-if="locked" class="text-small confirmation-text">
            By checking this box, only users with the share link will be able to
            join the session
          </p>
          <button @click="createRoom" class="accent">Start Session</button>
        </div>
        <button @click="joinRoom">Join</button>
      </div>
    </div>
  </section>
</template>

<script setup>
import socket from '../../../js/socket.js'
import './join-room.css'
import BrandLogo from '@brand/logo.svg?component'
import { onMounted, onUnmounted, ref } from 'vue'
import { randomNameGenerator } from '../../../js/generators.js'
import { useRouter } from 'vue-router'
import { setCurrentRoom, TOOLS } from '../../../js/roomNav.js'
import { showMessage } from '../../../js/messages.js'
import { removeSession, saveSession } from '../../../js/session.js'
import { brand } from '../../../brand/index.js'

const router = useRouter()

// Invite links land here on "/" with the session to join kept in history state.
const invite = router.options.history.state ?? {}
const roomId = ref(invite.inviteRoomId || '')
let inviteTool = invite.inviteTool
const roomName = ref('')

const name = ref('')
const roomNameInput = ref('')
const locked = ref(false)
const joinRoom = () => {
  if (!name.value) {
    showMessage('Please enter your name', { variant: 'warning' })
    return
  }

  if (!roomId.value && !roomNameInput.value) {
    showMessage('Please enter a session name', { variant: 'warning' })
    return
  }

  socket.emit('joinRoom', {
    room: {
      roomId: roomId.value,
      roomName: roomId.value ? '' : roomNameInput.value,
    },
    user: name.value,
  })
}

const createRoom = () => {
  if (!name.value) {
    showMessage('Please enter your name', { variant: 'warning' })
    return
  }

  // The server generates the room ID and returns it in roomJoined.
  socket.emit('createRoom', {
    room: {
      roomName: roomNameInput.value || randomNameGenerator(),
      locked: locked.value,
    },
    user: name.value,
  })

  locked.value = false
}

const handleRoomJoined = ({ roomId, roomName, sessionToken }) => {
  saveSession({ roomId, roomName }, name.value, sessionToken)
  setCurrentRoom(roomId, roomName)

  const tool = inviteTool
  if (TOOLS.includes(tool)) {
    router.push({ path: `/room/${roomId}`, query: { tool } })
    return
  }

  router.push('/dashboard')
}

const handleRoomError = ({ message }) => {
  if (message.includes('Session not found')) {
    removeSession(roomId.value)
    roomId.value = ''
    roomName.value = ''
    inviteTool = ''
    router.replace({ path: '/', force: true })
  }
  showMessage(message, { variant: 'error' })
}

const handleRoomNameResolved = ({ roomName: resolvedName, error }) => {
  if (!error) {
    roomName.value = resolvedName
  }
}

socket.on('roomJoined', handleRoomJoined)
socket.on('roomError', handleRoomError)
socket.on('roomNameResolved', handleRoomNameResolved)

onMounted(() => {
  if (roomId.value) {
    socket.emit('getRoomName', roomId.value)
  }
})

onUnmounted(() => {
  socket.off('roomJoined', handleRoomJoined)
  socket.off('roomError', handleRoomError)
  socket.off('roomNameResolved', handleRoomNameResolved)
})
</script>
