# Handover: Retro Board Management

## Status

Retro board creation and deletion are implemented on `feat/retro-features`.
The feature is committed as `92f93ee` and the branch is pushed to both configured
remotes.

## Delivered behaviour

- Rooms start with **Went Well**, **To Improve**, and **Action Items** boards.
- Participants can add boards up to a total of 10.
- The add-board icon is a small control outside the final board; the empty state
  also allows adding a board after all boards have been deleted.
- Deleting any board, including the last one, requires confirmation and removes
  its cards.
- The board area displays two rows before scrolling. Rows contain three boards
  at widths of at least 1024 px, two from 640 px, and one below 640 px.

## Implementation map

- `client/src/components/organisms/RetroBoard/RetroBoard.vue` owns the add and
  delete controls and emits `addColumn` and `deleteColumn`.
- `client/src/components/organisms/RetroBoard/retro-board.css` defines the
  responsive grid, two-row viewport, and overflow scrolling.
- `server/retro.js` validates room membership and broadcasts board updates.
- `server/retroBoard.js` contains board operations, including the 10-board cap
  and removal of cards when their board is deleted.
- `shared/retroDefaults.mjs` defines the default boards and shared board limit.

The server is authoritative: clients emit intent, and participants receive
server-generated `updateBoard` state. Room data is held in memory; restarting
the server clears active rooms.

## Verification

The implementation was verified with the client test suite and production
build, server and shared tests, and Prettier. The recorded results were 211
client tests, 86 server tests, and 18 shared tests passing.

For local verification:

```sh
cd client && npm test && npm run build
node --test server/*.test.js
node --test shared/*.test.mjs
```

When testing server-side changes locally, confirm the client points to the
updated backend and restart that backend if it is still running older code.
