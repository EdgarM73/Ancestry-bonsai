import './node/global'
import { asMain } from './backup'
import { askHost, type HostAnswer } from './host'
import { mobileRequests } from './requests'
import { serve, type WorkerRequest } from './serve'
import { openStore } from './storage'
import { transferFormerRecords } from './transfer'

const { host, receive } = askHost((message) => postMessage(message))
const handle = serve(openStore().then(async (store) => {
  await transferFormerRecords(asMain(store.database))
  return mobileRequests(store, host)
}), (message) => postMessage(message))
addEventListener('message', ({ data }: MessageEvent<WorkerRequest | HostAnswer>) => 'call' in data ? receive(data) : handle(data))
