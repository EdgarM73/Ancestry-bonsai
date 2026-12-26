import { join } from 'node:path'
import { errorMessage } from '../shared/error-message'
import { readConfig } from './config'
import { startServer } from './server'

try {
  const running = await startServer(readConfig(process.env), join(import.meta.dirname, 'public'))
  let stopping = false
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
      if (stopping) return
      stopping = true
      void running.close().then(() => process.exit(0), () => process.exit(1))
    })
  }
} catch (error) {
  console.error(`Der Server konnte nicht starten: ${errorMessage(error)}`)
  process.exit(1)
}
