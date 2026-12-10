# Case Study: Extending the Retro Board

## Challenge

The retrospective workflow needed to support more than the initial three
boards without letting the board layout consume the full page. Participants
also needed to remove boards they no longer needed, without leaving their
cards behind.

## Requirements

- Add and delete boards while keeping the server authoritative.
- Confirm destructive deletion and remove cards associated with the deleted
  board.
- Support an empty state after deleting the final board.
- Limit board creation to 10 boards.
- Keep the add control compact and outside the final board.
- Show two rows in the board viewport, with additional rows available by
  scrolling and fewer columns at smaller viewport widths.

## Approach

The Vue `RetroBoard` component renders board rows based on viewport width and
emits the existing Socket.IO intent pattern for board changes. The add control
is a separate grid item after the final board; deletion uses the existing
confirmation modal.

The server handles `addColumn` and `deleteColumn`, applies room membership
checks, and broadcasts `updateBoard`. Pure board logic enforces the shared
10-board limit, removes cards with their board, and resets reveal state when
the final board is removed. The shared defaults module keeps the client and
server aligned on the limit and initial boards.

The desktop layout uses three boards per row at widths of 1024 px and above,
two per row from 640 px, and one per row below 640 px. Two rows fit in the
available board area; further rows scroll.

## Outcome

Participants can add boards up to the limit, delete any board after
confirmation, and continue from an empty board state if they remove the last
one. Deleting a board removes its cards from the room's shared state. Tests
cover the UI controls and socket payloads, the server handler, the deletion
logic, the board limit, and the shared defaults.

Validation recorded for the implementation: 211 client tests, 86 server tests,
and 18 shared tests passed; the client production build and Prettier also
passed. No usage or performance metrics were collected, so the outcome is
limited to functional verification.

## Operational Note

Room and board state is in memory, not persisted. Restarting the backend clears
active rooms, so use care when restarting a server during a live retrospective.
