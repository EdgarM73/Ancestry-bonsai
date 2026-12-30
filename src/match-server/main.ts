import { errorMessage } from '../shared/error-message'
import { runCommand } from './command'

try {
  const running = await runCommand(process.argv.slice(2), process.env, console.log)
  let stopping = false
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    if (!running) break
    process.on(signal, () => {
      if (stopping) return
      stopping = true
      void running.close().then(() => process.exit(0), () => process.exit(1))
    })
  }
} catch (error) {
  console.error(errorMessage(error))
  process.exit(1)
}
