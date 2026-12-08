import { spawn } from 'node:child_process'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const backendPort = Number(process.env.IMAGE_API_PORT || 8787)
const backendHost = process.env.IMAGE_API_HOST || '127.0.0.1'

function isPortListening(port, host) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host })
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => {
      resolve(false)
    })
  })
}

const children = []

function launchNodeScript(label, scriptPath, args = [], cwd = rootDir) {
  const child = spawn(process.execPath, [...args, scriptPath], {
    cwd,
    stdio: 'inherit',
  })
  children.push(child)
  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[${label}] exited with code ${code}`)
    }
  })
  return child
}

const backendAlreadyUp = await isPortListening(backendPort, backendHost)
if (backendAlreadyUp) {
  console.log(`[dev] Backend image API already listening at http://${backendHost}:${backendPort}`)
} else {
  launchNodeScript('backend', path.join(rootDir, 'backend', 'src', 'server.js'), ['--watch'], path.join(rootDir, 'backend'))
}

const viteEntry = path.join(rootDir, 'frontend', 'node_modules', 'vite', 'bin', 'vite.js')
const frontendChild = launchNodeScript('frontend', viteEntry, [], path.join(rootDir, 'frontend'))

function shutdown() {
  for (const child of children) {
    if (!child.killed) {
      child.kill()
    }
  }
}

process.on('SIGINT', () => {
  shutdown()
  process.exit(0)
})

process.on('SIGTERM', () => {
  shutdown()
  process.exit(0)
})

frontendChild.on('exit', (code) => {
  shutdown()
  process.exit(code ?? 0)
})
