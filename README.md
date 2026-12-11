# Planning Poker

[![CI](https://github.com/creepingitreal/planning-poker/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/creepingitreal/planning-poker/actions/workflows/ci.yml)
![Node 22](https://img.shields.io/badge/node-22-339933?logo=node.js&logoColor=white)
![Vue 3](https://img.shields.io/badge/vue-3-4FC08D?logo=vue.js&logoColor=white)
![Coverage gate 80%](https://img.shields.io/badge/coverage%20gate-80%25-brightgreen)

A real-time collaboration app for agile teams, with Planning Poker, Retro Board,
and Spin the Wheel tools. Built with Vue 3 on the frontend and a Node.js/Socket.IO
server on the backend.

---

## Features

- **Start or join sessions** – Start a named session or join an existing one by session name.
- **Invite-only sessions** – Lock a session so that only users with the share link can join.
- **Share link** – Copy a direct invite link to your clipboard and send it to teammates.
- **Real-time voting** – All connected players see votes update live via WebSockets.
- **Fibonacci voting scale** – Vote with standard story-point values: 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, or ?.
- **Reveal / hide votes** – Reveal all votes simultaneously to avoid anchoring bias, then hide them again.
- **Clear votes** – Reset all votes to begin a new round.
- **Session persistence** – Your session is saved for 24 hours so you can rejoin a session after a page refresh.
- **Collaborative retrospectives** – Share a live retro board, reveal cards together, and use the built-in timer.
- **Flexible retro boards** – Add up to 10 boards, or delete a board after confirmation; deleting a board also deletes its cards.
- **Retro card stacks** – Group revealed cards with drag and drop, click any card in a stack to bring it to the front, and unstack by dragging back onto the board.
- **Action item ownership** – Assign revealed Action Items cards to a participant or a custom name; Action Items cannot be stacked.
- **Responsive retro layout** – Up to three boards fill a full-height row on wide screens; adding a fourth wraps boards into shorter rows. Smaller screens use fewer columns.

---

## Tech Stack

| Layer            | Technology                    |
| ---------------- | ----------------------------- |
| Frontend         | Vue 3 (Composition API), Vite |
| Real-time        | Socket.IO (client & server)   |
| Backend          | Node.js, Express 5, Socket.IO |
| Containerisation | Docker, Docker Compose        |

---

## Project Structure

```
planning-poker/
├── client/          # Vue 3 frontend
│   ├── src/
│   │   ├── components/        # Atomic design: each component folder has .vue, .css, .spec.js
│   │   │   ├── atoms/         # Icon, Vote
│   │   │   ├── molecules/     # ButtonSection, RetroCard, ActionItemAssignee, RetroTimer, SubNav, SidePanelContent, MessageModal
│   │   │   ├── organisms/     # Poker, RetroBoard, SpinTheWheel, Users, NavBar, SidePanel
│   │   │   ├── templates/     # Layout (side panel, nav bar, router view)
│   │   │   └── pages/         # JoinRoom, Dashboard, Room (route components)
│   │   ├── router/            # Vue Router configuration
│   │   └── js/                # Client modules: Socket.IO instance, room state, name generator
├── shared/                    # Modules shared by the client and server
└── server/
    ├── retro.js               # Retro board and timer Socket.IO handlers
    ├── retroBoard.js          # Retro board and timer logic
    └── server.js              # Express + Socket.IO server
```

---

## Getting Started

### Custom Branding

Each folder in [client/src/brand/](client/src/brand/) is a complete brand (token
sheet, app name, logos, and favicon). Choose one at build time with the `BRAND`
environment variable, for example `BRAND=my-brand npm run build`; it defaults to
`scrumble`. Add a new folder to create your own brand without editing Vue components. See the
[rebranding guide](client/README.md#rebrand-your-fork) for the token contract,
asset requirements, and build steps.

### Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [Docker](https://www.docker.com/) (optional, for containerised setup)

### Local Development

Install the shared token-parsing dependencies from the repository root first:

```bash
npm install
```

**Server**

```bash
cd server
npm install
npm run dev        # starts with nodemon on port 8000
```

**Client**

```bash
cd client
npm install
npm run dev        # starts Vite dev server on port 5173
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### Docker

Run only the server in Docker (the client is served locally via Vite):

```bash
docker-compose up --build
```

The server will be available at `http://localhost:8000`.

---

## Environment Variables

| Variable          | Location | Default                 | Description                                   |
| ----------------- | -------- | ----------------------- | --------------------------------------------- |
| `PUBLIC_BASE_URL` | server   | `http://localhost:5173` | Base URL used to generate session share links |

---

## Usage

1. **Start a session** – Enter your name and click **Start Session**. A unique session name and ID are generated automatically.
2. **Invite teammates** – Click **Invite People** to copy the share link.
3. **Vote** – Each player clicks a card value to cast their vote.
4. **Reveal** – Click **Reveal Votes** to show all votes simultaneously.
5. **Next round** – Click **Clear Votes** to reset and start a new round.

### Retro Board

Open the Retro tool in a room to collaborate on the default **Went Well**,
**To Improve**, and **Action Items** boards. Use the small **Add board** button
after the final board to add boards, up to 10 total. Delete a board with its
delete button and confirm; the board and all its cards are removed. The final
board can also be deleted, after which the empty state lets you add boards again.

On revealed **Action Items** cards, use the owner icon to assign a room
participant or enter a custom name. The server broadcasts the assignment to
everyone in the room; use the unassign control to clear it. Action Items cards
cannot be stacked.

On wide screens, up to three boards share a full-height row; adding a fourth
wraps boards into shorter rows. The layout uses two columns from 640 px and one
below 640 px, with additional rows available by scrolling.

Once cards are revealed, drag a card onto another card in the same board to
stack them. The stack displays a stepped deck, with both side edges of the
underlying cards visible. Click a card (or focus it and press **F**) to bring it
to the front. Drag a stacked card onto empty space in its board to unstack it.
Only the top card shows likes. Deleting a card requires confirmation.

### Core Variables

| Variable          | Service | Example (Local Dev)     | Example (Split Deployment) | Purpose                                                     |
| ----------------- | ------- | ----------------------- | -------------------------- | ----------------------------------------------------------- |
| `VITE_SERVER_URL` | client  | `http://localhost:8000` | `https://api.example.com`  | Socket.IO/backend URL the frontend connects to.             |
| `CORS_ORIGIN`     | server  | `http://localhost:5173` | `https://app.example.com`  | Frontend origin allowed to call and connect to the backend. |
| `PUBLIC_BASE_URL` | server  | `http://localhost:5173` | `https://app.example.com`  | Frontend base URL used to generate session share links.     |

### Notes For Split Frontend/Backend Deployments

- `CORS_ORIGIN` controls who is allowed to connect to the backend.
- `PUBLIC_BASE_URL` is not for backend access control; it is used when generating share links shown to users.
- Split deployments often need two configuration passes because each service URL depends on the other.

Suggested first pass sequence:

1. Deploy backend and get backend URL.
2. Deploy frontend with `VITE_SERVER_URL` set to backend URL.
3. Update backend `CORS_ORIGIN` and `PUBLIC_BASE_URL` to frontend URL.
4. Redeploy backend.

---

## Socket Events

| Event              | Direction       | Description                                                              |
| ------------------ | --------------- | ------------------------------------------------------------------------ |
| `createRoom`       | Client → Server | Create a new room (the server generates the room ID)                     |
| `joinRoom`         | Client → Server | Join by ID (invite link) or by name; send `sessionToken` to rejoin       |
| `getRoomName`      | Client → Server | Resolve a room name from its ID                                          |
| `castVote`         | Client → Server | Submit a vote (must be a card from `shared/voteDeck.mjs`)                |
| `revealVotes`      | Client → Server | Show or hide votes for all players                                       |
| `clearVotes`       | Client → Server | Reset all votes in a room and hide them                                  |
| `roomJoined`       | Server → Client | Confirms the join with `roomId`, `roomName` and a private `sessionToken` |
| `updateRoom`       | Server → Client | Each player's room view; others' votes are `'hidden'` until `revealed`   |
| `roomNameResolved` | Server → Client | Returns the room name for a given ID                                     |
| `roomError`        | Server → Client | Reports a room-level error                                               |

### Retro Board and Timer Events

| Event               | Direction       | Description                                                          |
| ------------------- | --------------- | -------------------------------------------------------------------- |
| `addCard`           | Client → Server | Add a card to a board                                                |
| `editCard`          | Client → Server | Edit the participant's card                                          |
| `deleteCard`        | Client → Server | Delete the participant's card                                        |
| `likeCard`          | Client → Server | Add a like to a revealed card                                        |
| `unlikeCard`        | Client → Server | Remove one of the participant's likes                                |
| `assignCard`        | Client → Server | Assign or unassign a revealed Action Items card                      |
| `stackCard`         | Client → Server | Stack a revealed card on another card in the same board              |
| `unstackCard`       | Client → Server | Remove a card from its stack                                         |
| `bringCardToFront`  | Client → Server | Move a stacked card to the front                                     |
| `updateColumnTitle` | Client → Server | Rename a board                                                       |
| `addColumn`         | Client → Server | Add a board, up to the 10-board limit                                |
| `deleteColumn`      | Client → Server | Delete a board and its cards                                         |
| `revealCards`       | Client → Server | Reveal or hide retro cards                                           |
| `clearBoard`        | Client → Server | Clear cards and restore the default boards                           |
| `startTimer`        | Client → Server | Start the retro timer                                                |
| `pauseTimer`        | Client → Server | Pause the retro timer                                                |
| `resetTimer`        | Client → Server | Reset the retro timer, optionally setting a duration                 |
| `updateBoard`       | Server → Client | Send the participant-specific retro board state after a board change |
| `updateTimer`       | Server → Client | Send the current retro timer state                                   |
