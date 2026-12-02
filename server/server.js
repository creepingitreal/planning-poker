import { createApp } from './app.js'

const { server } = createApp()

const PORT = process.env.PORT ?? 8000
server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`)
})
