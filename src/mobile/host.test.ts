import { expect, it, vi } from 'vitest'
import { SyncPlaceError } from '../main/sync-remote'
import { hostFetch, maxTransferBytes, type Host, type HostBlocked, type HostResponse } from './host'

const answering = (answer: Promise<HostResponse | HostBlocked>, cancelled?: HostBlocked) => {
  const host = { request: vi.fn(() => answer), cancelRequest: vi.fn(async () => cancelled) }
  return { host, fetch: hostFetch(host as unknown as Host) }
}

it('bricht eine Anfrage auch in Android ab, wenn die Zeit um ist', async () => {
  const { host, fetch } = answering(new Promise(() => undefined))
  await expect(fetch('https://baum.example/abgleich/', { signal: AbortSignal.timeout(20) })).rejects.toThrow('nicht rechtzeitig')
  expect(host.cancelRequest).toHaveBeenCalledWith((host.request.mock.calls as unknown as Array<[{ id: string }]>)[0][0].id)
})

it('nennt die fehlende Erlaubnis fürs Heimnetz', async () => {
  await expect(answering(Promise.resolve({ blocked: true })).fetch('https://baum.example/abgleich/', {})).rejects.toThrow('Geräte in der Nähe')
  // So verhält sich Android 17: Die Verbindung wartet, bis die Zeit um ist.
  const { fetch } = answering(new Promise(() => undefined), { blocked: true })
  await expect(fetch('https://baum.example/abgleich/', { signal: AbortSignal.timeout(20) })).rejects.toThrow('Geräte in der Nähe')
})

it('lehnt zu große Dateien in beide Richtungen verständlich ab', async () => {
  const { host, fetch } = answering(Promise.resolve({ status: 200, headers: {} }))
  await expect(fetch('https://baum.example/abgleich/', {})).rejects.toThrow(SyncPlaceError)
  await expect(fetch('https://baum.example/abgleich/', { method: 'PUT', body: new Uint8Array(maxTransferBytes + 1) })).rejects.toThrow('zu groß')
  expect(host.request).toHaveBeenCalledTimes(1)
})
