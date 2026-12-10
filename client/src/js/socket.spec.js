import { afterEach, describe, expect, it, vi } from 'vitest'

const io = vi.fn(() => ({ id: 'real-socket' }))

vi.unmock('./socket.js')
vi.mock('socket.io-client', () => ({ default: io }))

const loadSocket = async (url) => {
  vi.resetModules()
  vi.stubGlobal('location', new URL(url))
  return (await import('./socket.js')).default
}

describe('socket', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('connects to VITE_SERVER_URL when it is set', async () => {
    vi.stubEnv('VITE_SERVER_URL', 'https://api.example.com')

    const socket = await loadSocket('https://scrumble.example.com/')

    expect(io).toHaveBeenCalledWith('https://api.example.com')
    expect(socket).toEqual({ id: 'real-socket' })
  })

  it.each(['http://localhost:5173/', 'http://127.0.0.1:5173/'])(
    'falls back to the local backend on %s',
    async (url) => {
      vi.stubEnv('VITE_SERVER_URL', undefined)

      await loadSocket(url)

      expect(io).toHaveBeenCalledWith('http://localhost:8000')
    },
  )

  it('falls back to the page origin when deployed', async () => {
    vi.stubEnv('VITE_SERVER_URL', undefined)

    await loadSocket('https://scrumble.example.com/room/abc')

    expect(io).toHaveBeenCalledWith('https://scrumble.example.com')
  })
})
