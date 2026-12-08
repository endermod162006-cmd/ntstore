import http from 'node:http'
import { createImageApiHandler } from './app.js'

const port = Number(process.env.PORT || process.env.IMAGE_API_PORT || 8787)
const host = process.env.HOST || '127.0.0.1'

const server = http.createServer(createImageApiHandler())

server.listen(port, host, () => {
  console.log(`[t-clothes-image-api] listening on http://${host}:${port}`)
})
