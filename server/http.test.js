// HTTP tests: health check and serving the built client in the combined image.
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { startServer } from './socketHarness.js'

describe('without a built client', () => {
  let harness

  before(async () => {
    harness = await startServer({ clientDist: join(tmpdir(), 'missing-dist') })
  })
  after(() => harness.close())

  test('the health check responds', async () => {
    const response = await fetch(`${harness.url}/health`)
    assert.equal(response.status, 200)
  })

  test('the root reports that the backend is running', async () => {
    const response = await fetch(harness.url)
    assert.equal(response.status, 200)
    assert.equal(await response.text(), 'Tools Platform backend is running')
  })
})

describe('with a built client', () => {
  let harness
  let dist

  before(async () => {
    dist = mkdtempSync(join(tmpdir(), 'scrumble-dist-'))
    mkdirSync(join(dist, 'assets'))
    writeFileSync(join(dist, 'index.html'), '<div id="app"></div>')
    writeFileSync(join(dist, 'assets', 'app.js'), 'console.log(1)')
    harness = await startServer({ clientDist: dist })
  })
  after(async () => {
    await harness.close()
    rmSync(dist, { recursive: true, force: true })
  })

  test('index.html is served without caching', async () => {
    const response = await fetch(`${harness.url}/`)
    assert.equal(response.status, 200)
    assert.equal(await response.text(), '<div id="app"></div>')
    assert.equal(
      response.headers.get('cache-control'),
      'no-cache, no-store, must-revalidate',
    )
  })

  test('client routes fall back to index.html', async () => {
    const response = await fetch(`${harness.url}/room/abc`)
    assert.equal(response.status, 200)
    assert.equal(await response.text(), '<div id="app"></div>')
    assert.equal(
      response.headers.get('cache-control'),
      'no-cache, no-store, must-revalidate',
    )
  })

  test('hashed assets are cached for a year and missing ones 404', async () => {
    const asset = await fetch(`${harness.url}/assets/app.js`)
    assert.equal(asset.status, 200)
    assert.match(asset.headers.get('cache-control'), /max-age=31536000/)
    assert.match(asset.headers.get('cache-control'), /immutable/)

    const missing = await fetch(`${harness.url}/assets/missing.js`)
    assert.equal(missing.status, 404)
  })
})
