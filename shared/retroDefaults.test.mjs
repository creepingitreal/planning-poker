import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_TIMER_DURATION,
  MAX_RETRO_COLUMNS,
  MAX_TIMER_DURATION,
  defaultRetroColumns,
  newRetroTimer,
} from './retroDefaults.mjs'

test('the timer defaults to 5 minutes and is capped at 99:59', () => {
  assert.equal(DEFAULT_TIMER_DURATION, 300)
  assert.equal(MAX_TIMER_DURATION, 5999)
  assert.equal(MAX_RETRO_COLUMNS, 10)
})

test('the default columns are Went Well, To Improve and Action Items', () => {
  assert.deepEqual(defaultRetroColumns(), [
    { id: 'went-well', title: 'Went Well' },
    { id: 'to-improve', title: 'To Improve' },
    { id: 'action-items', title: 'Action Items' },
  ])
})

test('a new timer is stopped at the default duration', () => {
  assert.deepEqual(newRetroTimer(), {
    duration: DEFAULT_TIMER_DURATION,
    remaining: DEFAULT_TIMER_DURATION,
    running: false,
  })
})

test('each call returns a fresh copy', () => {
  const columns = defaultRetroColumns()
  columns[0].title = 'Renamed'
  columns.push({ id: 'extra', title: 'Extra' })
  newRetroTimer().running = true

  assert.equal(defaultRetroColumns()[0].title, 'Went Well')
  assert.equal(defaultRetroColumns().length, 3)
  assert.equal(newRetroTimer().running, false)
})
