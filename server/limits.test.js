import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isId, isPlainObject, readText } from './limits.js'

test('readText trims usable strings', () => {
  assert.deepEqual(readText('  Alex  ', 10), { value: 'Alex' })
  assert.deepEqual(readText('x'.repeat(10), 10), { value: 'x'.repeat(10) })
})

test('readText rejects missing, blank and non-string values', () => {
  for (const value of [undefined, null, '', '   ', 42, {}, ['a']]) {
    assert.deepEqual(readText(value, 10), { error: 'missing' })
  }
})

test('readText rejects text over the limit after trimming', () => {
  assert.deepEqual(readText('x'.repeat(11), 10), { error: 'too-long' })
  assert.deepEqual(readText(`  ${'x'.repeat(10)}  `, 10), {
    value: 'x'.repeat(10),
  })
})

test('isPlainObject only accepts non-array objects', () => {
  assert.equal(isPlainObject({}), true)
  for (const value of [null, undefined, [], 'a', 1]) {
    assert.equal(isPlainObject(value), false)
  }
})

test('isId accepts bounded non-empty strings only', () => {
  assert.equal(isId('abc'), true)
  for (const value of ['', 'x'.repeat(101), 1, null, {}]) {
    assert.equal(isId(value), false)
  }
})
