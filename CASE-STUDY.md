# Case Study: Growing the Retro Board

## Challenge

The retrospective needed to grow beyond its three default boards while keeping
the layout useful. Participants also needed a clear way to group related
sentiments without losing access to stacked cards, and to assign ownership of
follow-up actions.

## Requirements

- Add boards up to the shared 10-board limit, and allow deleting any board,
  including the last one.
- Confirm destructive board and card deletion; remove a board's cards with it.
- Keep server-owned board and stack state authoritative across participants.
- Allow revealed cards to be stacked, unstacked, and reordered without hiding
  the cards behind the top layer.
- Allow revealed Action Items cards to be assigned and unassigned, while
  preventing them from being stacked.
- Keep the board area responsive and preserve scrollable rows on smaller screens.

## Approach

The Vue `RetroBoard` component emits intent through Socket.IO and renders the
server's broadcast state. The add control sits after the final board; board and
card deletion require confirmation.

Pure server board logic validates stack, unstack, and bring-to-front operations.
The socket handlers check room participation and broadcast `updateBoard`, so
clients do not maintain a separate optimistic stack order. Cards use shared
grid cells and progressively inset widths: each layer above is narrower and
offset inward on both sides, leaving exposed edges available for interaction.
Only the top card shows likes. A dedicated owner picker lets participants
assign revealed Action Items to a room participant or custom name. The server
validates the assignment and broadcasts the authoritative state; Action Items
are excluded from stack operations.

The board layout uses three columns on wide screens, two from 640 px, and one
below 640 px. Up to three boards fill a full-height row on wide screens; adding
a fourth wraps the boards into shorter rows. Overflow rows scroll.

## Outcome

Participants can add and remove boards, group revealed cards, and click any
card in a stack to bring it to the front. Dragging a stacked card to empty
space on its board un-stacks it. The cards remain reachable even when their
dimensions differ, and both side edges show the deck layers.

Room participants can also assign and clear owners on revealed Action Items;
those cards cannot be stacked. The client suite (228 tests), server suite (95
tests), shared suite (18 tests), production client build, and Prettier pass.
No usage or performance metrics were collected, so the outcome is limited to
functional verification.

## Operational Note

Room and board state is in memory, not persisted. Restarting the backend clears
active rooms, so use care when restarting a server during a live retrospective.

## Proposed Next Steps

The following enhancements are planned, not part of the delivered work:

- Rework the dashboard's visual design and replace the generic, AI-like icons.
- Allow a revealed board to open in a modal over the retro content, with a
  backdrop, so participants can view all of its cards.
- Offer suggested names when creating a board, including **Went Well**,
  **To Improve**, and **Action Items**. Keep **Action Items** available to
  support the planned AI features.
- Add **Summarise Retro Session**. The AI summary should cover highs and lows
  and list action items with owners, grouped by owner. Display it above the
  boards with an icon-only copy control.
- Add AI action-item suggestions from the retrospective discussion to the
  **Action Items** board. Display relevant suggestions or **No action items
  identified**, allow selecting some or all suggestions, and add accepted
  suggestions to the board. After adding them, prompt participants to assign
  responsibility in a toast that fades away.

AI provider selection, privacy/data handling, and failure/loading states remain
open design and implementation decisions.
