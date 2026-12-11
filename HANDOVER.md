# Handover: Retro Board Features

## Status

Board management, card stacking, and the latest layout refinements are
implemented on `feat/retro-features` and pushed to GitHub (`origin`). The latest
feature commits are `b835c54` and `4502879`.

## Delivered behaviour

- Rooms start with **Went Well**, **To Improve**, and **Action Items** boards.
- Participants can add boards up to a total of 10.
- The add-board icon is a small control outside the final board; the empty state
  also allows adding a board after all boards have been deleted.
- Deleting any board, including the last one, requires confirmation and removes
  its cards.
- On wide screens, up to three boards fill one full-height row; a fourth or
  later board causes rows to use reduced height. Narrow screens use two columns
  from 640 px and one below 640 px.
- Once revealed, cards can be stacked by dragging onto a card in the same
  board. Each higher card is inset on both sides, and the exposed layers remain
  clickable. Clicking a card (or pressing `F` when focused) brings it to the
  front; dragging it onto empty space in its board un-stacks it.
- Only the front card in a stack shows likes. Deleting a card requires compact
  confirmation.

## Implementation map

- `client/src/components/organisms/RetroBoard/RetroBoard.vue` owns the add and
  delete controls, stack interactions, and emits the corresponding socket
  intents (`addColumn`, `deleteColumn`, `stackCard`, `unstackCard`, and
  `bringCardToFront`).
- `client/src/components/organisms/RetroBoard/retro-board.css` defines the
  responsive grid, deck layers, hover/focus feedback, and overflow scrolling.
- `server/retro.js` validates room membership and broadcasts board updates.
- `server/retroBoard.js` contains board operations, including the 10-board cap
  and removal of cards when their board is deleted.
- `shared/retroDefaults.mjs` defines the default boards and shared board limit.

The server is authoritative: clients emit intent, and participants receive
server-generated `updateBoard` state. Room data is held in memory; restarting
the server clears active rooms.

## Planned follow-up

These are proposed enhancements and are not implemented yet:

- **Refresh the dashboard design.** Revisit the dashboard icons and visual
  style; the current icons feel generic and AI-generated.
- **Expand a revealed board.** Let participants click a board after cards are
  revealed to open it in a modal over the retro content, with a backdrop, so
  they can inspect all cards on that board.
- **Suggest board names.** When adding a board, show selectable suggested names,
  including **Went Well**, **To Improve**, and **Action Items**. Keep an
  **Action Items** board available for the AI enhancements below.
- **Summarise the retro with AI.** Add a **Summarise Retro Session** action.
  Show the result in a box above the boards, with an icon-only copy button. The
  summary should cover highs and lows and list action items with owners,
  grouped by owner.
- **Suggest action items with AI.** In the **Action Items** board, provide a
  **Suggest Items** action when at least two cards are stacked. Show relevant
  suggestions, or **No action items identified** when none are found. Let
  participants select individual suggestions or all suggestions, then accept
  them to add the selected items to the board. After items are added, show a
  fading toast prompting participants to assign responsibility.

AI provider, privacy/data handling, and error/loading behaviour still need to
be decided before implementation.

## Verification

The latest UI changes passed all 218 client tests, the production build, and
Prettier. The server-authoritative stack operations passed the 92-test server
suite when implemented.

For local verification:

```sh
cd client && npm test && npm run build
node --test server/*.test.js
node --test shared/*.test.mjs
```

When testing server-side changes locally, confirm the client points to the
updated backend and restart that backend if it is still running older code.
