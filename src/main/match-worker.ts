import { parentPort } from 'node:worker_threads'
import { serveMatchWorker } from './match-worker-host'

serveMatchWorker(parentPort!)
