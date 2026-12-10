import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  COFFEE_VOTE,
  HIDDEN_VOTE,
  VOTE_DECK,
  isValidVote,
} from './voteDeck.mjs'

test('the hidden-vote marker is not a card, so it can never be cast', () => {
  assert.equal(HIDDEN_VOTE, 'hidden')
  assert.equal(VOTE_DECK.includes(HIDDEN_VOTE), false)
  assert.equal(isValidVote(HIDDEN_VOTE), false)
})

test('the deck holds the Fibonacci cards, a question mark and a coffee break', () => {
  assert.deepEqual(VOTE_DECK, [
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
    'coffee',
  ])
  assert.equal(COFFEE_VOTE, 'coffee')
  assert.ok(Object.isFrozen(VOTE_DECK))
})

test('accepts every card in the deck and null', () => {
  for (const vote of VOTE_DECK) assert.equal(isValidVote(vote), true)
  assert.equal(isValidVote(null), true)
})

test('rejects values that are not cards', () => {
  for (const vote of [
    undefined,
    0,
    4,
    '1',
    '',
    'x'.repeat(10_000),
    {},
    [],
    1.5,
    NaN,
    true,
  ]) {
    assert.equal(
      isValidVote(vote),
      false,
      `expected ${String(vote)} to be rejected`,
    )
  }
})
