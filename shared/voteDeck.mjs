// The planning poker cards, shared so the server only accepts votes the client
// can actually cast.
export const COFFEE_VOTE = 'coffee'

export const VOTE_DECK = Object.freeze([
  1,
  2,
  3,
  5,
  8,
  13,
  21,
  34,
  55,
  89,
  '?',
  COFFEE_VOTE,
])

// `null` means "no vote" (e.g. after the round is cleared).
export const isValidVote = (vote) => vote === null || VOTE_DECK.includes(vote)

// Sent in place of other people's votes until the round is revealed, so the
// client can show that someone has voted without learning what they chose.
// It isn't a card, so it can never be cast.
export const HIDDEN_VOTE = 'hidden'
